import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

const ROOT_DIR = import.meta.dirname;

const PREVIEW_SCRIPTS = [
  '/assets/js/main.js',
  '/assets/js/dashboard.js',
  '/assets/js/preview-db.js',
  '/assets/js/preview-inventory.js',
  '/assets/js/preview-pos.js',
  '/assets/js/preview-customers.js',
  '/assets/js/preview-suppliers.js',
  '/assets/js/preview-purchases.js',
  '/assets/js/preview-returns.js',
  '/assets/js/reports.js',
  '/assets/js/preview-reports.js',
  '/assets/js/preview-settings.js',
  '/assets/js/preview-shell.js',
];

const MIME_BY_EXT: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
};

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Serve raw static files under /assets/* in dev (prevents Vite from
      // wrapping /assets/css/style.css as JS when Accept header varies) and
      // inject classic preview scripts post-transform so Vite builds with zero warnings.
      {
        name: 'storetrack-static-preview-assets',
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            const rawUrl = (req.url || '').split('?')[0];
            if (rawUrl === '/favicon.ico') {
              const svgIcon =
                '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="#0D9488"/><text x="16" y="21" font-family="sans-serif" font-size="14" font-weight="700" fill="#fff" text-anchor="middle">ST</text></svg>';
              res.statusCode = 200;
              res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
              res.setHeader('Cache-Control', 'public, max-age=86400');
              res.end(svgIcon);
              return;
            }
            if (!rawUrl.startsWith('/assets/')) {
              next();
              return;
            }
            const relPath = rawUrl.replace(/^\/+/, '');
            const absPath = path.resolve(ROOT_DIR, relPath);
            const assetsRoot = path.resolve(ROOT_DIR, 'assets');
            if (!absPath.startsWith(assetsRoot + path.sep) || !fs.existsSync(absPath) || fs.statSync(absPath).isDirectory()) {
              next();
              return;
            }
            const ext = path.extname(absPath).toLowerCase();
            const contentType = MIME_BY_EXT[ext] || 'application/octet-stream';
            res.setHeader('Content-Type', contentType);
            res.setHeader('Cache-Control', 'no-cache');
            fs.createReadStream(absPath).pipe(res);
          });
        },
        transformIndexHtml: {
          order: 'post',
          handler(html: string) {
            const tags = PREVIEW_SCRIPTS.map((src) => `    <script src="${src}"></script>`).join('\n');
            return html.replace('<!-- STORETRACK_PREVIEW_SCRIPTS -->', tags);
          },
        },
      },
      // Copies src/assets and root assets/ into dist/ so root-relative URLs
      // resolve cleanly in production builds.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(ROOT_DIR, 'dist');
          const srcAssets = path.resolve(ROOT_DIR, 'src/assets');
          const distSrcAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distSrcAssets, {recursive: true, force: true});
          }
          const rootAssets = path.resolve(ROOT_DIR, 'assets');
          const distRootAssets = path.resolve(distDir, 'assets');
          if (fs.existsSync(distDir) && fs.existsSync(rootAssets)) {
            fs.cpSync(rootAssets, distRootAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(ROOT_DIR, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
