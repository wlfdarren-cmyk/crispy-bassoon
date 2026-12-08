import { useEffect, useRef, useState } from 'react';
import { getSocket } from '../socket.js';
import { getRtcConfig } from '../webrtc.js';

export default function LiveViewer({ liveId, onClose }) {
  const [state, setState] = useState('connecting');
  const [viewers, setViewers] = useState(0);
  const [host, setHost] = useState('');
  const videoRef = useRef(null);
  const pcRef = useRef(null);

  useEffect(() => {
    const socket = getSocket();

    socket.emit('live:join', { liveId }, (res) => {
      if (res?.error) {
        setState('error');
      } else {
        setHost(res.live.username);
        setViewers(res.live.viewers);
        setState('connecting');
      }
    });

    const onOffer = async ({ from, sdp }) => {
      const config = await getRtcConfig();
      const pc = new RTCPeerConnection(config);
      pcRef.current = pc;
      pc.ontrack = (e) => {
        if (videoRef.current) {
          videoRef.current.srcObject = e.streams[0];
          setState('playing');
        }
      };
      pc.onicecandidate = (e) => {
        if (e.candidate) socket.emit('live:ice', { to: from, candidate: e.candidate });
      };
      await pc.setRemoteDescription(sdp);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit('live:answer', { to: from, sdp: pc.localDescription });
    };

    const onIce = ({ from, candidate }) => {
      pcRef.current?.addIceCandidate(candidate).catch(() => {});
    };

    const onViewers = ({ viewers: n }) => setViewers(n);

    const onEnded = () => {
      pcRef.current?.close();
      pcRef.current = null;
      setState('ended');
    };

    socket.on('live:offer', onOffer);
    socket.on('live:ice', onIce);
    socket.on('live:viewers', onViewers);
    socket.on('live:ended', onEnded);

    return () => {
      socket.off('live:offer', onOffer);
      socket.off('live:ice', onIce);
      socket.off('live:viewers', onViewers);
      socket.off('live:ended', onEnded);
      socket.emit('live:leave');
      pcRef.current?.close();
      pcRef.current = null;
    };
  }, [liveId]);

  return (
    <div className="modal-backdrop">
      <div className="modal wide" onClick={(e) => e.stopPropagation()}>
        <h2>
          🔴 Direct de {host || '…'}
        </h2>
        <div className={`live-stage ${state}`}>
          <video ref={videoRef} autoPlay playsInline />
          {state === 'connecting' && <span>Connexion au direct…</span>}
          {state === 'ended' && <span>Le direct est terminé.</span>}
          {state === 'error' && <span>Impossible de rejoindre ce direct.</span>}
        </div>
        <p className="live-status">
          {state === 'playing' && (
            <>
              <strong>{viewers}</strong> {viewers > 1 ? 'spectateurs' : 'spectateur'}
            </>
          )}
        </p>
        <div className="modal-actions">
          <button className="btn" onClick={onClose}>
            Quitter
          </button>
        </div>
      </div>
    </div>
  );
}
