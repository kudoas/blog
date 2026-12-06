import { readFile } from 'node:fs/promises';
import type { APIRoute, GetStaticPaths } from 'astro';
import { Resvg } from '@resvg/resvg-js';
import satori from 'satori';
import { formatDate } from '../../lib/articles';
import { getPosts } from '../../lib/content';
import { site } from '../../site';

export const getStaticPaths = (async () => (await getPosts(false)).map(({ id, data }) => ({
  params: { slug: id },
  props: { title: data.title, date: formatDate(data.date) },
}))) satisfies GetStaticPaths;

let font: Promise<Buffer> | undefined;
let avatar: Promise<string> | undefined;

export const GET: APIRoute<{ title: string; date: string }> = async ({ props: { title, date } }) => {
  font ??= readFile('static/assets/font/KintoSans-Bold.ttf');
  avatar ??= readFile('src/assets/og/kudoas-github-avatar.jpg')
    .then((data) => `data:image/jpeg;base64,${data.toString('base64')}`);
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
        padding: '72px 76px 58px',
        backgroundColor: '#fff',
        color: '#171717',
        fontFamily: 'Kinto Sans',
        fontWeight: 700,
      },
      children: [
        {
          type: 'div',
          props: { style: { color: '#525252', fontSize: 24, marginBottom: 18 }, children: date },
        },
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
          props: {
            style: { display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 'auto' },
            children: [
              {
                type: 'div',
                props: { style: { color: '#525252', fontSize: 28 }, children: site.title },
              },
              {
                type: 'img',
                props: {
                  src: await avatar,
                  width: 120,
                  height: 120,
                  style: { boxSizing: 'border-box', border: '3px solid #000', borderRadius: '50%', objectFit: 'cover' },
                },
              },
            ],
          },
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
