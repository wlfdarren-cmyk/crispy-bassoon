import { useEffect, useRef, useState } from 'react';
import { api, uploadVideo } from '../api.js';
import { getSocket } from '../socket.js';

function formatTime(iso) {
  try {
    return new Date(iso + 'Z').toLocaleTimeString('fr-FR', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function formatSize(bytes) {
  if (bytes > 1024 * 1024 * 1024) return (bytes / 1024 ** 3).toFixed(1) + ' Go';
  if (bytes > 1024 * 1024) return (bytes / 1024 ** 2).toFixed(1) + ' Mo';
  return Math.max(1, Math.round(bytes / 1024)) + ' Ko';
}

function Message({ message, isMine, lives, onWatch }) {
  const liveActive = lives.some((l) => l.id === message.liveId);
  return (
    <div className={`msg ${isMine ? 'mine' : ''}`}>
      <div className="msg-head">
        <span className="msg-author">{isMine ? 'Vous' : message.username}</span>
        <span className="msg-time">{formatTime(message.createdAt)}</span>
      </div>

      {message.kind === 'text' && <p className="msg-body">{message.body}</p>}

      {message.kind === 'video' && message.video && (
        <figure className="msg-video">
          <video controls preload="metadata" src={message.video.streamUrl} />
          <figcaption>
            🎬 {message.video.originalName}{' '}
            <span className="muted">({formatSize(message.video.size)})</span>
          </figcaption>
        </figure>
      )}

      {message.kind === 'live' && (
        <div className="msg-live">
          <span>🔴 {message.username} a lancé un direct</span>
          {liveActive ? (
            <button className="btn small" onClick={() => onWatch(message.liveId)}>
              Rejoindre
            </button>
          ) : (
            <span className="muted">terminé</span>
          )}
        </div>
      )}
    </div>
  );
}

export default function Chat({ user, room, lives, onWatch }) {
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [uploadPct, setUploadPct] = useState(null);
  const [error, setError] = useState('');
  const fileRef = useRef(null);
  const feedRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    setMessages([]);
    api
      .messages(room)
      .then((data) => {
        if (!cancelled) setMessages(data.messages);
      })
      .catch((err) => setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [room]);

  useEffect(() => {
    const socket = getSocket();
    const onMessage = (message) => {
      if (message.room !== room) return;
      setMessages((prev) =>
        prev.some((m) => m.id === message.id) ? prev : [...prev, message]
      );
    };
    socket.on('chat:message', onMessage);
    return () => socket.off('chat:message', onMessage);
  }, [room]);

  useEffect(() => {
    feedRef.current?.scrollTo({ top: feedRef.current.scrollHeight });
  }, [messages]);

  function send(e) {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setDraft('');
    getSocket().emit('chat:send', { room, body: text }, (res) => {
      if (res?.error) {
        setError(res.error);
        setDraft(text);
      }
    });
  }

  async function pickVideo(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setUploadPct(0);
    try {
      await uploadVideo(room, file, setUploadPct);
    } catch (err) {
      setError(err.message);
    } finally {
      setUploadPct(null);
    }
  }

  return (
    <section className="chat">
      <div className="chat-feed" ref={feedRef}>
        {messages.length === 0 && (
          <p className="chat-empty">Aucun message pour l'instant. Lancez la discussion !</p>
        )}
        {messages.map((m) => (
          <Message
            key={m.id}
            message={m}
            isMine={m.userId === user.id}
            lives={lives}
            onWatch={onWatch}
          />
        ))}
      </div>

      {uploadPct !== null && (
        <div className="upload-bar">
          <div className="upload-fill" style={{ width: `${uploadPct}%` }} />
          <span>Envoi de la vidéo… {uploadPct}%</span>
        </div>
      )}
      {error && <p className="chat-error">{error}</p>}

      <form className="composer" onSubmit={send}>
        <button
          type="button"
          className="btn icon"
          title="Envoyer une vidéo"
          onClick={() => fileRef.current?.click()}
          disabled={uploadPct !== null}
        >
          🎥
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="video/*"
          hidden
          onChange={pickVideo}
        />
        <input
          className="composer-input"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={`Message dans #${room}…`}
          maxLength={2000}
        />
        <button className="btn primary" disabled={!draft.trim()}>
          Envoyer
        </button>
      </form>
    </section>
  );
}
