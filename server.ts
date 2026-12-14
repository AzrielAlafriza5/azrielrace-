import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { attachUnifiedAzrilServer, getLocalIPv4Addresses } from './server/websocket.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const IS_PRODUCTION =
  process.env.NODE_ENV === 'production' || Boolean(process.env.K_SERVICE);

async function startServer() {
  const app = express();
  app.use(express.json());

  const server = http.createServer(app);
  attachUnifiedAzrilServer(app, server, PORT);

  if (IS_PRODUCTION) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, HOST, () => {
    const ips = getLocalIPv4Addresses();
    console.log(`\n[AZRIL RACING] Main Console & WebSocket Server on http://0.0.0.0:${PORT}`);
    if (ips.length > 0) {
      console.log(`[AZRIL RACING] Laptop Wi-Fi URL : http://${ips[0]}:${PORT}`);
      console.log(`[AZRIL RACING] Controller Join  : http://${ips[0]}:${PORT}/controller`);
    }
  });
}

startServer().catch((err) => {
  console.error('Failed to start AZRIL RACING server:', err);
  process.exit(1);
});
