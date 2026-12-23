import React, { useState } from 'react';
import {
  Home,
  LayoutGrid,
  Sparkles,
  Keyboard,
  SlidersHorizontal,
  ShieldCheck,
  ScanLine,
  Menu,
  CalendarClock,
  Activity,
  AlertTriangle,
  UserCircle2,
  X,
  Wifi,
  WifiOff,
  Bell,
} from 'lucide-react';
import { LANGUAGES, getText } from '../data/translations';
import { SyncBadge } from './common/SyncBadge';

export function Navbar({
  activeTab,
  onNavigate,
  language,
  onLanguageChange,
  online,
  scanMode,
  onToggleScanMode,
  user,
  syncStatus,
  onOpenSOS,
  onOpenPainMap,
  unreadNotifications = 0,
  onOpenNotifications,
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  const primaryItems = [
    { id: 'home', label: getText(language, 'navHome'), Icon: Home },
    { id: 'board', label: getText(language, 'navBoard'), Icon: LayoutGrid },
    { id: 'builder', label: getText(language, 'navBuilder'), Icon: Sparkles },
    { id: 'type', label: getText(language, 'navType'), Icon: Keyboard },
  ];

  const desktopExtra = [
    { id: 'routines', label: 'Routine', Icon: CalendarClock },
    { id: 'caregiver', label: getText(language, 'navCaregiver'), Icon: ShieldCheck },
    { id: 'settings', label: getText(language, 'navSettings'), Icon: SlidersHorizontal },
  ];

  const go = (tab) => {
    setMenuOpen(false);
    onNavigate(tab);
  };

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <button
            type="button"
            className="brand-btn"
            onClick={() => go('home')}
            aria-label="VocaBridge Home"
          >
            <img src="/icon.svg" alt="" className="brand-logo" />
            <div className="brand-copy">
              <span className="brand-name">{getText(language, 'brand')}</span>
              <span className="brand-tagline">{getText(language, 'tagline')}</span>
            </div>
          </button>

          <nav className="desktop-nav" aria-label="Main navigation">
            {[...primaryItems, ...desktopExtra].map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                className={`nav-pill ${activeTab === id ? 'active' : ''}`}
                onClick={() => go(id)}
                aria-current={activeTab === id ? 'page' : undefined}
              >
                <Icon size={17} aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </nav>

          <div className="topbar-actions">
            <button
              type="button"
              className="sos-top-btn"
              onClick={onOpenSOS}
              aria-label="Open Emergency SOS Card"
              title="Emergency SOS & Medical Card"
            >
              <AlertTriangle size={15} />
              <span>SOS</span>
            </button>

            {user && (
              <button
                type="button"
                className="account-nav-btn"
                onClick={onOpenNotifications}
                aria-label="Open Notification Portal"
                title="Notification Portal (QR scans & messages)"
                style={{ position: 'relative' }}
              >
                <Bell size={17} />
                {unreadNotifications > 0 && (
                  <span
                    style={{
                      position: 'absolute',
                      top: -4,
                      right: -4,
                      minWidth: 18,
                      height: 18,
                      borderRadius: 999,
                      background: '#dc2626',
                      color: '#fff',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '0 4px',
                    }}
                  >
                    {unreadNotifications > 9 ? '9+' : unreadNotifications}
                  </span>
                )}
              </button>
            )}

            <SyncBadge
              status={syncStatus}
              user={user}
              onClick={() => go('auth')}
              compact={!online}
            />

            <button
              type="button"
              className={`account-nav-btn ${activeTab === 'auth' ? 'active' : ''}`}
              onClick={() => go('auth')}
              title={user ? `Account: ${user.fullName || user.email}` : 'Sign In / Create Account'}
              aria-label={user ? 'Account and sync' : 'Sign in'}
            >
              {user ? (
                <span className="account-mini-avatar">
                  {(user.fullName || user.email || 'U').slice(0, 1).toUpperCase()}
                </span>
              ) : (
                <>
                  <UserCircle2 size={17} />
                  <span className="account-btn-label">Sign In</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Nav — strictly 5 uncluttered tabs */}
      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        {primaryItems.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            className={`mobile-nav-item ${activeTab === id ? 'active' : ''}`}
            onClick={() => go(id)}
            aria-current={activeTab === id ? 'page' : undefined}
          >
            <Icon size={20} aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
        <button
          type="button"
          className={`mobile-nav-item ${menuOpen || ['routines', 'settings', 'caregiver', 'auth'].includes(activeTab) ? 'active' : ''}`}
          onClick={() => setMenuOpen(true)}
          aria-expanded={menuOpen}
        >
          <Menu size={20} aria-hidden="true" />
          <span>Menu</span>
        </button>
      </nav>

      {/* Mobile Menu Bottom Sheet */}
      {menuOpen && (
        <div className="vb-sheet-backdrop" onClick={() => setMenuOpen(false)}>
          <div className="vb-sheet" role="dialog" aria-modal="true" aria-label="More options" onClick={(e) => e.stopPropagation()}>
            <div className="vb-sheet-head">
              <strong>More Tools</strong>
              <span className={`status-chip ${online ? 'is-online' : 'is-offline'}`}>
                {online ? <Wifi size={13} /> : <WifiOff size={13} />}
                <span>{online ? 'Online' : 'Offline'}</span>
              </span>
              <button type="button" className="vb-icon-btn" onClick={() => setMenuOpen(false)} aria-label="Close menu">
                <X size={20} />
              </button>
            </div>

            <div className="vb-sheet-grid">
              <button type="button" className="sheet-tile" onClick={() => go('auth')}>
                <UserCircle2 size={22} />
                <span>{user ? 'Account & Sync' : 'Sign In / Up'}</span>
              </button>
              <button type="button" className="sheet-tile" onClick={() => go('routines')}>
                <CalendarClock size={22} />
                <span>Daily Routine</span>
              </button>
              <button type="button" className="sheet-tile" onClick={() => { setMenuOpen(false); onOpenPainMap(); }}>
                <Activity size={22} />
                <span>Pain Map</span>
              </button>
              <button type="button" className="sheet-tile" onClick={() => go('caregiver')}>
                <ShieldCheck size={22} />
                <span>{getText(language, 'navCaregiver')}</span>
              </button>
              <button type="button" className="sheet-tile" onClick={() => go('settings')}>
                <SlidersHorizontal size={22} />
                <span>{getText(language, 'navSettings')}</span>
              </button>
              <button
                type="button"
                className={`sheet-tile ${scanMode ? 'active' : ''}`}
                onClick={() => { onToggleScanMode(); setMenuOpen(false); }}
              >
                <ScanLine size={22} />
                <span>{scanMode ? 'Stop Scanning' : 'Auto-Scan'}</span>
              </button>
            </div>

            <div className="vb-sheet-lang">
              <span>Language</span>
              <div className="lang-switcher">
                {LANGUAGES.map((lang) => (
                  <button
                    key={lang.code}
                    type="button"
                    className={`lang-btn ${language === lang.code ? 'active' : ''}`}
                    onClick={() => onLanguageChange(lang.code)}
                  >
                    {lang.native}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
