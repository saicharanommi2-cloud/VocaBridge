import React from 'react';
import { Cloud, CloudOff, RefreshCw, AlertTriangle, Check } from 'lucide-react';

export function SyncBadge({ status, user, onClick, compact = false }) {
  let Icon = CloudOff;
  let label = 'Local Only';
  let cls = 'is-local';

  if (status === 'syncing') {
    Icon = RefreshCw;
    label = 'Syncing…';
    cls = 'is-syncing';
  } else if (status === 'synced' && user) {
    Icon = Check;
    label = 'Synced';
    cls = 'is-synced';
  } else if (status === 'error') {
    Icon = AlertTriangle;
    label = 'Sync Retry';
    cls = 'is-error';
  } else if (user) {
    Icon = Cloud;
    label = 'Saved Offline';
    cls = 'is-offline';
  }

  return (
    <button
      type="button"
      className={`vb-sync-badge ${cls} ${compact ? 'is-compact' : ''}`}
      onClick={onClick}
      title={user ? `${user.email} — ${label}` : 'Sign in to sync across devices'}
    >
      <Icon size={14} className={status === 'syncing' ? 'vb-spin' : ''} aria-hidden="true" />
      {!compact && <span>{label}</span>}
    </button>
  );
}
