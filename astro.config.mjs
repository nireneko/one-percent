import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  output: 'server',
  adapter: node({
    mode: 'standalone',
  }),
  server: {
    host: true,
    port: process.env.NODE_ENV === 'production' ? (Number(process.env.PORT) || 4321) : 4321,
  },
  vite: {
    plugins: [tailwindcss()],
  },
});
