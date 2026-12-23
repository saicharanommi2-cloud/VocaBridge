import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export function Modal({ open, title, onClose, children, size = 'md', ariaLabel }) {
  const closeRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="vb-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel || title || 'Dialog'}
      onClick={onClose}
    >
      <div
        className={`vb-modal-card vb-modal-${size}`}
        onClick={(e) => e.stopPropagation()}
      >
        {(title || onClose) && (
          <div className="vb-modal-header">
            {title && <h2 className="vb-modal-title">{title}</h2>}
            {onClose && (
              <button
                ref={closeRef}
                type="button"
                className="vb-icon-btn"
                onClick={onClose}
                aria-label="Close dialog"
              >
                <X size={20} />
              </button>
            )}
          </div>
        )}
        <div className="vb-modal-body">{children}</div>
      </div>
    </div>
  );
}
