import express from 'express';
import http from 'http';
import { attachUnifiedAzrilServer, getLocalIPv4Addresses } from './websocket.ts';

const WS_PORT = Number(process.env.WS_PORT) || 3001;
const HOST = '0.0.0.0';

const app = express();
app.use(express.json());
app.use((_req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  next();
});

const server = http.createServer(app);
attachUnifiedAzrilServer(app, server, WS_PORT);

server.listen(WS_PORT, HOST, () => {
  const ips = getLocalIPv4Addresses();
  const primary = ips[0] ?? '127.0.0.1';
  console.log('\n======================================================');
  console.log('  AZRIL RACING + CONTROLLER — UNIFIED WS SERVER');
  console.log('======================================================');
  console.log(`  Listening : 0.0.0.0:${WS_PORT}`);
  console.log(`  Wi-Fi LAN : ws://${primary}:${WS_PORT}/ws`);
  console.log('======================================================\n');
});
