import { useEffect, useRef, useState } from 'react';
import { getSocket } from '../socket.js';
import { getRtcConfig, RTC_FALLBACK } from '../webrtc.js';

export default function LiveBroadcaster({ onClose }) {
  const [title, setTitle] = useState('');
  const [live, setLive] = useState(null);
  const [viewers, setViewers] = useState(0);
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);

  const previewRef = useRef(null);
  const streamRef = useRef(null);
  const peersRef = useRef(new Map());
  const rtcConfigRef = useRef(null);

  useEffect(() => {
    getRtcConfig().then((config) => {
      rtcConfigRef.current = config;
    });
  }, []);

  useEffect(() => {
    const socket = getSocket();

    function createPeer(watcherId) {
      const stream = streamRef.current;
      if (!stream) return;
      const pc = new RTCPeerConnection(rtcConfigRef.current || RTC_FALLBACK);
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      pc.onicecandidate = (e) => {
        if (e.candidate) {
          socket.emit('live:ice', { to: watcherId, candidate: e.candidate });
        }
      };
      peersRef.current.set(watcherId, pc);
      pc.createOffer()
        .then((offer) => pc.setLocalDescription(offer))
        .then(() => {
          socket.emit('live:offer', { to: watcherId, sdp: pc.localDescription });
        })
        .catch(() => peersRef.current.delete(watcherId));
    }

    const onWatcher = ({ watcherId }) => createPeer(watcherId);
    const onAnswer = async ({ from, sdp }) => {
      const pc = peersRef.current.get(from);
      if (pc) await pc.setRemoteDescription(sdp).catch(() => {});
    };
    const onIce = ({ from, candidate }) => {
      const pc = peersRef.current.get(from);
      if (pc) pc.addIceCandidate(candidate).catch(() => {});
    };
    const onWatcherLeft = ({ watcherId }) => {
      peersRef.current.get(watcherId)?.close();
      peersRef.current.delete(watcherId);
    };
    const onViewers = ({ viewers: n }) => setViewers(n);

    socket.on('live:watcher', onWatcher);
    socket.on('live:answer', onAnswer);
    socket.on('live:ice', onIce);
    socket.on('live:watcher-left', onWatcherLeft);
    socket.on('live:viewers', onViewers);

    return () => {
      socket.off('live:watcher', onWatcher);
      socket.off('live:answer', onAnswer);
      socket.off('live:ice', onIce);
      socket.off('live:watcher-left', onWatcherLeft);
      socket.off('live:viewers', onViewers);
    };
  }, []);

  async function start() {
    setStarting(true);
    setError('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });
      streamRef.current = stream;
      if (previewRef.current) previewRef.current.srcObject = stream;
      getSocket().emit('live:start', { title }, (res) => {
        if (res?.error) {
          setError(res.error);
          cleanup();
        } else {
          setLive(res.live);
        }
        setStarting(false);
      });
    } catch (err) {
      setError(
        err.name === 'NotAllowedError'
          ? 'Accès à la caméra refusé'
          : 'Caméra/micro indisponible'
      );
      setStarting(false);
    }
  }

  function cleanup() {
    peersRef.current.forEach((pc) => pc.close());
    peersRef.current.clear();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }

  function stop() {
    getSocket().emit('live:stop');
    cleanup();
    onClose();
  }

  useEffect(() => cleanup, []);

  return (
    <div className="modal-backdrop" onClick={live ? undefined : onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>🔴 Passer en direct</h2>

        {!live && (
          <>
            <label>
              Titre du direct
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex : Soirée jeu 🎮"
                maxLength={120}
              />
            </label>
            <div className="live-preview empty">
              <span>La caméra s'activera au démarrage</span>
            </div>
            {error && <p className="chat-error">{error}</p>}
            <div className="modal-actions">
              <button className="btn" onClick={onClose} disabled={starting}>
                Annuler
              </button>
              <button className="btn danger" onClick={start} disabled={starting}>
                {starting ? 'Activation…' : 'Démarrer le direct'}
              </button>
            </div>
          </>
        )}

        {live && (
          <>
            <p className="live-status">
              Vous êtes en direct · <strong>{viewers}</strong>{' '}
              {viewers > 1 ? 'spectateurs' : 'spectateur'}
            </p>
            <video
              ref={previewRef}
              className="live-preview"
              autoPlay
              muted
              playsInline
            />
            {error && <p className="chat-error">{error}</p>}
            <div className="modal-actions">
              <button className="btn danger" onClick={stop}>
                Terminer le direct
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
