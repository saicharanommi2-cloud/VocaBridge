// VocaBridge QR-Based Smart Communication API & Real-Time SSE Service

import { apiRequest, getAccessToken } from './auth';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

// Owner / Caregiver authenticated endpoints
export async function fetchQrProfile(profileId) {
  return apiRequest(`/qr/profile?profileId=${encodeURIComponent(profileId)}`);
}

export async function saveQrProfile(payload) {
  return apiRequest('/qr/profile', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function regenerateQrCode(profileId) {
  return apiRequest('/qr/profile/regenerate', {
    method: 'POST',
    body: JSON.stringify({ profileId }),
  });
}

export async function setQrActiveStatus(profileId, isActive) {
  return apiRequest('/qr/profile/status', {
    method: 'PATCH',
    body: JSON.stringify({ profileId, isActive }),
  });
}

export async function fetchQrRequests(profileId) {
  return apiRequest(`/qr/requests?profileId=${encodeURIComponent(profileId)}`);
}

export async function updateQrRequestStatus(requestId, status) {
  return apiRequest(`/qr/requests/${encodeURIComponent(requestId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export async function fetchQrMessages(profileId, requestId = '') {
  const qs = new URLSearchParams({ profileId });
  if (requestId) qs.set('requestId', requestId);
  return apiRequest(`/qr/messages?${qs.toString()}`);
}

export async function sendOwnerQrMessage({ profileId, requestId, text, senderRole = 'user', language = 'en' }) {
  return apiRequest('/qr/messages', {
    method: 'POST',
    body: JSON.stringify({ profileId, requestId, text, senderRole, language }),
  });
}

export function subscribeOwnerQrEvents(profileId, handlers = {}) {
  const token = getAccessToken();
  if (!profileId || !token || typeof EventSource === 'undefined') return () => {};
  const url = `${API_BASE}/qr/events?profileId=${encodeURIComponent(profileId)}&token=${encodeURIComponent(token)}`;
  const es = new EventSource(url);

  if (handlers.onMessage) es.addEventListener('message', (e) => handlers.onMessage(JSON.parse(e.data)));
  if (handlers.onRequest) es.addEventListener('request', (e) => handlers.onRequest(JSON.parse(e.data)));
  if (handlers.onActivity) es.addEventListener('activity', (e) => handlers.onActivity(JSON.parse(e.data)));
  if (handlers.onScan) es.addEventListener('scan', (e) => handlers.onScan(JSON.parse(e.data)));
  if (handlers.onAssistance) es.addEventListener('assistance', (e) => handlers.onAssistance(JSON.parse(e.data)));

  return () => es.close();
}

// Public Visitor Portal endpoints (token-protected, zero login needed)
async function publicJson(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function fetchPublicQrProfile(token) {
  return publicJson(`/qr/public/${encodeURIComponent(token)}`);
}

export async function submitPublicQrRequest(token, { visitorName, visitorNote }) {
  return publicJson(`/qr/public/${encodeURIComponent(token)}/request`, {
    method: 'POST',
    body: JSON.stringify({ visitorName, visitorNote }),
  });
}

export async function requestPublicQrAssistance(token, payload) {
  return publicJson(`/qr/public/${encodeURIComponent(token)}/assist`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function fetchPublicQrMessages(token, sessionToken) {
  return publicJson(
    `/qr/public/${encodeURIComponent(token)}/messages?sessionToken=${encodeURIComponent(sessionToken)}`
  );
}

export async function sendPublicQrMessage(token, { sessionToken, text, language = 'en' }) {
  return publicJson(`/qr/public/${encodeURIComponent(token)}/messages`, {
    method: 'POST',
    body: JSON.stringify({ sessionToken, text, language }),
  });
}

export async function sendPublicQuickTap(token, { sessionToken = '', text, language = 'en', visitorName = 'QR Visitor' }) {
  return publicJson(`/qr/public/${encodeURIComponent(token)}/quick-tap`, {
    method: 'POST',
    body: JSON.stringify({ sessionToken, text, language, visitorName }),
  });
}

export function subscribePublicQrStream(token, sessionToken, handlers = {}) {
  if (!token || !sessionToken || typeof EventSource === 'undefined') return () => {};
  const url = `${API_BASE}/qr/public/${encodeURIComponent(token)}/stream?sessionToken=${encodeURIComponent(sessionToken)}`;
  const es = new EventSource(url);
  if (handlers.onMessage) es.addEventListener('message', (e) => handlers.onMessage(JSON.parse(e.data)));
  if (handlers.onStatus) es.addEventListener('status', (e) => handlers.onStatus(JSON.parse(e.data)));
  return () => es.close();
}
