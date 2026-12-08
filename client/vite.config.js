import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const productionOrigin = 'https://devlog-client-rq1y.onrender.com';
const indexableBuild = process.env.RENDER_EXTERNAL_URL === productionOrigin ||
  process.env.RENDER_EXTERNAL_URL === productionOrigin + '/';

// Render supplies its external URL at build time. All other deployments fail closed.
function crawlerPolicy() {
  let config;
  return {
    name: 'devlog-crawler-policy',
    configResolved(resolved) { config = resolved; },
    transformIndexHtml(html) {
      const token = (process.env.GOOGLE_SITE_VERIFICATION || '').trim();
      if (indexableBuild && token) {
        if (!/^[A-Za-z0-9_-]{10,256}$/.test(token)) throw new Error('Invalid GOOGLE_SITE_VERIFICATION token');
        return html.replace('</head>', () => '<meta name="google-site-verification" content="' + token + '" />\n</head>');
      }
      return indexableBuild ? html : html.replace(
        'content="index, follow, max-image-preview:large"',
        'content="noindex, nofollow"'
      );
    },
    closeBundle() {
      if (config.command !== 'build' || indexableBuild) return;
      writeFileSync(resolve(config.root, config.build.outDir, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
    },
  };
}

export default defineConfig({
  plugins: [react(), crawlerPolicy()],
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/sitemap.xml': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
      '/uploads': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
        secure: false,
      },
      '/socket.io': {
        target: 'http://localhost:5000',
        ws: true,
        changeOrigin: true,
      },
    },
  },
  build: {
    target: 'es2020',
    cssCodeSplit: true,
    chunkSizeWarningLimit: 600,
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (
              id.includes('react') ||
              id.includes('react-dom') ||
              id.includes('react-router-dom')
            ) {
              return 'vendor-react';
            }
            if (id.includes('@tanstack/react-query')) {
              return 'vendor-query';
            }
            if (
              id.includes('react-hook-form') ||
              id.includes('@hookform/resolvers') ||
              id.includes('zod')
            ) {
              return 'vendor-forms';
            }
            if (id.includes('socket.io-client')) {
              return 'vendor-socket';
            }
            if (id.includes('lucide-react') || id.includes('react-toastify')) {
              return 'vendor-ui';
            }
            return 'vendor-misc';
          }
        },
        chunkFileNames: 'assets/js/[name]-[hash].js',
        entryFileNames: 'assets/js/[name]-[hash].js',
        assetFileNames: ({ name }) => {
          if (/\.(css)$/i.test(name ?? '')) {
            return 'assets/css/[name]-[hash][extname]';
          }
          if (/\.(png|jpe?g|svg|gif|webp|ico)$/i.test(name ?? '')) {
            return 'assets/media/[name]-[hash][extname]';
          }
          if (/\.(woff2?|eot|ttf|otf)$/i.test(name ?? '')) {
            return 'assets/fonts/[name]-[hash][extname]';
          }
          return 'assets/[name]-[hash][extname]';
        },
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/test/setup.js',
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      '**/e2e/**',
      '**/test-results/**',
      '**/playwright-report/**',
    ],
  },
});
