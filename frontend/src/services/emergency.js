// VocaBridge Real Emergency Alert & Caretaker Notification Service
// Uses only REAL phone numbers entered by the user/caregiver — never invented numbers.

import { apiRequest, getAccessToken } from './auth';

export const DEFAULT_EMERGENCY_SERVICES = [
  { id: 'svc_police', name: 'Police', relationship: 'Emergency Helpline', phone: '100', tone: 'police' },
  { id: 'svc_ambulance', name: 'Ambulance', relationship: 'Medical Emergency', phone: '108', tone: 'ambulance' },
  { id: 'svc_fire', name: 'Fire Office', relationship: 'Fire & Rescue', phone: '101', tone: 'fire' },
];

export function cleanPhoneNumber(raw) {
  const s = String(raw || '').trim();
  const hasPlus = s.startsWith('+');
  const digits = s.replace(/\D/g, '');
  if (!digits) return '';
  // Keep short official emergency helpline numbers (100, 101, 108, 112) unmodified
  if (!hasPlus && digits.length <= 5) return digits;
  if (hasPlus) return `+${digits}`;
  // Default 10-digit numbers without country code to India (+91) E.164
  if (digits.length === 10) return `+91${digits}`;
  return `+${digits}`;
}

export function isValidPhoneNumber(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

export function formatWhatsAppNumber(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  // If 10 digits with no country code, default to India (+91) for WA deep links
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

export function buildEmergencyAlertText({
  callerName,
  callerEmail,
  callerPhone,
  callerAddress,
  bloodGroup,
  allergies,
  message,
  location,
}) {
  const lines = [
    `EMERGENCY ALERT — VocaBridge AAC`,
    `Caller: ${callerName || 'VocaBridge User'}`,
  ];
  if (callerEmail) lines.push(`Caller Email: ${callerEmail}`);
  if (callerPhone) lines.push(`Caller Phone: ${callerPhone}`);
  if (callerAddress) lines.push(`Address/Location: ${callerAddress}`);
  if (bloodGroup) lines.push(`Blood Group: ${bloodGroup}`);
  if (allergies) lines.push(`Allergies: ${allergies}`);
  lines.push(`Message: ${message || 'I need help right now.'}`);
  lines.push(`Time: ${new Date().toLocaleString()}`);
  if (location?.lat != null && location?.lng != null) {
    lines.push(`Live Map: https://maps.google.com/?q=${location.lat},${location.lng}`);
  }
  return lines.join('\n');
}

export function buildCallHref(phone) {
  return `tel:${cleanPhoneNumber(phone)}`;
}

export function buildSmsHref(phone, bodyText) {
  return `sms:${cleanPhoneNumber(phone)}?body=${encodeURIComponent(bodyText)}`;
}

export function buildWhatsAppHref(phone, bodyText) {
  return `https://wa.me/${formatWhatsAppNumber(phone)}?text=${encodeURIComponent(bodyText)}`;
}

export function buildMailtoHref(email, subject, bodyText) {
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(bodyText)}`;
}

export function isValidEmail(raw) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(raw || '').trim());
}

export function isNotificationSupported() {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission() {
  if (!isNotificationSupported()) return 'unsupported';
  return Notification.permission; // 'default' | 'granted' | 'denied'
}

export async function requestNotificationPermission() {
  if (!isNotificationSupported()) return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export async function sendBrowserNotification(title, body) {
  if (!isNotificationSupported() || Notification.permission !== 'granted') {
    return false;
  }
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, {
          body,
          icon: '/icon.svg',
          badge: '/icon.svg',
          tag: 'vocabridge-emergency',
          requireInteraction: true,
          vibrate: [200, 100, 200],
        });
        return true;
      }
    }
    new Notification(title, { body, icon: '/icon.svg', tag: 'vocabridge-emergency' });
    return true;
  } catch {
    return false;
  }
}

export function requestBrowserLocation(timeoutMs = 5000) {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve(null);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracy: Math.round(pos.coords.accuracy || 0),
        }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60000 }
    );
  });
}

export async function dispatchEmergencyAlert({
  profileId,
  callerName,
  callerEmail,
  callerPhone,
  callerAddress,
  caretakerName,
  caretakerPhone,
  caretakerEmail,
  sendToAll = true,
  message,
  location,
}) {
  if (!profileId || !getAccessToken()) {
    return {
      logged: false,
      smsStatus: 'local_only',
      emailStatus: 'local_only',
      smsNote: 'Sign in to log alerts & email all verified caretakers.',
    };
  }
  try {
    const res = await apiRequest('/emergency/alert', {
      method: 'POST',
      body: JSON.stringify({
        profileId,
        callerName,
        callerEmail: callerEmail || '',
        callerPhone: callerPhone || '',
        callerAddress: callerAddress || '',
        caretakerName: caretakerName || '',
        caretakerPhone: caretakerPhone || '',
        caretakerEmail: caretakerEmail || '',
        sendToAll: Boolean(sendToAll),
        message,
        locationLat: location?.lat ?? null,
        locationLng: location?.lng ?? null,
      }),
    });
    return { logged: true, ...res };
  } catch (err) {
    return {
      logged: false,
      smsStatus: 'offline',
      emailStatus: 'offline',
      smsNote: err.message || 'Server unreachable; use Call/SMS/WA/Email.',
    };
  }
}

const verifyTokensByContact = new Map();

export async function sendCaretakerEmailVerification(profileId, contactId, email, contact = null) {
  const res = await apiRequest('/emergency/caretaker/send-verification', {
    method: 'POST',
    body: JSON.stringify({
      profileId,
      contactId,
      email,
      name: contact?.name || undefined,
      relationship: contact?.relationship || undefined,
      phone: contact?.phone || undefined,
      isPrimary: typeof contact?.isPrimary === 'boolean' ? contact.isPrimary : undefined,
    }),
  });
  if (res?.verifyToken) {
    verifyTokensByContact.set(contactId, res.verifyToken);
  }
  return res;
}

export async function verifyCaretakerEmailCode(profileId, contactId, code) {
  const verifyToken = verifyTokensByContact.get(contactId);
  const res = await apiRequest('/emergency/caretaker/verify-email', {
    method: 'POST',
    body: JSON.stringify({ profileId, contactId, code, ...(verifyToken ? { verifyToken } : {}) }),
  });
  verifyTokensByContact.delete(contactId);
  return res;
}

export async function fetchEmergencyAlerts(profileId) {
  if (!profileId || !getAccessToken()) return [];
  try {
    const res = await apiRequest(`/emergency/alerts?profileId=${encodeURIComponent(profileId)}`);
    return res?.alerts || [];
  } catch {
    return [];
  }
}

export async function acknowledgeEmergencyAlert(alertId) {
  return apiRequest(`/emergency/alerts/${encodeURIComponent(alertId)}/ack`, {
    method: 'PATCH',
  });
}

export async function getAlertConfig() {
  if (!getAccessToken()) return null;
  try {
    const res = await apiRequest('/emergency/config');
    return res?.config || null;
  } catch {
    return null;
  }
}

export async function saveAlertConfig(payload) {
  return apiRequest('/emergency/config', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function sendTestAlertEmail(payload) {
  return apiRequest('/emergency/test-email', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
