import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/** Replaces __SITE_URL__ in index.html with the public origin (used by canonical / OG tags). */
function siteUrlPlugin(siteUrl: string): Plugin {
  return {
    name: 'arta-site-url',
    transformIndexHtml(html) {
      return html.replaceAll('__SITE_URL__', siteUrl);
    },
  };
}

/** Normalizes BASE_PATH ("/", "", "arta-barbershop", "/arta-barbershop/") to a Vite base ("/" or "/arta-barbershop/"). */
function normalizeBase(raw: string): string {
  const trimmed = raw.trim().replace(/^\/+|\/+$/g, '');
  return trimmed ? `/${trimmed}/` : '/';
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const siteUrl = (process.env.SITE_URL || env.SITE_URL || process.env.VITE_SITE_URL || env.VITE_SITE_URL || 'http://localhost:5173').replace(
    /\/+$/,
    '',
  );
  // Set BASE_PATH=/repo-name/ when hosting under a sub-path (e.g. GitHub Pages project site).
  const base = normalizeBase(process.env.BASE_PATH || env.BASE_PATH || process.env.VITE_BASE_PATH || env.VITE_BASE_PATH || '/');

  return {
    base,
    plugins: [react(), siteUrlPlugin(siteUrl)],
    server: {
      port: 5173,
      host: true,
      proxy: {
        '/api': {
          target: 'http://localhost:8787',
          changeOrigin: true,
        },
      },
    },
    preview: {
      port: 4173,
      host: true,
    },
    build: {
      outDir: 'dist',
      sourcemap: false,
      target: 'es2020',
    },
  };
});
