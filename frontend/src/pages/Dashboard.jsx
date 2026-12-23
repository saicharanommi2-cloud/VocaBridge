import React, { useState } from 'react';
import { AlertTriangle, Flame, LayoutGrid, Sparkles, Keyboard, Activity, CalendarClock, Star } from 'lucide-react';
import { CommunicationCard } from '../components/CommunicationCard';
import { CategoryCard } from '../components/CategoryCard';
import { getText } from '../data/translations';

export function Dashboard({
  categories,
  vocabulary,
  settings,
  activeItemId,
  onSelectPhrase,
  onOpenCategory,
  onNavigate,
  onOpenPainMap,
}) {
  const [quickTab, setQuickTab] = useState('frequent'); // 'frequent' | 'pinned'
  const { language, buttonSize, userName, dualLanguage, dwellMs } = settings;

  const emergencyItems = vocabulary.filter((item) => item.isEmergency);
  const emergencyCat = categories.find((c) => c.id === 'emergency');

  const pinnedItems = vocabulary.filter((item) => item.isPinned);
  const frequentItems = [...vocabulary]
    .filter((item) => (item.usageCount || 0) > 0)
    .sort((a, b) => (b.usageCount || 0) - (a.usageCount || 0))
    .slice(0, 6);

  const displayedQuick = quickTab === 'pinned' ? pinnedItems : frequentItems;

  const countForCategory = (catId) =>
    vocabulary.filter((item) => item.category === catId).length;

  return (
    <div className="page-stack">
      {/* Subtle personal welcome strip */}
      <div className="hero-compact">
        <div>
          <h1 className="page-title">
            {userName
              ? `Hello, ${userName}`
              : `${getText(language, 'brand')} — ${getText(language, 'tagline')}`}
          </h1>
          <p className="page-subtitle">
            {getText(language, 'categoriesSub')}
          </p>
        </div>

        <div className="hero-shortcuts">
          <button
            type="button"
            className="quick-mode-btn pain-chip scannable"
            onClick={onOpenPainMap}
            data-scan-label="Pain Map"
          >
            <Activity size={18} />
            <span>Pain Map</span>
          </button>
          <button
            type="button"
            className="quick-mode-btn scannable"
            onClick={() => onNavigate('routines')}
            data-scan-label="Daily Routine"
          >
            <CalendarClock size={18} />
            <span>Routine</span>
          </button>
          <button
            type="button"
            className="quick-mode-btn scannable"
            onClick={() => onNavigate('builder')}
            data-scan-label={getText(language, 'navBuilder')}
          >
            <Sparkles size={18} />
            <span>{getText(language, 'navBuilder')}</span>
          </button>
          <button
            type="button"
            className="quick-mode-btn scannable"
            onClick={() => onNavigate('type')}
            data-scan-label={getText(language, 'navType')}
          >
            <Keyboard size={18} />
            <span>{getText(language, 'navType')}</span>
          </button>
        </div>
      </div>

      {/* Emergency Quick Access — always directly on Home screen */}
      <section className="section-block emergency-section" aria-labelledby="emergency-heading">
        <div className="section-header">
          <div className="section-title-row">
            <span className="section-badge badge-emergency">
              <AlertTriangle size={18} />
            </span>
            <div>
              <h2 id="emergency-heading" className="section-title">
                {getText(language, 'emergencyTitle')}
              </h2>
              <p className="section-sub">{getText(language, 'emergencySub')}</p>
            </div>
          </div>
        </div>

        <div className={`aac-grid emergency-grid grid-${buttonSize}`}>
          {emergencyItems.map((item) => (
            <CommunicationCard
              key={item.id}
              item={item}
              category={emergencyCat}
              language={language}
              buttonSize={buttonSize === 'xlarge' ? 'large' : 'normal'}
              isEmergency
              isActive={activeItemId === item.id}
              dualLanguage={dualLanguage}
              dwellMs={dwellMs}
              onSelect={onSelectPhrase}
            />
          ))}
        </div>
      </section>

      {/* Pinned Favorites / Frequently Used */}
      <section className="section-block" aria-labelledby="frequent-heading">
        <div className="section-header">
          <div className="section-title-row">
            <span className="section-badge badge-teal">
              {quickTab === 'pinned' ? <Star size={18} /> : <Flame size={18} />}
            </span>
            <div>
              <h2 id="frequent-heading" className="section-title">
                {quickTab === 'pinned' ? 'Pinned Favorites' : getText(language, 'frequentTitle')}
              </h2>
              <p className="section-sub">
                {quickTab === 'pinned'
                  ? 'Starred phrases pinned by you or your caregiver'
                  : getText(language, 'frequentSub')}
              </p>
            </div>
          </div>

          <div className="mini-seg">
            <button
              type="button"
              className={`seg-btn ${quickTab === 'frequent' ? 'active' : ''}`}
              onClick={() => setQuickTab('frequent')}
            >
              Most Used
            </button>
            <button
              type="button"
              className={`seg-btn ${quickTab === 'pinned' ? 'active' : ''}`}
              onClick={() => setQuickTab('pinned')}
            >
              Pinned ({pinnedItems.length})
            </button>
          </div>
        </div>

        {displayedQuick.length > 0 ? (
          <div className={`aac-grid grid-${buttonSize}`}>
            {displayedQuick.map((item) => (
              <CommunicationCard
                key={item.id}
                item={item}
                category={categories.find((c) => c.id === item.category)}
                language={language}
                buttonSize={buttonSize}
                isEmergency={item.category === 'emergency'}
                isActive={activeItemId === item.id}
                dualLanguage={dualLanguage}
                dwellMs={dwellMs}
                onSelect={onSelectPhrase}
              />
            ))}
          </div>
        ) : (
          <div className="empty-inline-card">
            <p>
              {quickTab === 'pinned'
                ? 'No pinned favorites yet. Pin phrases in Caregiver → Vocabulary.'
                : getText(language, 'frequentEmpty')}
            </p>
          </div>
        )}
      </section>

      {/* Communication Categories */}
      <section className="section-block" aria-labelledby="categories-heading">
        <div className="section-header">
          <div className="section-title-row">
            <span className="section-badge badge-indigo">
              <LayoutGrid size={18} />
            </span>
            <div>
              <h2 id="categories-heading" className="section-title">
                {getText(language, 'categoriesTitle')}
              </h2>
              <p className="section-sub">{getText(language, 'categoriesSub')}</p>
            </div>
          </div>
        </div>

        <div className={`category-grid grid-${buttonSize}`}>
          {categories.map((cat) => (
            <CategoryCard
              key={cat.id}
              category={cat}
              count={countForCategory(cat.id)}
              language={language}
              buttonSize={buttonSize}
              onOpen={onOpenCategory}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
