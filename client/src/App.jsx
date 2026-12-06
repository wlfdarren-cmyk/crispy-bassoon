import { useEffect, useState } from 'react';
import { api, setToken, getToken } from './api.js';
import { getSocket, reconnectSocket, disconnectSocket } from './socket.js';
import AuthScreen from './components/AuthScreen.jsx';
import Chat from './components/Chat.jsx';
import LiveBroadcaster from './components/LiveBroadcaster.jsx';
import LiveViewer from './components/LiveViewer.jsx';

const ROOM_LABELS = {
  general: 'Général',
  videos: 'Vidéos',
  detente: 'Détente',
};

export default function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  const [rooms, setRooms] = useState(['general', 'videos', 'detente']);
  const [room, setRoom] = useState('general');
  const [lives, setLives] = useState([]);
  const [watching, setWatching] = useState(null);
  const [broadcasting, setBroadcasting] = useState(false);

  useEffect(() => {
    if (!getToken()) {
      setChecking(false);
      return;
    }
    api
      .me()
      .then((data) => startSession(data.user))
      .catch(() => setToken(null))
      .finally(() => setChecking(false));
  }, []);

  function startSession(sessionUser) {
    reconnectSocket();
    setUser(sessionUser);
    api.rooms().then((d) => d.rooms?.length && setRooms(d.rooms)).catch(() => {});
    refreshLives();
  }

  function refreshLives() {
    api
      .lives()
      .then((d) => setLives(d.lives))
      .catch(() => {});
  }

  useEffect(() => {
    if (!user) return;
    const socket = getSocket();
    const onStarted = (live) => setLives((prev) => [live, ...prev.filter((l) => l.id !== live.id)]);
    const onEnded = ({ liveId }) =>
      setLives((prev) => prev.filter((l) => l.id !== liveId));
    socket.on('live:started', onStarted);
    socket.on('live:ended', onEnded);
    return () => {
      socket.off('live:started', onStarted);
      socket.off('live:ended', onEnded);
    };
  }, [user]);

  function handleAuthed(sessionUser, token) {
    setToken(token);
    startSession(sessionUser);
  }

  function logout() {
    disconnectSocket();
    setToken(null);
    setUser(null);
    setLives([]);
    setBroadcasting(false);
    setWatching(null);
  }

  if (checking) {
    return <div className="auth-screen"><p className="muted">Chargement…</p></div>;
  }

  if (!user) return <AuthScreen onAuthed={handleAuthed} />;

  return (
    <div className="app">
      <header className="topbar">
        <h1 className="topbar-logo">
          <span className="logo-dot" /> Crispy Bassoon
        </h1>
        <div className="topbar-actions">
          <button className="btn danger" onClick={() => setBroadcasting(true)}>
            🔴 Passer en direct
          </button>
          <span className="user-badge">{user.username}</span>
          <button className="btn ghost" onClick={logout}>
            Déconnexion
          </button>
        </div>
      </header>

      <div className="layout">
        <aside className="sidebar">
          <h3>Salons</h3>
          <nav className="room-list">
            {rooms.map((r) => (
              <button
                key={r}
                className={`room-item ${r === room ? 'active' : ''}`}
                onClick={() => setRoom(r)}
              >
                # {ROOM_LABELS[r] || r}
              </button>
            ))}
          </nav>

          <h3>
            En direct <span className="live-count">{lives.length}</span>
          </h3>
          <div className="live-list">
            {lives.length === 0 && <p className="muted small">Aucun direct en cours</p>}
            {lives.map((live) => (
              <button
                key={live.id}
                className="live-item"
                onClick={() => setWatching(live.id)}
              >
                <span className="live-pulse" />
                <span className="live-item-main">
                  <strong>{live.username}</strong>
                  <small>{live.title}</small>
                </span>
                <span className="live-item-viewers">👁 {live.viewers}</span>
              </button>
            ))}
          </div>
        </aside>

        <main className="main">
          <div className="room-header">
            <h2># {ROOM_LABELS[room] || room}</h2>
            <span className="muted small">
              Discutez, envoyez des vidéos 🎥, lancez des directs 🔴
            </span>
          </div>
          <Chat user={user} room={room} lives={lives} onWatch={setWatching} />
        </main>
      </div>

      {broadcasting && (
        <LiveBroadcaster
          onClose={() => {
            setBroadcasting(false);
            refreshLives();
          }}
        />
      )}
      {watching !== null && (
        <LiveViewer liveId={watching} onClose={() => setWatching(null)} />
      )}
    </div>
  );
}
