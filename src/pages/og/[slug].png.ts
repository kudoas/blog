import { readFile } from 'node:fs/promises';
import type { APIRoute, GetStaticPaths } from 'astro';
import { Resvg } from '@resvg/resvg-js';
import satori from 'satori';
import { getPosts } from '../../lib/content';
import { site } from '../../site';

export const getStaticPaths = (async () => (await getPosts(false)).map(({ id, data }) => ({
  params: { slug: id },
  props: { title: data.title },
}))) satisfies GetStaticPaths;

let font: Promise<Buffer> | undefined;

export const GET: APIRoute<{ title: string }> = async ({ props: { title } }) => {
  font ??= readFile('static/assets/font/KintoSans-Bold.ttf');
  const svg = await satori({
    type: 'div',
    key: null,
    props: {
      lang: 'ja-JP',
      style: {
        width: '100%',
        height: '100%',
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: '72px 76px 58px',
        backgroundColor: '#fff',
        color: '#171717',
        fontFamily: 'Kinto Sans',
        fontWeight: 700,
      },
      children: [
        {
          type: 'div',
          props: {
            style: {
              fontSize: 64,
              lineHeight: 1.25,
              lineClamp: 4,
              overflow: 'hidden',
              textWrap: 'balance',
              wordBreak: 'break-word',
            },
            children: title,
          },
        },
        {
          type: 'div',
          props: { style: { color: '#525252', fontSize: 28 }, children: site.title },
        },
      ],
    },
  }, {
    width: 1200,
    height: 630,
    fonts: [{ name: 'Kinto Sans', data: await font, weight: 700 }],
  });
  const png = new Resvg(svg, { font: { loadSystemFonts: false } }).render().asPng();
  return new Response(Uint8Array.from(png), { headers: { 'Content-Type': 'image/png' } });
};
