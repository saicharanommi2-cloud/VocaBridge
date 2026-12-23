import React, { useState, useMemo } from 'react';
import { Search, ArrowLeft, Layers, Volume2 } from 'lucide-react';
import { CommunicationCard } from '../components/CommunicationCard';
import { getLocalizedField, getText } from '../data/translations';

export function Communication({
  categories,
  vocabulary,
  selectedCategory,
  onCategoryChange,
  settings,
  activeItemId,
  onSelectPhrase,
  onAppendPhrase,
  onBack,
}) {
  const [search, setSearch] = useState('');
  const [chainMode, setChainMode] = useState(false);
  const { language, buttonSize } = settings;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vocabulary.filter((item) => {
      if (selectedCategory !== 'all' && item.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      const hay = [
        item.label?.en,
        item.label?.te,
        item.label?.hi,
        item.phrase?.en,
        item.phrase?.te,
        item.phrase?.hi,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [vocabulary, selectedCategory, search]);

  const currentCat = categories.find((c) => c.id === selectedCategory);

  return (
    <div className="page-stack">
      <div className="board-toolbar">
        <div className="board-toolbar-left">
          <button
            type="button"
            className="btn-outline scannable"
            onClick={onBack}
            data-scan-label={getText(language, 'back')}
          >
            <ArrowLeft size={18} />
            <span>{getText(language, 'back')}</span>
          </button>

          <h1 className="page-title">
            {currentCat
              ? getLocalizedField(currentCat, 'name', language)
              : getText(language, 'navBoard')}
          </h1>
        </div>

        <div className="board-toolbar-right">
          <div className="search-box">
            <Search size={18} className="search-icon" aria-hidden="true" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={getText(language, 'searchPlaceholder')}
              aria-label={getText(language, 'searchPlaceholder')}
            />
          </div>

          <button
            type="button"
            className={`mode-chip ${chainMode ? 'active' : ''}`}
            onClick={() => setChainMode((v) => !v)}
            aria-pressed={chainMode}
            title="Switch between speaking immediately or chaining multiple phrases"
          >
            {chainMode ? <Layers size={16} /> : <Volume2 size={16} />}
            <span>
              {chainMode ? getText(language, 'buildMode') : getText(language, 'speakNowMode')}
            </span>
          </button>
        </div>
      </div>

      {/* Category filter pills */}
      <div className="filter-pills" role="tablist" aria-label="Filter by category">
        <button
          type="button"
          role="tab"
          aria-selected={selectedCategory === 'all'}
          className={`filter-pill scannable ${selectedCategory === 'all' ? 'active' : ''}`}
          onClick={() => onCategoryChange('all')}
          data-scan-label={getText(language, 'all')}
        >
          {getText(language, 'all')} ({vocabulary.length})
        </button>
        {categories.map((cat) => {
          const name = getLocalizedField(cat, 'name', language);
          const count = vocabulary.filter((v) => v.category === cat.id).length;
          return (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={selectedCategory === cat.id}
              className={`filter-pill scannable ${selectedCategory === cat.id ? 'active' : ''}`}
              onClick={() => onCategoryChange(cat.id)}
              style={{ '--pill-color': cat.color }}
              data-scan-label={name}
            >
              {name} ({count})
            </button>
          );
        })}
      </div>

      {filtered.length ? (
        <div className={`aac-grid grid-${buttonSize}`}>
          {filtered.map((item) => (
            <CommunicationCard
              key={item.id}
              item={item}
              category={categories.find((c) => c.id === item.category)}
              language={language}
              buttonSize={buttonSize}
              isEmergency={item.category === 'emergency'}
              isActive={activeItemId === item.id}
              showAddButton={!chainMode}
              dualLanguage={settings.dualLanguage}
              dwellMs={settings.dwellMs}
              onSelect={chainMode ? onAppendPhrase : onSelectPhrase}
              onAppend={onAppendPhrase}
            />
          ))}
        </div>
      ) : (
        <div className="empty-state-card">
          <p>No matching phrases found.</p>
          <button type="button" className="btn-outline" onClick={() => setSearch('')}>
            Clear Search
          </button>
        </div>
      )}
    </div>
  );
}
