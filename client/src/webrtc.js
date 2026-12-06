import { authHeaders } from './api.js';

const FALLBACK_CONFIG = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
};

let cached = null;

export async function getRtcConfig() {
  if (cached) return cached;
  try {
    const res = await fetch('/api/rtc', { headers: authHeaders() });
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data.iceServers) && data.iceServers.length) {
        cached = { iceServers: data.iceServers };
        return cached;
      }
    }
  } catch {
    /* configuration par défaut */
  }
  return FALLBACK_CONFIG;
}

export const RTC_FALLBACK = FALLBACK_CONFIG;
