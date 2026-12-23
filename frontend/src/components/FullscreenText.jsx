import React, { useEffect } from 'react';
import { X, Volume2 } from 'lucide-react';
import { SymbolIcon } from './SymbolIcon';
import { getText } from '../data/translations';

export function FullscreenText({
  open,
  message,
  icon,
  imageUrl,
  isEmergency,
  language,
  onSpeak,
  onClose,
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className={`fullscreen-modal ${isEmergency ? 'is-emergency' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Full screen message display"
    >
      <div className="fullscreen-actions">
        <button type="button" className="fs-btn fs-speak" onClick={onSpeak}>
          <Volume2 size={24} />
          <span>{getText(language, 'speak')}</span>
        </button>
        <button type="button" className="fs-btn fs-close" onClick={onClose}>
          <X size={26} />
          <span>{getText(language, 'close')}</span>
        </button>
      </div>

      <div className="fullscreen-content">
        {(imageUrl || icon) && (
          <div className="fullscreen-symbol">
            <SymbolIcon icon={icon || 'message'} imageUrl={imageUrl} size={110} />
          </div>
        )}
        <p className="fullscreen-text">{message}</p>
      </div>
    </div>
  );
}
