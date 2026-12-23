// VocaBridge Authentication & API Client Service
// Communicates with the local Express + SQLite backend (/api/*) with
// automatic refresh-token rotation via HttpOnly cookies.

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

const TOKEN_STORAGE_KEY = 'vb_access_token';

let inMemoryAccessToken = (() => {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(TOKEN_STORAGE_KEY) || '' : '';
  } catch {
    return '';
  }
})();

export function setAccessToken(token) {
  inMemoryAccessToken = token || '';
  try {
    if (typeof sessionStorage !== 'undefined') {
      if (inMemoryAccessToken) {
        sessionStorage.setItem(TOKEN_STORAGE_KEY, inMemoryAccessToken);
      } else {
        sessionStorage.removeItem(TOKEN_STORAGE_KEY);
      }
    }
  } catch {
    // ignore storage errors
  }
}

export function getAccessToken() {
  return inMemoryAccessToken;
}

async function rawRequest(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (inMemoryAccessToken) {
    headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      credentials: 'include',
    });
  } catch {
    throw new Error(
      'Cannot connect to the VocaBridge server. Make sure "npm run dev:all" is running and refresh the page.'
    );
  }

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  return { res, data };
}

export async function apiRequest(path, options = {}, retry = true) {
  const { res, data } = await rawRequest(path, options);

  if (res.status === 401 && retry && !path.startsWith('/auth/login') && !path.startsWith('/auth/refresh')) {
    const refreshed = await refreshSession();
    if (refreshed?.accessToken) {
      return apiRequest(path, options, false);
    }
  }

  if (!res.ok) {
    let message = data?.error;
    if (!message) {
      if (res.status >= 500) {
        message =
          'Cannot reach the VocaBridge SQLite backend server. Start it with "npm run dev:all" (or "npm run server") and try again.';
      } else {
        message = `Request failed (${res.status})`;
      }
    }
    const error = new Error(message);
    error.status = res.status;
    throw error;
  }
  return data;
}

export async function checkApiHealth() {
  try {
    const { res, data } = await rawRequest('/health');
    return res.ok ? data : null;
  } catch {
    return null;
  }
}

export async function registerUser({ fullName, email, password, preferredLanguage = 'en', role = 'caregiver' }) {
  const data = await apiRequest('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ fullName, email, password, preferredLanguage, role }),
  });
  setAccessToken(data.accessToken);
  return data;
}

export async function loginUser({ email, password }) {
  const data = await apiRequest('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password, deviceLabel: navigator.userAgent?.slice(0, 60) || 'Web Browser' }),
  });
  setAccessToken(data.accessToken);
  return data;
}

export async function refreshSession() {
  try {
    const { res, data } = await rawRequest('/auth/refresh', { method: 'POST' });
    if (res.ok && data?.accessToken) {
      setAccessToken(data.accessToken);
      return data;
    }
    if (inMemoryAccessToken) {
      const me = await rawRequest('/auth/me');
      if (me.res.ok && me.data?.user) {
        return { ...me.data, accessToken: inMemoryAccessToken };
      }
    }
    setAccessToken('');
    return null;
  } catch {
    return null;
  }
}

export async function logoutUser() {
  try {
    await rawRequest('/auth/logout', { method: 'POST' });
  } catch {
    // offline logout still clears local token
  }
  setAccessToken('');
}

export async function forgotPassword(email) {
  return apiRequest('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export async function resetPassword(token, newPassword) {
  return apiRequest('/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ token, newPassword }),
  });
}

export async function updateServerCaregiverPin(pin) {
  return apiRequest('/auth/caregiver-pin', {
    method: 'PUT',
    body: JSON.stringify({ pin }),
  });
}

export async function verifyServerCaregiverPin(pin) {
  return apiRequest('/auth/verify-pin', {
    method: 'POST',
    body: JSON.stringify({ pin }),
  });
}

export async function deleteAccount() {
  const res = await apiRequest('/auth/account', { method: 'DELETE' });
  setAccessToken('');
  return res;
}

export async function createProfile(payload) {
  return apiRequest('/profiles', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateProfile(profileId, payload) {
  return apiRequest(`/profiles/${profileId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function deleteProfile(profileId) {
  return apiRequest(`/profiles/${profileId}`, {
    method: 'DELETE',
  });
}
