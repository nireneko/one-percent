import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  output: 'server',
  adapter: cloudflare(),
  server: {
    host: true,
    port: process.env.NODE_ENV === 'production' ? (Number(process.env.PORT) || 4321) : 4321,
  },
  vite: {
    plugins: [tailwindcss()],
  },
});
