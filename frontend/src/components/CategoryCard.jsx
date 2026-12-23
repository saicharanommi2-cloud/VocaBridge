import React from 'react';
import { ChevronRight } from 'lucide-react';
import { SymbolIcon } from './SymbolIcon';
import { getLocalizedField, getText } from '../data/translations';

export function CategoryCard({ category, count, language, buttonSize = 'large', onOpen }) {
  const title = getLocalizedField(category, 'name', language);
  const iconSize = buttonSize === 'xlarge' ? 60 : buttonSize === 'normal' ? 40 : 50;

  return (
    <button
      type="button"
      className={`cat-card scannable size-${buttonSize}`}
      onClick={() => onOpen(category.id)}
      style={{
        '--cat-color': category.color || '#0F766E',
        '--cat-bg': category.bg || '#F0FDFA',
        '--cat-border': category.border || '#14B8A6',
      }}
      data-scan-label={title}
    >
      <div className="cat-icon-box">
        <SymbolIcon icon={category.icon} size={iconSize} color={category.color || '#0F766E'} />
      </div>
      <div className="cat-info">
        <span className="cat-title">{title}</span>
        <span className="cat-count">
          {count} {getText(language, 'phrasesCount')}
        </span>
      </div>
      <ChevronRight className="cat-arrow" size={22} aria-hidden="true" />
    </button>
  );
}
