'use strict';

const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');

const execFileAsync = promisify(execFile);

const HLS_DIR = process.env.HLS_DIR || path.join(__dirname, '..', 'uploads', 'hls');
const SEGMENT_SECONDS = 4;

const RENDITIONS = [
  { name: '64k', bitrate: 64000, bandwidth: 80000 },
  { name: '192k', bitrate: 192000, bandwidth: 220000 },
];

let ffmpegPath = null;
try {
  ffmpegPath = require('ffmpeg-static');
  if (ffmpegPath && !fs.existsSync(ffmpegPath)) ffmpegPath = null;
} catch {
  ffmpegPath = null;
}
if (!ffmpegPath) {
  ffmpegPath = new Promise((resolve) => {
    execFileAsync('ffmpeg', ['-version'])
      .then(() => resolve('ffmpeg'))
      .catch(() => resolve(null));
  });
} else {
  ffmpegPath = Promise.resolve(ffmpegPath);
}

const jobs = new Map();

function transcodeRendition(ffmpeg, filePath, outDir, rendition) {
  const renditionDir = path.join(outDir, rendition.name);
  fs.mkdirSync(renditionDir, { recursive: true });
  const args = [
    '-y', '-i', filePath, '-vn',
    '-c:a', 'aac', '-b:a', `${rendition.bitrate}k`, '-ac', '2', '-ar', '44100',
    '-f', 'hls',
    '-hls_time', String(SEGMENT_SECONDS),
    '-hls_playlist_type', 'vod',
    '-hls_segment_filename', path.join(renditionDir, 'seg_%03d.ts'),
    path.join(renditionDir, 'index.m3u8'),
  ];
  return new Promise((resolve, reject) => {
    execFile(ffmpeg, args, { maxBuffer: 10 * 1024 * 1024 }, (err, _stdout, stderr) => {
      if (err) reject(new Error(String(stderr).split('\n').slice(-5).join('\n')));
      else resolve();
    });
  });
}

function writeMasterPlaylist(outDir) {
  const lines = ['#EXTM3U', '#EXT-X-VERSION:3'];
  for (const r of RENDITIONS) {
    lines.push(`#EXT-X-STREAM-INF:BANDWIDTH=${r.bandwidth},CODECS="mp4a.40.2"`);
    lines.push(`${r.name}/index.m3u8`);
  }
  fs.writeFileSync(path.join(outDir, 'master.m3u8'), lines.join('\n') + '\n');
}

async function ensureHls(trackId, filePath) {
  const outDir = path.join(HLS_DIR, String(trackId));
  const master = path.join(outDir, 'master.m3u8');

  if (fs.existsSync(master)) return outDir;

  if (jobs.has(trackId)) return jobs.get(trackId);

  const job = (async () => {
    const ffmpeg = await ffmpegPath;
    if (!ffmpeg) {
      const err = new Error('Transcodage HLS indisponible : ffmpeg non trouvé');
      err.status = 503;
      throw err;
    }
    fs.rmSync(outDir, { recursive: true, force: true });
    fs.mkdirSync(outDir, { recursive: true });
    try {
      await Promise.all(RENDITIONS.map((r) => transcodeRendition(ffmpeg, filePath, outDir, r)));
      writeMasterPlaylist(outDir);
      return outDir;
    } catch (err) {
      fs.rmSync(outDir, { recursive: true, force: true });
      throw err;
    } finally {
      jobs.delete(trackId);
    }
  })();

  jobs.set(trackId, job);
  return job;
}

function resolveHlsFile(trackId, file) {
  if (!/^[\w./-]+$/.test(file) || file.includes('..')) return null;
  const outDir = path.join(HLS_DIR, String(trackId));
  const filePath = path.resolve(outDir, file);
  if (!filePath.startsWith(path.resolve(outDir) + path.sep)) return null;
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) return null;
  return filePath;
}

module.exports = { ensureHls, resolveHlsFile, HLS_DIR };
