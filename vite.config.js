import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import liveSyncHandler from './api/live-sync.js';

function localLiveSyncPlugin() {
  const attachMiddleware = (middlewares) => {
    middlewares.use((req, res, next) => {
      if (req.url && req.url.startsWith('/api/live-sync')) {
        Promise.resolve(liveSyncHandler(req, res)).catch((err) => {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: false, error: err?.message || 'Sync middleware error' }));
        });
        return;
      }
      next();
    });
  };

  return {
    name: 'local-live-sync',
    configureServer(server) {
      attachMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares);
    }
  };
}

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [react(), localLiveSyncPlugin()],
  build: {
    outDir: 'dist',
    emptyOutDir: true
  }
});
