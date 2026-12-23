// VocaBridge Offline-First Delta Sync Service
// Pushes local IndexedDB changes to the SQLite backend & pulls newer remote edits.

import { apiRequest, getAccessToken } from './auth';
import { getMeta, setMeta, getSyncSnapshot, applySyncPull } from './database';

export async function syncWithServer(profileId, options = {}) {
  if (!profileId || !getAccessToken()) {
    return { status: 'local', skipped: true };
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { status: 'offline', skipped: true };
  }

  const lastSyncedAt = options.fullSync ? null : await getMeta(`lastSync_${profileId}`, null);
  const snap = await getSyncSnapshot();

  const sinceMs = lastSyncedAt ? new Date(lastSyncedAt).getTime() : 0;
  const changedSince = (list) =>
    (list || []).filter((item) => {
      if (!sinceMs) return true;
      const t = item.updatedAt ? new Date(item.updatedAt).getTime() : Date.now();
      return t > sinceMs;
    });

  const payload = {
    profileId,
    lastSyncedAt,
    changes: {
      categories: changedSince(snap.categories),
      vocabulary: changedSince(snap.vocabulary),
      settings: snap.settings?.saveHistory === false
        ? snap.settings
        : snap.settings,
      routines: changedSince(snap.routines),
      contacts: changedSince(snap.contacts),
      history: snap.settings?.saveHistory === false ? [] : (snap.history || []).slice(0, 50),
      evaluations: (snap.evaluations || []).slice(0, 100),
    },
  };

  const result = await apiRequest('/sync', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

  if (result?.pulled) {
    await applySyncPull(result.pulled);
  }
  if (result?.serverTime) {
    await setMeta(`lastSync_${profileId}`, result.serverTime);
  }

  return {
    status: 'synced',
    serverTime: result?.serverTime || new Date().toISOString(),
    pulledCount:
      (result?.pulled?.vocabulary?.length || 0) +
      (result?.pulled?.categories?.length || 0) +
      (result?.pulled?.routines?.length || 0) +
      (result?.pulled?.contacts?.length || 0),
  };
}
