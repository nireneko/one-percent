/// <reference types="astro/client" />

declare module 'cloudflare:workers' {
  export const env: {
    one_percent_db?: import('./db/client').D1DatabaseLike;
    DB?: import('./db/client').D1DatabaseLike;
    ONE_PERCENT_SECRET?: string;
    [key: string]: unknown;
  };
}
