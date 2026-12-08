import { Router } from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import db, { UPLOADS_DIR, MAX_UPLOAD, ROOMS } from './db.js';
import { requireAuth } from './auth.js';

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOADS_DIR,
    filename: (_req, file, cb) => {
      const ext = (path.extname(file.originalname || '') || '.mp4').toLowerCase().slice(0, 10);
      cb(null, `${crypto.randomUUID()}${ext}`);
    },
  }),
  limits: { fileSize: MAX_UPLOAD, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith('video/')) return cb(null, true);
    cb(new Error('Seuls les fichiers vidéo sont acceptés'));
  },
});

function videoRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    originalName: row.original_name,
    mimeType: row.mime_type,
    size: row.size,
    userId: row.user_id,
    username: row.username,
    createdAt: row.created_at,
    streamUrl: `/api/videos/${row.id}/stream`,
  };
}

function messageRow(row) {
  if (!row) return null;
  const video = row.kind === 'video'
    ? videoRow(
        db.prepare('SELECT * FROM videos WHERE id = ?').get(row.video_id)
      )
    : null;
  return {
    id: row.id,
    room: row.room,
    userId: row.user_id,
    username: row.username,
    kind: row.kind,
    body: row.body,
    video,
    liveId: row.live_id,
    createdAt: row.created_at,
  };
}

function broadcastMessage(io, roomId) {
  const row = db
    .prepare('SELECT * FROM messages WHERE room = ? ORDER BY id DESC LIMIT 1')
    .get(roomId);
  const message = messageRow(row);
  if (message) io.to(`room:${roomId}`).emit('chat:message', message);
  return message;
}

export function createVideoRoutes(io) {
  const router = Router();

  router.get('/', requireAuth, (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM videos ORDER BY id DESC LIMIT 100')
      .all();
    res.json({ videos: rows.map(videoRow) });
  });

  router.post(
    '/',
    requireAuth,
    (req, res) => {
      upload.single('video')(req, res, (err) => {
        if (err) {
          const tooLarge = err.code === 'LIMIT_FILE_SIZE';
          return res.status(400).json({
            error: tooLarge
              ? 'Vidéo trop volumineuse (200 Mo maximum)'
              : err.message || 'Envoi impossible',
          });
        }
        const file = req.file;
        const room = String(req.body?.room || '');
        if (!file) return res.status(400).json({ error: 'Aucune vidéo reçue' });
        if (!ROOMS.includes(room)) return res.status(400).json({ error: 'Salon inconnu' });

        const result = db
          .prepare(
            `INSERT INTO videos (storage_name, original_name, mime_type, size, user_id, username)
             VALUES (?, ?, ?, ?, ?, ?)`
          )
          .run(
            file.filename,
            path.basename(file.originalname || 'video'),
            file.mimetype || 'video/mp4',
            file.size,
            req.user.id,
            req.user.username
          );
        const videoId = Number(result.lastInsertRowid);
        db.prepare(
          `INSERT INTO messages (room, user_id, username, kind, body, video_id)
           VALUES (?, ?, ?, 'video', '', ?)`
        ).run(room, req.user.id, req.user.username, videoId);

        const row = db.prepare('SELECT * FROM videos WHERE id = ?').get(videoId);
        const message = broadcastMessage(io, room);
        res.status(201).json({ video: videoRow(row), message });
      });
    }
  );

  router.get('/:id/stream', requireAuth, (req, res) => {
    const video = db.prepare('SELECT * FROM videos WHERE id = ?').get(req.params.id);
    if (!video) return res.status(404).json({ error: 'Vidéo introuvable' });

    const filePath = path.join(UPLOADS_DIR, path.basename(video.storage_name));
    let stat;
    try {
      stat = fs.statSync(filePath);
    } catch {
      return res.status(404).json({ error: 'Fichier introuvable' });
    }

    const range = req.headers.range;
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', video.mime_type || 'video/mp4');

    if (range) {
      const match = /bytes=(\d*)-(\d*)/.exec(range);
      if (match) {
        const start = match[1] ? parseInt(match[1], 10) : 0;
        const end = match[2] ? parseInt(match[2], 10) : stat.size - 1;
        if (start >= stat.size || start > end || end >= stat.size) {
          res.setHeader('Content-Range', `bytes */${stat.size}`);
          return res.status(416).end();
        }
        res.writeHead(206, {
          'Content-Range': `bytes ${start}-${end}/${stat.size}`,
          'Content-Length': end - start + 1,
        });
        fs.createReadStream(filePath, { start, end }).pipe(res);
        return;
      }
    }

    res.setHeader('Content-Length', stat.size);
    fs.createReadStream(filePath).pipe(res);
  });

  return router;
}
