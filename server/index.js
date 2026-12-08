import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import authRoutes, { requireAuth } from './auth.js';
import { createVideoRoutes } from './videos.js';
import { setupRealtime, activeLives } from './realtime.js';
import db, { ROOMS } from './db.js';
import { musicRouter, fedapayWebhookHandler } from './music/routes.js';
import { schemaReady as musicSchemaReady } from './music/db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const CLIENT_DIST = path.join(__dirname, '..', 'client', 'dist');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: true, credentials: true },
  maxHttpBufferSize: 1e6,
});

app.post('/api/webhooks/fedapay', express.raw({ type: '*/*', limit: '1mb' }), fedapayWebhookHandler);

app.use(express.json());
app.use('/api', musicRouter);
app.use('/api/auth', authRoutes);
app.use('/api/videos', createVideoRoutes(io));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/rtc', requireAuth, (_req, res) => {
  const iceServers = [{ urls: 'stun:stun.l.google.com:19302' }];
  const turnUrls = (process.env.TURN_URLS || '')
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean);
  if (turnUrls.length) {
    iceServers.push({
      urls: turnUrls,
      username: process.env.TURN_USERNAME || undefined,
      credential: process.env.TURN_CREDENTIAL || undefined,
    });
  }
  res.json({ iceServers });
});

app.get('/api/rooms', requireAuth, (_req, res) => {
  res.json({ rooms: ROOMS });
});

app.get('/api/lives', requireAuth, (_req, res) => {
  res.json({ lives: activeLives() });
});

app.get('/api/messages/:room', requireAuth, (req, res) => {
  const room = String(req.params.room || '');
  if (!ROOMS.includes(room)) return res.status(400).json({ error: 'Salon inconnu' });
  const rows = db
    .prepare('SELECT * FROM messages WHERE room = ? ORDER BY id DESC LIMIT 100')
    .all(room);
  const videos = new Map(
    db.prepare('SELECT * FROM videos').all().map((v) => [v.id, v])
  );
  const lives = new Map(
    db.prepare("SELECT * FROM lives WHERE status = 'live'").all().map((l) => [l.id, l])
  );
  const messages = rows.reverse().map((row) => ({
    id: row.id,
    room: row.room,
    userId: row.user_id,
    username: row.username,
    kind: row.kind,
    body: row.body,
    liveId: row.live_id,
    createdAt: row.created_at,
    video: row.video_id
      ? {
          id: videos.get(row.video_id)?.id ?? row.video_id,
          originalName: videos.get(row.video_id)?.original_name ?? 'vidéo',
          mimeType: videos.get(row.video_id)?.mime_type ?? 'video/mp4',
          size: videos.get(row.video_id)?.size ?? 0,
          username: row.username,
          streamUrl: `/api/videos/${row.video_id}/stream`,
        }
      : null,
    liveActive: row.kind === 'live' ? lives.has(row.live_id) : null,
  }));
  res.json({ messages });
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'Erreur serveur' });
});

app.use('/music', express.static(path.join(__dirname, '..', 'public', 'music')));
app.get('/vendor/hls.js', (_req, res) => {
  res.sendFile('hls.min.js', { root: path.join(__dirname, '..', 'node_modules', 'hls.js', 'dist') });
});

if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
      return next();
    }
    res.sendFile(path.join(CLIENT_DIST, 'index.html'));
  });
}

setupRealtime(io);

musicSchemaReady
  .then(() => {
    server.listen(PORT, () => {
      console.log(`Crispy Bassoon démarré sur http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Démarrage impossible :', err.message);
    process.exit(1);
  });
