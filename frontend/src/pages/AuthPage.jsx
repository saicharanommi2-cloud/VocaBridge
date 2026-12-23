import React, { useState } from 'react';
import {
  ShieldCheck,
  Cloud,
  Users,
  Eye,
  EyeOff,
  Mail,
  Lock,
  User,
  RefreshCw,
  LogOut,
  Plus,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Trash2,
  KeyRound,
  HeartPulse,
  WifiOff,
  Database,
} from 'lucide-react';
import { QrProfilePanel } from '../components/qr/QrProfilePanel';
import { LANGUAGES } from '../data/translations';
import {
  loginUser,
  registerUser,
  forgotPassword,
  resetPassword,
  createProfile,
  deleteAccount,
} from '../services/auth';

function getPasswordStrength(pw) {
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  if (score <= 1) return { label: 'Weak', pct: 25, cls: 'weak' };
  if (score === 2) return { label: 'Fair', pct: 50, cls: 'fair' };
  if (score === 3) return { label: 'Good', pct: 75, cls: 'good' };
  return { label: 'Strong', pct: 100, cls: 'strong' };
}

export function AuthPage({
  user,
  profiles,
  activeProfileId,
  apiHealth,
  syncStatus,
  lastSyncedAt,
  language,
  onAuthSuccess,
  onLogout,
  onSwitchProfile,
  onProfilesChange,
  onSyncNow,
  onContinueGuest,
  onNotify,
  onOpenPortalPreview,
}) {
  const [mode, setMode] = useState('login'); // 'login' | 'register' | 'forgot'
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState('caregiver');
  const [prefLang, setPrefLang] = useState(language || 'en');
  const [showPw, setShowPw] = useState(false);
  const [mergeLocal, setMergeLocal] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Forgot / Reset flow
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetStep, setResetStep] = useState('request'); // 'request' | 'confirm'

  // Signed-in new profile form
  const [showNewProfile, setShowNewProfile] = useState(false);
  const [newProfName, setNewProfName] = useState('');
  const [newProfLang, setNewProfLang] = useState('en');
  const [newProfBlood, setNewProfBlood] = useState('');
  const [newProfAllergies, setNewProfAllergies] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const pwStrength = getPasswordStrength(password);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const data = await loginUser({ email, password });
      await onAuthSuccess(data, { mergeLocal });
      setPassword('');
    } catch (err) {
      setError(err.message || 'Could not sign in.');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const data = await registerUser({
        fullName,
        email,
        password,
        preferredLanguage: prefLang,
        role,
      });
      await onAuthSuccess(data, { mergeLocal: true });
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err.message || 'Could not create account.');
    } finally {
      setBusy(false);
    }
  };

  const handleRequestReset = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await forgotPassword(email);
      setNotice(res.message);
      if (res.devResetToken) {
        setResetToken(res.devResetToken);
        setResetStep('confirm');
      }
    } catch (err) {
      setError(err.message || 'Could not generate reset token.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmReset = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await resetPassword(resetToken, newPassword);
      setNotice(res.message);
      setResetStep('request');
      setMode('login');
      setPassword('');
    } catch (err) {
      setError(err.message || 'Could not reset password.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateProfile = async (e) => {
    e.preventDefault();
    if (!newProfName.trim()) return;
    setBusy(true);
    try {
      const { profile } = await createProfile({
        displayName: newProfName.trim(),
        preferredLanguage: newProfLang,
        bloodGroup: newProfBlood.trim(),
        allergies: newProfAllergies.trim(),
      });
      onProfilesChange([...profiles, profile]);
      setNewProfName('');
      setNewProfBlood('');
      setNewProfAllergies('');
      setShowNewProfile(false);
      onNotify?.(`Profile "${profile.displayName}" created.`, 'success');
    } catch (err) {
      onNotify?.(err.message || 'Could not create profile.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAccount = async () => {
    setBusy(true);
    try {
      await deleteAccount();
      setConfirmDelete(false);
      await onLogout();
      onNotify?.('Your cloud account has been deleted. Local guest board remains intact.', 'info');
    } catch (err) {
      onNotify?.(err.message || 'Could not delete account.', 'error');
    } finally {
      setBusy(false);
    }
  };

  // ==================== SIGNED-IN ACCOUNT CENTER ====================
  if (user) {
    return (
      <div className="page-stack">
        <div className="hero-compact">
          <div>
            <h1 className="page-title">Account & Sync</h1>
            <p className="page-subtitle">
              Manage your VocaBridge account, learner profiles, and SQLite cloud backup.
            </p>
          </div>
          <button
            type="button"
            className="sb-btn sb-btn-primary"
            onClick={onSyncNow}
            disabled={syncStatus === 'syncing'}
          >
            <RefreshCw size={18} className={syncStatus === 'syncing' ? 'vb-spin' : ''} />
            <span>{syncStatus === 'syncing' ? 'Syncing…' : 'Sync Now'}</span>
          </button>
        </div>

        <div className="auth-account-grid">
          <section className="panel-card">
            <div className="account-identity">
              <div className="account-avatar">
                {(user.fullName || user.email || 'U').slice(0, 1).toUpperCase()}
              </div>
              <div>
                <h2 className="section-title">{user.fullName || 'VocaBridge User'}</h2>
                <p className="muted-note" style={{ margin: 0 }}>{user.email}</p>
                <div className="account-pills">
                  <span className="pill-tag pill-teal">{user.role}</span>
                  <span className={`pill-tag ${syncStatus === 'synced' ? 'pill-green' : 'pill-amber'}`}>
                    {syncStatus === 'synced'
                      ? `Synced${lastSyncedAt ? ` • ${new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}`
                      : syncStatus === 'error'
                      ? 'Sync Error'
                      : 'Ready to Sync'}
                  </span>
                </div>
              </div>
            </div>

            <div className="account-db-info">
              <Database size={18} />
              <span>
                Connected to <strong>SQLite Database</strong> (`vocabridge.db`) with offline-first IndexedDB caching.
              </span>
            </div>

            <div className="account-actions-row">
              <button type="button" className="btn-outline" onClick={onLogout}>
                <LogOut size={16} />
                <span>Sign Out</span>
              </button>
              <button
                type="button"
                className="btn-outline-danger"
                onClick={() => setConfirmDelete((v) => !v)}
              >
                <Trash2 size={16} />
                <span>Delete Account</span>
              </button>
            </div>

            {confirmDelete && (
              <div className="danger-confirm-box">
                <p>
                  <strong>Permanently delete your account & synced data?</strong> Your offline copy on this device stays available as Guest mode.
                </p>
                <div className="account-actions-row">
                  <button
                    type="button"
                    className="sb-btn sb-btn-danger"
                    disabled={busy}
                    onClick={handleDeleteAccount}
                  >
                    Yes, Delete Cloud Account
                  </button>
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={() => setConfirmDelete(false)}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </section>

          <section className="panel-card">
            <div className="panel-header">
              <div className="section-title-row">
                <Users size={20} />
                <h2 className="section-title">Communication Profiles ({profiles.length})</h2>
              </div>
              <button
                type="button"
                className="btn-outline"
                onClick={() => setShowNewProfile((v) => !v)}
              >
                <Plus size={16} />
                <span>Add Profile</span>
              </button>
            </div>

            <div className="profile-list">
              {profiles.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`profile-row ${activeProfileId === p.id ? 'active' : ''}`}
                  onClick={() => onSwitchProfile(p.id)}
                >
                  <div className="profile-row-avatar">
                    {(p.displayName || 'P').slice(0, 1).toUpperCase()}
                  </div>
                  <div className="profile-row-copy">
                    <strong>{p.displayName}</strong>
                    <span>
                      {LANGUAGES.find((l) => l.code === p.preferredLanguage)?.label || 'English'}
                      {p.bloodGroup ? ` • Blood: ${p.bloodGroup}` : ''}
                    </span>
                  </div>
                  {activeProfileId === p.id && <CheckCircle2 size={20} className="profile-active-check" />}
                </button>
              ))}
            </div>

            {showNewProfile && (
              <form className="new-profile-form" onSubmit={handleCreateProfile}>
                <h3 className="sub-heading">New Learner / Patient Profile</h3>
                <div className="form-grid">
                  <div className="setting-group">
                    <label className="setting-label">Name *</label>
                    <input
                      className="text-input"
                      value={newProfName}
                      onChange={(e) => setNewProfName(e.target.value)}
                      placeholder="e.g. Aarav"
                      required
                    />
                  </div>
                  <div className="setting-group">
                    <label className="setting-label">Language</label>
                    <select
                      className="text-input"
                      value={newProfLang}
                      onChange={(e) => setNewProfLang(e.target.value)}
                    >
                      {LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.label} ({l.native})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="form-grid">
                  <div className="setting-group">
                    <label className="setting-label">Blood Group (Optional)</label>
                    <input
                      className="text-input"
                      value={newProfBlood}
                      onChange={(e) => setNewProfBlood(e.target.value)}
                      placeholder="e.g. O+"
                    />
                  </div>
                  <div className="setting-group">
                    <label className="setting-label">Allergies (Optional)</label>
                    <input
                      className="text-input"
                      value={newProfAllergies}
                      onChange={(e) => setNewProfAllergies(e.target.value)}
                      placeholder="e.g. Penicillin"
                    />
                  </div>
                </div>
                <button type="submit" className="sb-btn sb-btn-primary" disabled={busy}>
                  <HeartPulse size={18} />
                  <span>Create Profile</span>
                </button>
              </form>
            )}
          </section>
        </div>

        {/* Unique QR Communication Code generated directly in the User Profile */}
        <QrProfilePanel
          profileId={activeProfileId}
          mode="user"
          onNotify={onNotify}
          onOpenPortalPreview={onOpenPortalPreview}
        />
      </div>
    );
  }

  // ==================== GUEST SIGN-IN / REGISTER PAGE ====================
  return (
    <div className="auth-page-wrap">
      <div className="auth-hero-panel">
        <div className="auth-brand-row">
          <img src="/icon.svg" alt="VocaBridge" className="auth-logo" />
          <div>
            <span className="auth-brand-title">VocaBridge</span>
            <span className="auth-brand-sub">Your Voice. Your Choice.</span>
          </div>
        </div>

        <h1 className="auth-hero-heading">
          Every voice deserves to be heard — online or completely offline.
        </h1>
        <p className="auth-hero-desc">
          Sign in to back up custom phrases, family voice clips, routines, and emergency contacts to your personal SQLite database, or continue immediately as a guest.
        </p>

        <ul className="auth-feature-list">
          <li>
            <span className="auth-feat-icon"><Cloud size={18} /></span>
            <span><strong>Cross-device sync</strong> with offline-first IndexedDB caching</span>
          </li>
          <li>
            <span className="auth-feat-icon"><Users size={18} /></span>
            <span><strong>Multi-profile care</strong> for families, clinics & speech therapists</span>
          </li>
          <li>
            <span className="auth-feat-icon"><ShieldCheck size={18} /></span>
            <span><strong>Secure authentication</strong> — bcrypt password hashing & HttpOnly cookies</span>
          </li>
        </ul>

        <div className={`auth-server-status ${apiHealth ? 'is-online' : 'is-offline'}`}>
          {apiHealth ? (
            <>
              <Database size={16} />
              <span>Backend connected • {apiHealth.database}</span>
            </>
          ) : (
            <>
              <WifiOff size={16} />
              <span>Local server offline — run <code>npm run server</code> to enable login & sync. Guest mode still works 100%.</span>
            </>
          )}
        </div>
      </div>

      <section className="auth-form-card" aria-label="Authentication">
        {mode !== 'forgot' && (
          <div className="auth-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              className={`auth-tab ${mode === 'login' ? 'active' : ''}`}
              onClick={() => { setMode('login'); setError(''); setNotice(''); }}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              className={`auth-tab ${mode === 'register' ? 'active' : ''}`}
              onClick={() => { setMode('register'); setError(''); setNotice(''); }}
            >
              Create Account
            </button>
          </div>
        )}

        {error && (
          <div className="auth-alert is-error" role="alert">
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}
        {notice && (
          <div className="auth-alert is-success" role="status">
            <CheckCircle2 size={18} />
            <span>{notice}</span>
          </div>
        )}

        {mode === 'login' && (
          <form className="auth-form" onSubmit={handleLogin}>
            <div className="setting-group">
              <label className="setting-label" htmlFor="login-email">Email Address</label>
              <div className="input-with-icon">
                <Mail size={18} className="field-icon" aria-hidden="true" />
                <input
                  id="login-email"
                  type="email"
                  className="text-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="caregiver@example.com"
                  autoComplete="email"
                  required
                />
              </div>
            </div>

            <div className="setting-group">
              <div className="slider-head">
                <label className="setting-label" htmlFor="login-password">Password</label>
                <button
                  type="button"
                  className="auth-link-btn"
                  onClick={() => { setMode('forgot'); setError(''); setNotice(''); }}
                >
                  Forgot password?
                </button>
              </div>
              <div className="input-with-icon">
                <Lock size={18} className="field-icon" aria-hidden="true" />
                <input
                  id="login-password"
                  type={showPw ? 'text' : 'password'}
                  className="text-input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  className="pw-toggle-btn"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                >
                  {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <label className="auth-check-row">
              <input
                type="checkbox"
                checked={mergeLocal}
                onChange={(e) => setMergeLocal(e.target.checked)}
              />
              <span>Merge my local guest phrases & settings into this account</span>
            </label>

            <button type="submit" className="sb-btn sb-btn-primary btn-lg auth-submit" disabled={busy}>
              <span>{busy ? 'Signing in…' : 'Sign In & Sync'}</span>
              <ArrowRight size={18} />
            </button>
          </form>
        )}

        {mode === 'register' && (
          <form className="auth-form" onSubmit={handleRegister}>
            <div className="setting-group">
              <label className="setting-label" htmlFor="reg-name">Full Name</label>
              <div className="input-with-icon">
                <User size={18} className="field-icon" aria-hidden="true" />
                <input
                  id="reg-name"
                  type="text"
                  className="text-input"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Ananya Rao"
                  autoComplete="name"
                  required
                />
              </div>
            </div>

            <div className="setting-group">
              <label className="setting-label" htmlFor="reg-email">Email Address</label>
              <div className="input-with-icon">
                <Mail size={18} className="field-icon" aria-hidden="true" />
                <input
                  id="reg-email"
                  type="email"
                  className="text-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  required
                />
              </div>
            </div>

            <div className="form-grid">
              <div className="setting-group">
                <label className="setting-label" htmlFor="reg-role">Account Role</label>
                <select
                  id="reg-role"
                  className="text-input"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                >
                  <option value="caregiver">Caregiver / Family</option>
                  <option value="clinician">Clinician / Therapist</option>
                </select>
              </div>
              <div className="setting-group">
                <label className="setting-label" htmlFor="reg-lang">Default Language</label>
                <select
                  id="reg-lang"
                  className="text-input"
                  value={prefLang}
                  onChange={(e) => setPrefLang(e.target.value)}
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>{l.label} ({l.native})</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="setting-group">
              <label className="setting-label" htmlFor="reg-password">Password (min 8 chars)</label>
              <div className="input-with-icon">
                <Lock size={18} className="field-icon" aria-hidden="true" />
                <input
                  id="reg-password"
                  type={showPw ? 'text' : 'password'}
                  className="text-input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create a strong password"
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
                <button
                  type="button"
                  className="pw-toggle-btn"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                >
                  {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {password && (
                <div className="pw-strength">
                  <div className="pw-strength-bar">
                    <span className={`pw-fill ${pwStrength.cls}`} style={{ width: `${pwStrength.pct}%` }} />
                  </div>
                  <span className="pw-strength-label">{pwStrength.label}</span>
                </div>
              )}
            </div>

            <div className="setting-group">
              <label className="setting-label" htmlFor="reg-confirm">Confirm Password</label>
              <div className="input-with-icon">
                <Lock size={18} className="field-icon" aria-hidden="true" />
                <input
                  id="reg-confirm"
                  type={showPw ? 'text' : 'password'}
                  className="text-input"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  autoComplete="new-password"
                  required
                />
              </div>
            </div>

            <button type="submit" className="sb-btn sb-btn-primary btn-lg auth-submit" disabled={busy}>
              <span>{busy ? 'Creating Account…' : 'Create Free Account'}</span>
              <ArrowRight size={18} />
            </button>
          </form>
        )}

        {mode === 'forgot' && (
          <div className="auth-form">
            <h2 className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <KeyRound size={20} /> Reset Password
            </h2>
            {resetStep === 'request' ? (
              <form onSubmit={handleRequestReset} className="auth-form">
                <p className="muted-note" style={{ margin: 0 }}>
                  Enter your email to generate a 15-minute password reset code.
                </p>
                <div className="setting-group">
                  <label className="setting-label" htmlFor="forgot-email">Email Address</label>
                  <input
                    id="forgot-email"
                    type="email"
                    className="text-input"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    required
                  />
                </div>
                <button type="submit" className="sb-btn sb-btn-primary btn-lg auth-submit" disabled={busy}>
                  {busy ? 'Generating…' : 'Generate Reset Code'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleConfirmReset} className="auth-form">
                <div className="setting-group">
                  <label className="setting-label" htmlFor="reset-token">Reset Code</label>
                  <input
                    id="reset-token"
                    className="text-input"
                    value={resetToken}
                    onChange={(e) => setResetToken(e.target.value)}
                    required
                  />
                </div>
                <div className="setting-group">
                  <label className="setting-label" htmlFor="reset-new-pw">New Password</label>
                  <input
                    id="reset-new-pw"
                    type="password"
                    className="text-input"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    minLength={8}
                    required
                  />
                </div>
                <button type="submit" className="sb-btn sb-btn-primary btn-lg auth-submit" disabled={busy}>
                  {busy ? 'Updating…' : 'Update Password'}
                </button>
              </form>
            )}
            <button
              type="button"
              className="auth-link-btn"
              onClick={() => { setMode('login'); setResetStep('request'); setError(''); }}
            >
              ← Back to Sign In
            </button>
          </div>
        )}

        <div className="auth-divider"><span>OR</span></div>

        <button
          type="button"
          className="btn-outline auth-guest-btn"
          onClick={onContinueGuest}
        >
          Continue as Guest — Start Communicating Instantly
        </button>
        <p className="auth-footnote">
          Communication never requires an account. Guest data stays 100% private in this browser.
        </p>
      </section>
    </div>
  );
}
