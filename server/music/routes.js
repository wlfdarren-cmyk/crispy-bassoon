import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { Router } from 'express';
import multer from 'multer';
import { statements } from './db.js';
import { hashPassword, verifyPassword, issueToken, requireAuth } from './auth.js';
import { ensureHls, resolveHlsFile } from './hls.js';
import * as payments from './payments.js';
import * as storage from './storage.js';

const UPLOAD_DIR = process.env.MUSIC_UPLOAD_DIR || path.join(process.cwd(), 'data', 'music-uploads');
const AUDIO_MIME = new Set(['audio/mpeg', 'audio/mp4', 'audio/ogg', 'audio/wav', 'audio/flac', 'audio/aac']);

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (_req, file, cb) => {
      cb(null, `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${path.extname(file.originalname) || '.mp3'}`);
    },
  }),
  limits: { fileSize: 100 * 1024 * 1024, files: 200 },
  fileFilter: (_req, file, cb) => {
    const mimeOk = AUDIO_MIME.has(file.mimetype) || file.originalname.toLowerCase().endsWith('.mp3');
    cb(mimeOk ? null : new Error('Format audio non supporté'), mimeOk);
  },
});

export const musicRouter = Router();

musicRouter.post('/artists/register', async (req, res) => {
  const { name, email, password, bio = '' } = req.body || {};
  if (!name || !email || !password) {
    res.status(400).json({ error: 'name, email et password sont requis' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Le mot de passe doit faire au moins 8 caractères' });
    return;
  }
  try {
    const result = await statements.createArtist.run(
      String(name).trim(), String(email).trim().toLowerCase(), hashPassword(password), String(bio)
    );
    res.status(201).json({ token: issueToken(Number(result.lastInsertRowid)), artistId: Number(result.lastInsertRowid) });
  } catch (err) {
    if (/UNIQUE constraint|duplicate key/i.test(String(err.message)) || err?.code === '23505') {
      res.status(409).json({ error: 'Cet email est déjà inscrit' });
      return;
    }
    throw err;
  }
});

musicRouter.post('/artists/login', async (req, res) => {
  const { email, password } = req.body || {};
  try {
    const artistRow = email ? await statements.artistByEmail.get(String(email).trim().toLowerCase()) : undefined;
    if (!artistRow || !verifyPassword(String(password || ''), artistRow.password_hash)) {
      res.status(401).json({ error: 'Email ou mot de passe incorrect' });
      return;
    }
    res.json({ token: issueToken(artistRow.id), artistId: artistRow.id, name: artistRow.name });
  } catch (err) {
    res.status(500).json({ error: 'Erreur serveur' });
  }
});

musicRouter.get('/artists', async (_req, res) => {
  res.json(await statements.allArtists.all());
});

musicRouter.get('/artists/:id', async (req, res) => {
  const artist = await statements.artistById.get(Number(req.params.id));
  if (!artist) {
    res.status(404).json({ error: 'Artiste introuvable' });
    return;
  }
  res.json({ ...artist, tracks: await statements.tracksByArtist.all(artist.id) });
});

musicRouter.get('/tracks', async (_req, res) => {
  res.json(await statements.allTracks.all());
});

musicRouter.post('/tracks', requireAuth, upload.array('files'), async (req, res) => {
  if (!req.files || req.files.length === 0) {
    res.status(400).json({ error: 'Aucun fichier audio reçu (champ "files")' });
    return;
  }
  const album = String(req.body.album || '').trim();
  const genre = String(req.body.genre || '').trim();
  const year = req.body.year ? Number(req.body.year) : null;
  const created = req.files.map((file) => {
    const title = path.basename(file.originalname, path.extname(file.originalname));
    const result = statements.insertTrack.run(
      req.artistId, title, album, genre, Number.isFinite(year) ? year : null,
      file.filename, file.mimetype, file.size
    );
    return { id: Number(result.lastInsertRowid), title };
  });
  await Promise.all(req.files.map((file) => storage.saveObject(file.filename, file.path)));
  res.status(201).json({ uploaded: created });
});

musicRouter.get('/stream/:trackId', async (req, res) => {
  const track = await statements.trackById.get(Number(req.params.trackId));
  if (!track) {
    res.status(404).json({ error: 'Morceau introuvable' });
    return;
  }
  if (storage.redirectToRemote()) {
    res.redirect(302, storage.presignedUrl(track.filename));
    return;
  }
  storage
    .ensureLocal(track.filename)
    .then((filePath) => {
      const size = fs.statSync(filePath).size;
      const range = req.get('range');

      if (!range) {
        statements.incrementPlays.run(track.id);
      }

      const headers = {
        'Content-Type': track.mime,
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'public, max-age=31536000, immutable',
      };

      if (range) {
        const match = /^bytes=(\d*)-(\d*)$/.exec(range);
        let start = match && match[1] ? Number(match[1]) : 0;
        let end = match && match[2] ? Number(match[2]) : size - 1;
        if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= size) {
          res.set('Content-Range', `bytes */${size}`);
          res.status(416).end();
          return;
        }
        end = Math.min(end, size - 1);
        res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1 });
        fs.createReadStream(filePath, { start, end }).pipe(res);
      } else {
        res.writeHead(200, { ...headers, 'Content-Length': size });
        fs.createReadStream(filePath).pipe(res);
      }
    })
    .catch((err) => {
      res.status(err.status || 500).json({ error: err.message });
    });
});

musicRouter.get('/hls/:trackId/*', async (req, res) => {
  const track = await statements.trackById.get(Number(req.params.trackId));
  if (!track) {
    res.status(404).json({ error: 'Morceau introuvable' });
    return;
  }
  const splat = req.params[0] || '';
  storage
    .ensureLocal(track.filename)
    .then((filePath) => ensureHls(track.id, filePath))
    .then(() => {
      const resolved = resolveHlsFile(track.id, splat);
      if (!resolved) {
        res.status(404).json({ error: 'Fichier HLS introuvable' });
        return;
      }
      const isSegment = resolved.endsWith('.ts');
      res.set('Cache-Control', isSegment ? 'public, max-age=31536000, immutable' : 'no-cache');
      res.sendFile(resolved);
    })
    .catch((err) => {
      res.status(err.status || 500).json({ error: err.message });
    });
});

musicRouter.post('/subscriptions', async (req, res) => {
  const { email, phone, plan } = req.body || {};
  if (!email || !phone || !payments.PLANS[plan]) {
    res.status(400).json({ error: 'email, phone et plan (mensuel|annuel) sont requis' });
    return;
  }
  if (!payments.isConfigured()) {
    res.status(503).json({ error: 'Paiement indisponible : FEDAPAY_SECRET_KEY non configuré' });
    return;
  }
  const result = await statements.insertSubscription.run(String(email).trim().toLowerCase(), String(phone).trim(), plan);
  const subscriptionId = Number(result.lastInsertRowid);
  try {
    const checkout = await payments.createCheckout({
      subscriptionId,
      plan,
      email: String(email).trim().toLowerCase(),
      phone: String(phone).trim(),
      origin: `${req.protocol}://${req.get('host')}`,
    });
    await statements.setSubscriptionRef.run(checkout.transactionRef, subscriptionId);
    res.status(201).json({ subscriptionId, checkoutUrl: checkout.checkoutUrl });
  } catch (err) {
    if (!err.status) console.error(err);
    res.status(err.status || 502).json({ error: err.message });
  }
});

musicRouter.get('/subscriptions/status', async (req, res) => {
  const email = String(req.query.email || '').trim().toLowerCase();
  if (!email) {
    res.status(400).json({ error: 'email requis' });
    return;
  }
  const sub = await statements.latestSubscriptionByEmail.get(email);
  res.json({ status: sub ? sub.status : null, plan: sub ? sub.plan : null });
});

musicRouter.use((err, _req, res, _next) => {
  res.status(400).json({ error: err.message || 'Requête invalide' });
});

export async function fedapayWebhookHandler(req, res) {
  const rawBody = req.body.toString('utf8');
  if (!payments.verifyWebhookSignature(rawBody, req.get('x-fedapay-signature'))) {
    res.status(401).json({ error: 'Signature webhook invalide' });
    return;
  }
  let event;
  try {
    event = JSON.parse(rawBody);
  } catch {
    res.status(400).json({ error: 'Payload JSON invalide' });
    return;
  }
  const subId = event?.entity?.custom_metadata?.subscription_id;
  const subscription = subId ? await statements.subscriptionById.get(Number(subId)) : undefined;
  if (!subscription) {
    res.status(404).json({ error: 'Abonnement introuvable' });
    return;
  }
  if (event.name === 'transaction.approved') {
    await statements.setSubscriptionStatus.run('active', subscription.id);
    if (event.entity?.id) {
      await statements.setSubscriptionRef.run(String(event.entity.id), subscription.id);
    }
  } else if (event.name === 'transaction.declined' || event.name === 'transaction.canceled') {
    await statements.setSubscriptionStatus.run('failed', subscription.id);
  }
  res.json({ received: true });
}
