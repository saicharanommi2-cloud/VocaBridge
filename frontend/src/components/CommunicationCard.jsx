import React, { useRef, useState } from 'react';
import { Volume2, Plus, Star, Mic } from 'lucide-react';
import { SymbolIcon } from './SymbolIcon';
import { getLocalizedField } from '../data/translations';

export function CommunicationCard({
  item,
  category,
  language,
  buttonSize = 'large',
  isEmergency = false,
  isActive = false,
  showAddButton = false,
  dualLanguage = false,
  dwellMs = 0,
  onSelect,
  onAppend,
}) {
  const [dwelling, setDwelling] = useState(false);
  const dwellTimer = useRef(null);

  const label = getLocalizedField(item, 'label', language);
  const secondaryLabel = dualLanguage && language !== 'en' ? item.label?.en : '';
  const phrase = getLocalizedField(item, 'phrase', language);
  const iconSize = buttonSize === 'xlarge' ? 68 : buttonSize === 'normal' ? 44 : 56;

  const startDwell = () => {
    if (!dwellMs || dwellMs < 400) return;
    setDwelling(true);
    dwellTimer.current = setTimeout(() => {
      setDwelling(false);
      onSelect(item);
    }, dwellMs);
  };

  const cancelDwell = () => {
    if (dwellTimer.current) {
      clearTimeout(dwellTimer.current);
      dwellTimer.current = null;
    }
    setDwelling(false);
  };

  const cardStyle = isEmergency
    ? {
        '--card-accent': '#DC2626',
        '--card-bg': '#FEF2F2',
        '--card-border': '#EF4444',
      }
    : {
        '--card-accent': category?.color || '#0F766E',
        '--card-bg': category?.bg || '#F0FDFA',
        '--card-border': category?.border || '#14B8A6',
      };

  return (
    <div
      className={`comm-card-wrap size-${buttonSize} ${isEmergency ? 'is-emergency' : ''} ${isActive ? 'is-active' : ''} ${showAddButton && onAppend ? 'has-add' : ''} ${dwelling ? 'is-dwelling' : ''}`}
      style={{ ...cardStyle, '--dwell-ms': `${dwellMs}ms` }}
    >
      <button
        type="button"
        className="comm-card scannable"
        onClick={() => {
          cancelDwell();
          onSelect(item);
        }}
        onPointerEnter={startDwell}
        onPointerLeave={cancelDwell}
        aria-label={`${label}. ${phrase}`}
        data-scan-label={label}
      >
        <div className="comm-card-visual">
          <SymbolIcon
            icon={item.icon}
            imageUrl={item.imageUrl}
            alt={label}
            size={iconSize}
            color={cardStyle['--card-accent']}
          />
        </div>
        <span className="comm-card-label">{label}</span>
        {secondaryLabel && secondaryLabel !== label && (
          <span className="comm-card-dual">{secondaryLabel}</span>
        )}
        {buttonSize !== 'normal' && phrase && phrase !== label && (
          <span className="comm-card-sub">{phrase}</span>
        )}
        <span className="comm-card-speak-hint" aria-hidden="true">
          {item.audioData ? <Mic size={14} /> : <Volume2 size={14} />}
        </span>
        {item.isPinned && (
          <span className="comm-card-pin" title="Pinned favorite" aria-label="Pinned">
            <Star size={12} fill="currentColor" />
          </span>
        )}
        {item.usageCount > 0 && !item.isPinned && (
          <span className="comm-card-count" title="Times used">
            {item.usageCount}
          </span>
        )}
      </button>

      {showAddButton && onAppend && (
        <button
          type="button"
          className="comm-card-add"
          onClick={(e) => {
            e.stopPropagation();
            onAppend(item);
          }}
          title="Add to message bar"
          aria-label={`Add ${label} to sentence`}
        >
          <Plus size={18} />
        </button>
      )}
    </div>
  );
}
