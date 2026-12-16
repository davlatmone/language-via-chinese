// @ts-check
import { defineConfig } from 'astro/config';

// SITE_URL — ваш домен (например https://example.com). Нужен для canonical и hreflang.
export default defineConfig({
  site: process.env.SITE_URL || undefined,
  output: 'static',
  trailingSlash: 'always',
  build: { format: 'directory' },
});
