import db, { ROOMS } from './db.js';
import { verifyToken } from './auth.js';

const viewersByLive = new Map(); // liveId -> Set<socketId des spectateurs>
const hostSocketByLive = new Map(); // liveId -> socketId du diffuseur
const liveOfSocket = new Map(); // socketId -> liveId (diffuseur uniquement)

function liveSummary(row) {
  return {
    id: row.id,
    hostId: row.host_id,
    username: row.username,
    title: row.title,
    status: row.status,
    createdAt: row.created_at,
    viewers: viewersByLive.get(row.id)?.size || 0,
  };
}

function activeLives() {
  return db
    .prepare("SELECT * FROM lives WHERE status = 'live' ORDER BY id DESC")
    .all()
    .map(liveSummary);
}

function viewerCount(liveId) {
  return viewersByLive.get(liveId)?.size || 0;
}

function broadcastViewers(io, liveId) {
  io.to(`live:${liveId}`).emit('live:viewers', {
    liveId,
    viewers: viewerCount(liveId),
  });
}

function notifyWatcherLeft(io, liveId, watcherId) {
  viewersByLive.get(liveId)?.delete(watcherId);
  const hostSocket = hostSocketByLive.get(liveId);
  if (hostSocket) io.to(hostSocket).emit('live:watcher-left', { watcherId });
  broadcastViewers(io, liveId);
}

function endLive(io, socket) {
  const liveId = liveOfSocket.get(socket.id);
  if (!liveId) return;
  liveOfSocket.delete(socket.id);
  hostSocketByLive.delete(liveId);
  viewersByLive.delete(liveId);
  db.prepare(
    "UPDATE lives SET status = 'ended', ended_at = datetime('now') WHERE id = ?"
  ).run(liveId);
  io.to(`live:${liveId}`).emit('live:ended', { liveId });
  io.emit('live:ended', { liveId });
}

function toMessage(row) {
  return {
    id: row.id,
    room: row.room,
    userId: row.user_id,
    username: row.username,
    kind: row.kind,
    body: row.body,
    liveId: row.live_id,
    createdAt: row.created_at,
  };
}

export function setupRealtime(io) {
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    const payload = token && verifyToken(token);
    if (!payload) return next(new Error('Non authentifié'));
    socket.data.user = { id: payload.sub, username: payload.username };
    next();
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;
    socket.emit('session', { user });

    socket.on('room:join', ({ room }, cb = () => {}) => {
      if (!ROOMS.includes(room)) return cb({ error: 'Salon inconnu' });
      for (const r of ROOMS) socket.leave(`room:${r}`);
      socket.join(`room:${room}`);
      socket.data.room = room;
      cb({ room });
    });

    socket.on('chat:send', ({ room, body }, cb = () => {}) => {
      if (!ROOMS.includes(room)) return cb({ error: 'Salon inconnu' });
      const text = String(body || '').trim().slice(0, 2000);
      if (!text) return cb({ error: 'Message vide' });
      db.prepare(
        "INSERT INTO messages (room, user_id, username, kind, body) VALUES (?, ?, ?, 'text', ?)"
      ).run(room, user.id, user.username, text);
      const row = db
        .prepare('SELECT * FROM messages WHERE room = ? ORDER BY id DESC LIMIT 1')
        .get(room);
      io.to(`room:${room}`).emit('chat:message', toMessage(row));
      cb({ ok: true });
    });

    socket.on('live:start', ({ title }, cb = () => {}) => {
      if (liveOfSocket.has(socket.id)) return cb({ error: 'Vous êtes déjà en direct' });
      const clean = String(title || '').trim().slice(0, 120) || `Direct de ${user.username}`;
      const result = db
        .prepare('INSERT INTO lives (host_id, username, title) VALUES (?, ?, ?)')
        .run(user.id, user.username, clean);
      const liveId = Number(result.lastInsertRowid);
      liveOfSocket.set(socket.id, liveId);
      hostSocketByLive.set(liveId, socket.id);
      viewersByLive.set(liveId, new Set());
      socket.join(`live:${liveId}`);

      db.prepare(
        "INSERT INTO messages (room, user_id, username, kind, body, live_id) VALUES ('general', ?, ?, 'live', '', ?)"
      ).run(user.id, user.username, liveId);
      const row = db
        .prepare("SELECT * FROM messages WHERE room = 'general' ORDER BY id DESC LIMIT 1")
        .get();
      io.to('room:general').emit('chat:message', toMessage(row));

      const summary = liveSummary(
        db.prepare('SELECT * FROM lives WHERE id = ?').get(liveId)
      );
      io.emit('live:started', summary);
      cb({ live: summary });
    });

    socket.on('live:stop', () => endLive(io, socket));

    socket.on('live:join', ({ liveId }, cb = () => {}) => {
      const live = db
        .prepare("SELECT * FROM lives WHERE id = ? AND status = 'live'")
        .get(liveId);
      if (!live) return cb({ error: 'Ce direct est terminé ou introuvable' });
      const hostSocket = hostSocketByLive.get(liveId);
      if (!hostSocket) return cb({ error: 'Diffuseur déconnecté' });

      viewersByLive.get(liveId)?.add(socket.id);
      socket.join(`live:${liveId}`);
      socket.data.watching = liveId;
      io.to(hostSocket).emit('live:watcher', { watcherId: socket.id });
      broadcastViewers(io, liveId);
      cb({ live: liveSummary(live) });
    });

    socket.on('live:leave', () => {
      const liveId = socket.data.watching;
      if (!liveId) return;
      socket.data.watching = null;
      socket.leave(`live:${liveId}`);
      notifyWatcherLeft(io, liveId, socket.id);
    });

    socket.on('live:offer', ({ to, sdp }) => {
      if (to && sdp) io.to(to).emit('live:offer', { from: socket.id, sdp });
    });

    socket.on('live:answer', ({ to, sdp }) => {
      if (to && sdp) io.to(to).emit('live:answer', { from: socket.id, sdp });
    });

    socket.on('live:ice', ({ to, candidate }) => {
      if (to && candidate) io.to(to).emit('live:ice', { from: socket.id, candidate });
    });

    socket.on('disconnect', () => {
      const watched = socket.data.watching;
      if (watched) {
        socket.data.watching = null;
        notifyWatcherLeft(io, watched, socket.id);
      }
      endLive(io, socket);
    });
  });
}

export { activeLives };
