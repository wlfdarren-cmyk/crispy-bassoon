'use strict';

const $ = (sel) => document.querySelector(sel);

const state = {
  token: localStorage.getItem('cb_token') || null,
  artistId: localStorage.getItem('cb_artist_id') || null,
  artistName: localStorage.getItem('cb_artist_name') || null,
  queue: [],
  queueIndex: -1,
};

function api(path, options = {}) {
  const headers = options.headers || {};
  if (state.token) headers.Authorization = `Bearer ${state.token}`;
  return fetch(`/api${path}`, { ...options, headers }).then(async (res) => {
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Erreur ${res.status}`);
    return data;
  });
}

function streamUrl(trackId) {
  return `/api/stream/${trackId}`;
}

function fmtPlays(n) {
  return n === 1 ? '1 écoute' : `${n} écoutes`;
}

/* ---------- Navigation ---------- */

function showTab(tab) {
  const listen = tab === 'listen';
  $('#view-listen').hidden = !listen;
  $('#view-artist').hidden = listen;
  $('#tab-listen').classList.toggle('active', listen);
  $('#tab-artist').classList.toggle('active', !listen);
}

$('#tab-listen').addEventListener('click', () => showTab('listen'));
$('#tab-artist').addEventListener('click', () => showTab('artist'));

/* ---------- Player ---------- */

const audio = $('#audio');
let hls = null;

function playTrack(tracks, index) {
  const track = tracks[index];
  if (!track) return;
  state.queue = tracks;
  state.queueIndex = index;
  $('#player').hidden = false;
  $('#player-title').textContent = track.title;
  $('#player-artist').textContent = track.artist_name || '';
  attachSource(track.id);
  audio.play().catch(() => {});
}

function attachSource(trackId) {
  if (hls) {
    hls.destroy();
    hls = null;
  }
  const hlsUrl = `/api/hls/${trackId}/master.m3u8`;
  const nativeHls = audio.canPlayType('application/vnd.apple.mpegurl');
  if (window.Hls && window.Hls.isSupported()) {
    hls = new Hls({ maxBufferLength: 20 });
    hls.loadSource(hlsUrl);
    hls.on(Hls.Events.MANIFEST_PARSED, () => {});
    hls.on(Hls.Events.ERROR, (_event, data) => {
      if (data.fatal) {
        hls.destroy();
        hls = null;
        audio.src = streamUrl(trackId);
        audio.play().catch(() => {});
      }
    });
    hls.attachMedia(audio);
  } else if (nativeHls) {
    audio.src = hlsUrl;
  } else {
    audio.src = streamUrl(trackId);
  }
}

audio.addEventListener('ended', () => {
  if (state.queueIndex < state.queue.length - 1) {
    playTrack(state.queue, state.queueIndex + 1);
  }
});

function trackRow(track, tracks, index) {
  const row = document.createElement('div');
  row.className = 'track';
  const btn = document.createElement('button');
  btn.className = 'play-btn';
  btn.textContent = '▶';
  btn.setAttribute('aria-label', `Écouter ${track.title}`);
  btn.addEventListener('click', () => playTrack(tracks, index));
  const meta = document.createElement('div');
  meta.className = 'meta';
  const strong = document.createElement('strong');
  strong.textContent = track.title;
  const span = document.createElement('span');
  const parts = [track.artist_name, track.album, track.genre].filter(Boolean);
  span.textContent = parts.join(' · ');
  meta.append(strong, span);
  const plays = document.createElement('span');
  plays.className = 'plays';
  plays.textContent = fmtPlays(track.plays);
  row.append(btn, meta, plays);
  return row;
}

/* ---------- Catalogue public ---------- */

async function loadCatalog() {
  try {
    const [artists, tracks] = await Promise.all([api('/artists'), api('/tracks')]);

    const grid = $('#artists');
    grid.innerHTML = '';
    for (const artist of artists) {
      const card = document.createElement('div');
      card.className = 'artist-card';
      const strong = document.createElement('strong');
      strong.textContent = artist.name;
      const span = document.createElement('span');
      span.textContent = artist.bio || 'Artiste béninois';
      card.append(strong, span);
      card.addEventListener('click', () => {
        const own = tracks.filter((t) => t.artist_name === artist.name);
        if (own.length > 0) playTrack(own, 0);
      });
      grid.appendChild(card);
    }

    const list = $('#all-tracks');
    list.innerHTML = '';
    tracks.forEach((track, i) => list.appendChild(trackRow(track, tracks, i)));
  } catch (err) {
    console.error(err);
  }
}

/* ---------- Auth ---------- */

function showAuthError(message) {
  const el = $('#auth-error');
  el.textContent = message;
  el.hidden = false;
}

$('#auth-login-btn').addEventListener('click', () => {
  $('#auth-login-btn').classList.add('active');
  $('#auth-register-btn').classList.remove('active');
  $('#login-form').hidden = false;
  $('#register-form').hidden = true;
  $('#auth-error').hidden = true;
});

$('#auth-register-btn').addEventListener('click', () => {
  $('#auth-register-btn').classList.add('active');
  $('#auth-login-btn').classList.remove('active');
  $('#register-form').hidden = false;
  $('#login-form').hidden = true;
  $('#auth-error').hidden = true;
});

function saveSession(data) {
  state.token = data.token;
  state.artistId = data.artistId;
  state.artistName = data.name || '';
  localStorage.setItem('cb_token', data.token);
  localStorage.setItem('cb_artist_id', data.artistId);
  localStorage.setItem('cb_artist_name', state.artistName);
}

$('#login-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = new FormData(event.target);
  try {
    const data = await api('/artists/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(form)),
    });
    saveSession(data);
    await showDashboard();
  } catch (err) {
    showAuthError(err.message);
  }
});

$('#register-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = new FormData(event.target);
  try {
    const data = await api('/artists/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(form)),
    });
    saveSession(data);
    await showDashboard();
  } catch (err) {
    showAuthError(err.message);
  }
});

/* ---------- Tableau de bord artiste ---------- */

async function showDashboard() {
  $('#auth-box').hidden = true;
  $('#dash').hidden = false;
  $('#dash-title').textContent = `Catalogue de ${state.artistName}`;
  try {
    const artist = await api(`/artists/${state.artistId}`);
    const list = $('#my-tracks');
    list.innerHTML = '';
    artist.tracks.forEach((track, i) => list.appendChild(trackRow(track, artist.tracks, i)));
  } catch (err) {
    console.error(err);
  }
}

$('#upload-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const formEl = event.target;
  const status = $('#upload-status');
  status.textContent = 'Téléversement en cours…';
  const body = new FormData(formEl);
  try {
    const result = await api('/tracks', { method: 'POST', body });
    status.textContent = `${result.uploaded.length} morceau(x) ajouté(s) au catalogue ✓`;
    status.classList.add('status-ok');
    formEl.reset();
    await showDashboard();
  } catch (err) {
    status.textContent = `Échec : ${err.message}`;
    status.classList.remove('status-ok');
  }
});

/* ---------- Abonnement premium ---------- */

$('#premium-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = new FormData(event.target);
  const status = $('#premium-status');
  status.textContent = 'Création du paiement…';
  status.classList.remove('status-ok');
  try {
    const data = await api('/subscriptions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(form)),
    });
    status.textContent = 'Redirection vers le paiement (MTN MoMo / Moov Money)…';
    window.open(data.checkoutUrl, '_blank');
  } catch (err) {
    status.textContent = `Échec : ${err.message}`;
  }
});

$('#premium-check').addEventListener('submit', async (event) => {
  event.preventDefault();
  const email = new FormData(event.target).get('email');
  const status = $('#premium-check-status');
  try {
    const data = await api(`/subscriptions/status?email=${encodeURIComponent(email)}`);
    status.textContent = data.status
      ? `Abonnement : ${data.status} (${data.plan})`
      : 'Aucun abonnement trouvé pour cet email.';
    status.classList.toggle('status-ok', data.status === 'active');
  } catch (err) {
    status.textContent = `Échec : ${err.message}`;
  }
});

/* ---------- Démarrage ---------- */

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}

if (state.token && state.artistId) {
  showDashboard().catch(() => {});
}
loadCatalog();
