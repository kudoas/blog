import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { posix } from 'node:path';
import { Resvg } from '@resvg/resvg-js';
import { load } from 'cheerio';

const assetsDirectory = '.cloudflare/output/v0/workers/default/assets';
const archiveDirectory = 'docs/development/og-images';
const previewPath = 'docs/development/ogp-preview.png';

function ifMissing<T>(fallback: T) {
  return (error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return fallback;
    throw error;
  };
}

function contactSheet(images: readonly Buffer[]) {
  const columns = Math.min(3, images.length);
  const rows = Math.ceil(images.length / columns);
  const width = 560;
  const height = 294;
  const gap = 22;
  const sheetWidth = columns * (width + gap) + gap;
  const sheetHeight = rows * (height + gap) + gap;
  const tiles = images.map((image, index) => {
    const x = gap + (index % columns) * (width + gap);
    const y = gap + Math.floor(index / columns) * (height + gap);
    return `<image x="${x}" y="${y}" width="${width}" height="${height}" href="data:image/png;base64,${image.toString('base64')}"/>`;
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${sheetWidth}" height="${sheetHeight}">`
    + `<rect width="100%" height="100%" fill="#e9e9e9"/>${tiles.join('')}</svg>`;
  return new Resvg(svg, { font: { loadSystemFonts: false } }).render().asPng();
}

const feed = load(await readFile(`${assetsDirectory}/index.xml`, 'utf8'), { xml: true });
if (feed('rss > channel').length !== 1) throw new Error('The build must contain an RSS feed.');
const published = feed('rss > channel > item').map((_, item) => {
  const pathname = new URL(feed(item).children('link').text()).pathname;
  const match = /^\/posts\/([^/]+)\/$/.exec(pathname);
  if (!match) throw new Error(`Unexpected article path in RSS: ${pathname}`);
  const slug = decodeURIComponent(match[1]);
  if (/[\\/]/.test(slug)) throw new Error(`Invalid article slug in RSS: ${slug}`);
  return `${slug}.png`;
}).get();
const built = (await readdir(`${assetsDirectory}/og`).catch(ifMissing<string[]>([])))
  .filter((name) => name.endsWith('.png'));
if (new Set(published).size !== published.length || built.length !== published.length || !published.every((name) => built.includes(name))) {
  throw new Error('Built OGP images must match the published articles in RSS.');
}

const images = await Promise.all(published.map((name) => readFile(`${assetsDirectory}/og/${name}`)));
const generated = new Map<string, Buffer>(published.map((name, index) => [posix.join(archiveDirectory, name), images[index]]));
if (images.length > 0) generated.set(previewPath, contactSheet(images));

const existing = (await readdir(archiveDirectory, { withFileTypes: true }).catch(ifMissing([])))
  .filter((entry) => entry.isFile() && entry.name.endsWith('.png'))
  .map((entry) => posix.join(archiveDirectory, entry.name));
const candidates = new Set([...existing, ...generated.keys(), previewPath]);
const additions: { path: string; contents: string }[] = [];
const deletions: { path: string }[] = [];
for (const path of [...candidates].sort()) {
  const current = await readFile(path).catch(ifMissing<undefined>(undefined));
  const next = generated.get(path);
  if (next && !current?.equals(next)) additions.push({ path, contents: next.toString('base64') });
  if (current && !next) deletions.push({ path });
}

if (process.argv[2] === '--plan') {
  console.log(JSON.stringify({ additions, deletions }));
} else {
  await mkdir(archiveDirectory, { recursive: true });
  for (const { path, contents } of additions) await writeFile(path, Buffer.from(contents, 'base64'));
  for (const { path } of deletions) await rm(path);
  console.log(`OGP images: ${published.length} published, ${additions.length} written, ${deletions.length} removed.`);
}
