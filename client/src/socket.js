import { io } from 'socket.io-client';
import { getToken } from './api.js';

let socket = null;

export function getSocket() {
  if (!socket) {
    socket = io('/', { auth: { token: getToken() } });
  }
  return socket;
}

export function reconnectSocket() {
  if (socket) socket.disconnect();
  socket = io('/', { auth: { token: getToken() } });
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
