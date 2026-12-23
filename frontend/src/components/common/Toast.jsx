import React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export function Toast({ toast, onDismiss }) {
  if (!toast?.message) return null;
  const tone = toast.tone || 'info';
  const Icon =
    tone === 'success' ? CheckCircle2 : tone === 'error' ? AlertCircle : Info;

  return (
    <div
      className={`vb-toast vb-toast-${tone}`}
      role="status"
      aria-live="polite"
      style={toast.onClick ? { cursor: 'pointer' } : undefined}
      onClick={() => {
        if (toast.onClick) {
          toast.onClick();
          onDismiss?.();
        }
      }}
    >
      <Icon size={18} aria-hidden="true" />
      <span>{toast.message}</span>
      {toast.onClick && (
        <span style={{ fontSize: '0.78rem', fontWeight: 700, textDecoration: 'underline', marginLeft: 4 }}>
          Open
        </span>
      )}
      <button
        type="button"
        className="vb-toast-close"
        onClick={(e) => {
          e.stopPropagation();
          onDismiss?.();
        }}
        aria-label="Dismiss notification"
      >
        <X size={16} />
      </button>
    </div>
  );
}
