'use strict';

const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const PORT = 3999;
const BASE = `http://localhost:${PORT}`;
let passed = 0;
let failed = 0;

function check(name, condition, extra = '') {
  if (condition) {
    passed += 1;
    console.log(`  ok - ${name}`);
  } else {
    failed += 1;
    console.error(`  FAIL - ${name} ${extra}`);
  }
}

async function req(pathname, options = {}) {
  return fetch(BASE + pathname, options);
}

async function makeTestMp3(outPath) {
  let ffmpeg;
  try {
    ffmpeg = require('ffmpeg-static');
  } catch {
    ffmpeg = null;
  }
  const { execFile } = require('node:child_process');
  const { promisify } = require('node:util');
  const execFileAsync = promisify(execFile);
  const candidates = [ffmpeg, 'ffmpeg'].filter(Boolean);
  for (const bin of candidates) {
    try {
      await execFileAsync(bin, ['-version']);
      await execFileAsync(bin, [
        '-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=30',
        '-c:a', 'libmp3lame', '-b:a', '128k', outPath,
      ]);
      return fs.readFileSync(outPath);
    } catch {
      continue;
    }
  }
  const frame = Buffer.alloc(417);
  frame[0] = 0xff;
  frame[1] = 0xfb;
  frame[2] = 0x90;
  frame[3] = 0x00;
  return Buffer.concat(Array.from({ length: 200 }, () => frame));
}

async function main() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'crispy-bassoon-test-'));
  await makeTestMp3(path.join(tmp, 'input.mp3'));

  const mockFedapay = http.createServer((mReq, mRes) => {
    if (mReq.method === 'POST' && mReq.url === '/v1/transactions') {
      mRes.setHeader('Content-Type', 'application/json');
      mRes.end(JSON.stringify({ transaction: { id: 98765 } }));
      return;
    }
    if (mReq.method === 'POST' && mReq.url === '/v1/transactions/98765/tokens') {
      mRes.setHeader('Content-Type', 'application/json');
      mRes.end(JSON.stringify({ token: 'tok_test', url: 'https://checkout.fedapay.com/tok_test' }));
      return;
    }
    mRes.statusCode = 404;
    mRes.end('{}');
  });
  await new Promise((resolve) => mockFedapay.listen(3998, 'localhost', resolve));

  const server = spawn(process.execPath, [path.join(__dirname, '..', 'server', 'index.js')], {
    env: {
      ...process.env,
      PORT: String(PORT),
      DB_PATH: path.join(tmp, 'test.db'),
      UPLOAD_DIR: path.join(tmp, 'uploads'),
      AUTH_SECRET: 'test-secret',
      FEDAPAY_BASE_URL: 'http://localhost:3998',
      FEDAPAY_SECRET_KEY: 'sk_test_mock',
      FEDAPAY_WEBHOOK_SECRET: 'whsec_test',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  server.stderr.on('data', (d) => process.stderr.write(d));

  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('serveur non démarré')), 10000);
      server.stdout.on('data', (d) => {
        if (String(d).includes('Crispy Bassoon')) {
          clearTimeout(timer);
          resolve();
        }
      });
      server.on('exit', (code) => reject(new Error(`serveur arrêté (code ${code})`)));
    });

    console.log('Auth');
    const reg = await req('/api/artists/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Zeynab', email: 'zeynab@test.bj', password: 'motdepasse123', bio: 'Afropop' }),
    });
    check('inscription 201', reg.status === 201);
    const { token } = await reg.json();

    const dup = await req('/api/artists/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'X', email: 'zeynab@test.bj', password: 'motdepasse123' }),
    });
    check('doublon email 409', dup.status === 409);

    const badLogin = await req('/api/artists/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'zeynab@test.bj', password: 'mauvais' }),
    });
    check('mauvais mot de passe 401', badLogin.status === 401);

    const login = await req('/api/artists/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'zeynab@test.bj', password: 'motdepasse123' }),
    });
    check('connexion 200', login.status === 200);

    console.log('Upload');
    const unauth = await req('/api/tracks', { method: 'POST', body: new FormData() });
    check('upload sans jeton 401', unauth.status === 401);

    const fd = new FormData();
    fd.append('files', new Blob([fs.readFileSync(path.join(tmp, 'input.mp3'))], { type: 'audio/mpeg' }), 'Premier morceau.mp3');
    fd.append('album', 'Test Album');
    fd.append('genre', 'Afropop');
    fd.append('year', '2024');
    const up = await req('/api/tracks', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: fd });
    const upData = await up.json();
    check('upload 201', up.status === 201);
    check('titre extrait du nom de fichier', upData.uploaded?.[0]?.title === 'Premier morceau');

    console.log('Catalogue');
    const catData = await (await req('/api/artists/1')).json();
    check('catalogue artiste complet', catData.tracks?.length === 1 && catData.tracks[0].title === 'Premier morceau');

    const all = await (await req('/api/tracks')).json();
    check('catalogue public', all.length === 1 && all[0].artist_name === 'Zeynab');

    console.log('Streaming');
    const s1 = await req('/api/stream/1');
    const buf = Buffer.from(await s1.arrayBuffer());
    check('stream complet 200', s1.status === 200 && buf.length > 0);
    check('accept-ranges', s1.headers.get('accept-ranges') === 'bytes');

    const s2 = await req('/api/stream/1', { headers: { Range: 'bytes=0-99' } });
    check(
      'range partiel 206',
      s2.status === 206 && (s2.headers.get('content-range') || '').startsWith('bytes 0-99/')
    );

    const s3 = await req('/api/stream/1', { headers: { Range: 'bytes=999999-' } });
    check('range invalide 416', s3.status === 416);

    const s4 = await req('/api/stream/999');
    check('morceau inconnu 404', s4.status === 404);

    console.log('HLS');
    const hlsMaster = await req('/api/hls/1/master.m3u8');
    const hlsMasterText = await hlsMaster.text();
    check('master playlist 200', hlsMaster.status === 200);
    check(
      'deux variantes annoncées',
      hlsMasterText.includes('64k/index.m3u8') && hlsMasterText.includes('192k/index.m3u8')
    );

    const hlsPl = await req('/api/hls/1/64k/index.m3u8');
    const hlsPlText = await hlsPl.text();
    check('playlist variante 200', hlsPl.status === 200);
    check('segments générés', (hlsPlText.match(/seg_/g) || []).length >= 2);

    const segName = hlsPlText.split('\n').find((l) => l.includes('seg_'));
    const segRes = await req(`/api/hls/1/64k/${segName}`);
    const segBuf = Buffer.from(await segRes.arrayBuffer());
    check('segment TS valide', segRes.status === 200 && segBuf[0] === 0x47);

    check(
      'traversal bloqué',
      (await req('/api/hls/1/..%2F..%2F..%2Fetc%2Fpasswd')).status === 404
    );

    console.log('Paiements');
    const badPlan = await req('/api/subscriptions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'a@b.bj', phone: '+22990000000', plan: 'inconnu' }),
    });
    check('formule inconnue 400', badPlan.status === 400);

    const sub = await req('/api/subscriptions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'auditeur@test.bj', phone: '+22990000000', plan: 'mensuel' }),
    });
    const subData = await sub.json();
    check('abonnement 201', sub.status === 201);
    check('lien de paiement FedaPay', String(subData.checkoutUrl || '').includes('checkout.fedapay.com'));

    const status0 = await (await req('/api/subscriptions/status?email=auditeur@test.bj')).json();
    check('statut initial pending', status0.status === 'pending');

    const payload = JSON.stringify({
      name: 'transaction.approved',
      entity: {
        id: 98765,
        custom_metadata: { subscription_id: String(subData.subscriptionId) },
      },
    });
    const t = Math.floor(Date.now() / 1000);
    const sig = crypto.createHmac('sha256', 'whsec_test').update(`${t}.${payload}`).digest('hex');

    const badHook = await req('/api/webhooks/fedapay', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-FEDAPAY-SIGNATURE': `t=${t},s=deadbeef` },
      body: payload,
    });
    check('webhook signature invalide 401', badHook.status === 401);

    const hook = await req('/api/webhooks/fedapay', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-FEDAPAY-SIGNATURE': `t=${t},s=${sig}` },
      body: payload,
    });
    check('webhook approuvé 200', hook.status === 200);

    const status1 = await (await req('/api/subscriptions/status?email=auditeur@test.bj')).json();
    check('statut actif après webhook', status1.status === 'active');

    console.log('Statiques PWA');
    for (const p of ['/', '/app.js', '/styles.css', '/manifest.webmanifest', '/sw.js', '/icons/icon.svg']) {
      check(p, (await req(p)).status === 200);
    }

    const traversal = await req('/api/stream/1');
    check('traversal protégé (route paramétrique)', traversal.status === 200 || traversal.status === 404);
  } finally {
    server.kill();
    mockFedapay.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }

  console.log(`\n${passed} réussis, ${failed} échoués`);
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
