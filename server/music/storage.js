import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as s3 from './s3.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const DRIVER = (process.env.MUSIC_STORAGE_DRIVER || process.env.STORAGE_DRIVER || 'local').toLowerCase();
const LOCAL_DIR = process.env.MUSIC_UPLOAD_DIR || process.env.UPLOAD_DIR || path.join(__dirname, '..', '..', 'data', 'music-uploads');

const S3_CONFIG = {
  endpoint: process.env.S3_ENDPOINT || '',
  bucket: process.env.S3_BUCKET || '',
  accessKeyId: process.env.S3_ACCESS_KEY_ID || '',
  secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || '',
  region: process.env.S3_REGION || 'auto',
};

export function s3Configured() {
  return (
    DRIVER === 's3' &&
    S3_CONFIG.endpoint &&
    S3_CONFIG.bucket &&
    S3_CONFIG.accessKeyId &&
    S3_CONFIG.secretAccessKey
  );
}

export function localPath(key) {
  const resolved = path.resolve(LOCAL_DIR, key);
  if (!resolved.startsWith(path.resolve(LOCAL_DIR) + path.sep)) {
    throw new Error('Clé de stockage invalide');
  }
  return resolved;
}

export async function saveObject(key, sourcePath) {
  const dest = localPath(key);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(sourcePath, dest);
  if (s3Configured()) {
    await s3.putObject({ ...S3_CONFIG, key, body: fs.readFileSync(dest) });
  }
  return dest;
}

export async function ensureLocal(key) {
  const dest = localPath(key);
  if (fs.existsSync(dest)) return dest;
  if (!s3Configured()) {
    throw new Error('Fichier audio indisponible');
  }
  const url = s3.presignGetUrl({ ...S3_CONFIG, key, expiresIn: 600 });
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Téléchargement S3 échoué (${res.status})`);
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
  return dest;
}

export function presignedUrl(key, expiresIn = 3600) {
  return s3.presignGetUrl({ ...S3_CONFIG, key, expiresIn });
}

export function redirectToRemote() {
  return s3Configured();
}
