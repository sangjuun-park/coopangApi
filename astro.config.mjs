import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import react from '@astrojs/react';

// 지금은 GitHub Pages(무료)에 올립니다. 나중에 도메인을 사면 SITE_URL과 BASE_PATH만 바꾸면 됩니다.
const site = process.env.SITE_URL ?? 'https://sangjuun-park.github.io';
const base = process.env.BASE_PATH ?? '/coopangApi';

const config = defineConfig({
  site,
  base,
  trailingSlash: 'always',
  integrations: [sitemap()],
});

// 화면 구성은 antd-mobile(React)로 만들고, 정적 HTML로 미리 그려 둡니다.
config.integrations.push(react());
const inline = { noExternal: [/antd-mobile/, /@react-spring/, /rc-field-form/, /ahooks/, /antd-mobile-icons/] };
config.vite = {
  ...(config.vite ?? {}),
  ssr: inline,
  environments: { ssr: { resolve: inline }, prerender: { resolve: inline } },
};

export default config;
