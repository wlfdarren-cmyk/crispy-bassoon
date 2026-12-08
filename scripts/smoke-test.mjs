const BASE = 'http://localhost:3000';
let failures = 0;

async function req(method, path, { token, body, headers = {} } = {}) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      ...(typeof body === 'string' ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body,
  });
  const buf = Buffer.from(await res.arrayBuffer());
  const h = Object.fromEntries([...res.headers.entries()].map(([k, v]) => [k.toLowerCase(), v]));
  return { status: res.status, headers: h, body: buf };
}

function multipart(fields, fileField, fileBuffer, filename, mime) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  fd.set(fileField, new Blob([fileBuffer], { type: mime }), filename);
  return fd;
}

function check(name, cond, extra = '') {
  if (cond) console.log(`PASS ${name}`);
  else { failures++; console.log(`FAIL ${name} ${extra}`); }
}

const j = (r) => { try { return JSON.parse(r.body.toString()); } catch { return null; } };

// --- Health & RTC
const health = await req('GET', '/api/health');
check('health 200 sans auth', health.status === 200 && j(health)?.ok === true);

const rtcNoAuth = await req('GET', '/api/rtc');
check('rtc sans token 401', rtcNoAuth.status === 401);

// --- Auth
const reg1 = await req('POST', '/api/auth/register', { body: JSON.stringify({ username: 'alice', password: 'password1' }) });
check('register alice 201', reg1.status === 201, `status=${reg1.status} ${reg1.body}`);
const token1 = j(reg1)?.token;

const reg2 = await req('POST', '/api/auth/register', { body: JSON.stringify({ username: 'bob', password: 'password2' }) });
const token2 = j(reg2)?.token;
check('register bob 201', reg2.status === 201);

const dup = await req('POST', '/api/auth/register', { body: JSON.stringify({ username: 'alice', password: 'password1' }) });
check('duplicate username 409', dup.status === 409);

const login = await req('POST', '/api/auth/login', { body: JSON.stringify({ username: 'alice', password: 'password1' }) });
check('login alice 200 + token', login.status === 200 && !!j(login)?.token);

const badlogin = await req('POST', '/api/auth/login', { body: JSON.stringify({ username: 'alice', password: 'wrong' }) });
check('bad login 401', badlogin.status === 401);

const me = await req('GET', '/api/auth/me', { token: token1 });
check('me returns alice', me.status === 200 && j(me)?.user?.username === 'alice');

const rtc = await req('GET', '/api/rtc', { token: token1 });
check('rtc renvoie iceServers', rtc.status === 200 && Array.isArray(j(rtc)?.iceServers) && j(rtc).iceServers.length >= 1, JSON.stringify(j(rtc)));

// --- Rooms & messages
const rooms = await req('GET', '/api/rooms', { token: token1 });
check('rooms list', rooms.status === 200 && Array.isArray(j(rooms)?.rooms) && j(rooms).rooms.includes('general'));

const noauth = await req('GET', '/api/messages/general');
check('messages sans token 401', noauth.status === 401);

const empty = await req('GET', '/api/messages/general', { token: token1 });
check('messages general vide', empty.status === 200 && j(empty)?.messages?.length === 0);

const badroom = await req('GET', '/api/messages/hacker', { token: token1 });
check('salon inconnu 400', badroom.status === 400);

// --- Upload vidéo
const fakeVideo = Buffer.alloc(100_000, 7);
const form = multipart({ room: 'videos' }, 'video', fakeVideo, 'test.mp4', 'video/mp4');
const up = await req('POST', '/api/videos', { token: token2, body: form });
check('upload video 201', up.status === 201 && j(up)?.video?.id >= 1, `status=${up.status} ${up.body.toString().slice(0, 200)}`);
const videoId = j(up)?.video?.id;

const badtype = multipart({ room: 'videos' }, 'video', Buffer.from('hello'), 'note.txt', 'text/plain');
const upBad = await req('POST', '/api/videos', { token: token2, body: badtype });
check('upload non-video 400', upBad.status === 400, `status=${upBad.status}`);

const msgs = await req('GET', '/api/messages/videos', { token: token1 });
const videoMsg = j(msgs)?.messages?.find((m) => m.kind === 'video');
check('message video dans le salon', !!videoMsg && videoMsg.video?.streamUrl === `/api/videos/${videoId}/stream`, JSON.stringify(j(msgs)).slice(0, 300));

// --- Streaming avec Range
const full = await req('GET', `/api/videos/${videoId}/stream`, { token: token1 });
check('stream 200 taille exacte', full.status === 200 && full.body.length === 100_000 && full.headers['accept-ranges'] === 'bytes');

const part = await req('GET', `/api/videos/${videoId}/stream`, { token: token1, headers: { Range: 'bytes=0-99' } });
check('stream range 206', part.status === 206 && part.body.length === 100 && part.headers['content-range'] === `bytes 0-99/100000`, `status=${part.status}`);

const oob = await req('GET', `/api/videos/${videoId}/stream`, { token: token1, headers: { Range: 'bytes=200000-' } });
check('stream range invalide 416', oob.status === 416);

const noVideo = await req('GET', '/api/videos/999/stream', { token: token1 });
check('video inconnue 404', noVideo.status === 404);

// --- Lives REST
const livesEmpty = await req('GET', '/api/lives', { token: token1 });
check('lives vide', livesEmpty.status === 200 && j(livesEmpty)?.lives?.length === 0);

// --- Socket.IO : chat + cycle de live complet
const { io } = await import('socket.io-client');
function makeClient(token) {
  return io('http://localhost:3000', { auth: { token }, transports: ['websocket'] });
}
const once = (socket, ev) => new Promise((res) => socket.once(ev, res));
const emitAck = (socket, ev, payload) => new Promise((res) => socket.emit(ev, payload, res));

const sA = makeClient(token1);
const sB = makeClient(token2);
await once(sA, 'connect');
await once(sB, 'connect');

const joinA = await emitAck(sA, 'room:join', { room: 'general' });
check('socket join general', !joinA?.error);
await emitAck(sB, 'room:join', { room: 'general' });
const joinBad = await emitAck(sA, 'room:join', { room: 'nope' });
check('socket join inconnu erreur', !!joinBad?.error);

const msgPromise = once(sA, 'chat:message');
const sendRes = await emitAck(sB, 'chat:send', { room: 'general', body: 'Salut tout le monde !' });
const chatMsg = await msgPromise;
check('socket chat:send + diffusion', sendRes?.ok && chatMsg?.body === 'Salut tout le monde !' && chatMsg?.username === 'bob', JSON.stringify(chatMsg));

// Cycle de live : A diffuse, B rejoint
const sBjoined = once(sB, 'chat:message');
const startedEvtPromise = once(sB, 'live:started');
const startRes = await emitAck(sA, 'live:start', { title: 'Soirée test' });
check('live:start retourne live', !startRes?.error && startRes?.live?.status === 'live', JSON.stringify(startRes));
const liveId = startRes?.live?.id;
const liveAnnounce = await sBjoined;
check('annonce live dans general', liveAnnounce?.kind === 'live' && liveAnnounce?.liveId === liveId);

const startedEvt = await startedEvtPromise;
check('live:started diffusé', startedEvt?.id === liveId);

const watcherPromise = once(sA, 'live:watcher');
const viewersPromise = once(sB, 'live:viewers');
const joinLive = await emitAck(sB, 'live:join', { liveId });
const watcherEvt = await watcherPromise;
check('live:join + live:watcher', !joinLive?.error && watcherEvt?.watcherId === sB.id, JSON.stringify(watcherEvt));

const offerPromise = once(sB, 'live:offer');
sA.emit('live:offer', { to: watcherEvt.watcherId, sdp: { type: 'offer', sdp: 'x' } });
const offer = await offerPromise;
check('live:offer relayé', offer?.sdp?.type === 'offer' && offer?.from === sA.id);

const answerPromise = once(sA, 'live:answer');
sB.emit('live:answer', { to: sA.id, sdp: { type: 'answer', sdp: 'y' } });
const answer = await answerPromise;
check('live:answer relayé', answer?.sdp?.type === 'answer');

const icePromise = once(sB, 'live:ice');
sA.emit('live:ice', { to: sB.id, candidate: { candidate: 'c' } });
const ice = await icePromise;
check('live:ice relayé', !!ice?.candidate);

const viewers = await viewersPromise;
check('compteur spectateurs = 1', viewers?.viewers === 1, JSON.stringify(viewers));

const endedPromise = once(sB, 'live:ended');
sA.emit('live:stop');
const ended = await endedPromise;
check('live:ended diffusé', ended?.liveId === liveId);

const livesAfter = await req('GET', '/api/lives', { token: token1 });
check('live terminé absent de la liste', j(livesAfter)?.lives?.length === 0);

const startRes2 = await emitAck(sA, 'live:start', { title: 'Encore' });
const endedPromise2 = once(sB, 'live:ended');
sA.disconnect();
const ended2 = await endedPromise2;
check('déconnexion diffuseur => live:ended', ended2?.liveId === startRes2?.live?.id);

sB.disconnect();
console.log(failures === 0 ? '\nTOUS LES TESTS PASSENT' : `\n${failures} ÉCHEC(S)`);
process.exit(failures === 0 ? 0 : 1);
