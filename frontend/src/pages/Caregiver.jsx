import React, { useState, useEffect, useRef } from 'react';
import {
  Plus,
  Trash2,
  Edit3,
  Download,
  Upload,
  RotateCcw,
  Lock,
  Unlock,
  ImagePlus,
  ClipboardCheck,
  Timer,
  Play,
  Square,
  FolderPlus,
  FileSpreadsheet,
  Star,
  Phone,
  Mic,
  Sparkles,
  QrCode,
} from 'lucide-react';
import { SymbolIcon, ICON_CHOICES } from '../components/SymbolIcon';
import { AudioRecorder } from '../components/aac/AudioRecorder';
import { AlertApiConfigCard } from '../components/aac/AlertApiConfigCard';
import { QrProfilePanel } from '../components/qr/QrProfilePanel';
import { DEFAULT_EVAL_TASKS } from '../data/vocabulary';
import { compressImageFile, hashLocalPin, verifyLocalPin } from '../services/database';
import {
  DEFAULT_EMERGENCY_SERVICES,
  buildCallHref,
  isValidPhoneNumber,
  isValidEmail,
} from '../services/emergency';
import { translateCardWithAi } from '../services/ai';
import { getLocalizedField } from '../data/translations';

const COLOR_PRESETS = [
  { color: '#0F766E', bg: '#F0FDFA', border: '#14B8A6' },
  { color: '#D97706', bg: '#FFFBEB', border: '#F59E0B' },
  { color: '#BE185D', bg: '#FDF2F8', border: '#EC4899' },
  { color: '#0369A1', bg: '#F0F9FF', border: '#0EA5E9' },
  { color: '#15803D', bg: '#F0FDF4', border: '#22C55E' },
  { color: '#4338CA', bg: '#EEF2FF', border: '#6366F1' },
  { color: '#DC2626', bg: '#FEF2F2', border: '#EF4444' },
];

export function Caregiver({
  categories,
  vocabulary,
  settings,
  contacts = [],
  emergencyAlerts = [],
  activeProfileId = null,
  evaluations,
  onNotify,
  onSaveVocab,
  onDeleteVocab,
  onSaveCategory,
  onDeleteCategory,
  onSaveContact,
  onDeleteContact,
  onSendEmailVerification,
  onVerifyEmailCode,
  onAcknowledgeAlert,
  onUpdateSettings,
  onExportBackup,
  onImportBackup,
  onResetDefaults,
  onAddEvaluation,
  onDeleteEvaluation,
  onClearEvaluations,
}) {
  const [section, setSection] = useState('vocab'); // 'vocab' | 'categories' | 'contacts' | 'backup' | 'evaluate'
  const hasPin = Boolean(settings.caregiverPinHash || settings.caregiverPin);
  const [unlocked, setUnlocked] = useState(!hasPin);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [newPin, setNewPin] = useState('');
  const [importMode, setImportMode] = useState('merge'); // 'merge' | 'replace'

  // Contact & caller form
  const [contactName, setContactName] = useState('');
  const [contactRel, setContactRel] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPrimary, setContactPrimary] = useState(true);
  const [callerEmailDraft, setCallerEmailDraft] = useState(settings.callerEmail || '');
  const [callerPhoneDraft, setCallerPhoneDraft] = useState(settings.callerPhone || '');
  const [callerAddrDraft, setCallerAddrDraft] = useState(settings.callerAddress || '');
  const [cgVerifyId, setCgVerifyId] = useState(null);
  const [cgVerifyEmail, setCgVerifyEmail] = useState('');
  const [cgVerifyCode, setCgVerifyCode] = useState('');
  const [cgVerifyMsg, setCgVerifyMsg] = useState('');

  // Vocab form
  const [editingId, setEditingId] = useState(null);
  const [labelEn, setLabelEn] = useState('');
  const [labelTe, setLabelTe] = useState('');
  const [labelHi, setLabelHi] = useState('');
  const [phraseEn, setPhraseEn] = useState('');
  const [phraseTe, setPhraseTe] = useState('');
  const [phraseHi, setPhraseHi] = useState('');
  const [category, setCategory] = useState(categories[0]?.id || 'daily');
  const [icon, setIcon] = useState('star');
  const [imageUrl, setImageUrl] = useState('');
  const [audioData, setAudioData] = useState('');
  const [isEmergency, setIsEmergency] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [feedback, setFeedback] = useState('');

  // Category form
  const [catNameEn, setCatNameEn] = useState('');
  const [catNameTe, setCatNameTe] = useState('');
  const [catNameHi, setCatNameHi] = useState('');
  const [catIcon, setCatIcon] = useState('star');
  const [catColorIdx, setCatColorIdx] = useState(0);

  // Pilot Usability Evaluation form (honest real-session logging)
  const [participant, setParticipant] = useState('');
  const [role, setRole] = useState('User');
  const [evalTask, setEvalTask] = useState(DEFAULT_EVAL_TASKS[0]);
  const [completed, setCompleted] = useState(true);
  const [taps, setTaps] = useState(1);
  const [satisfaction, setSatisfaction] = useState(4);
  const [notes, setNotes] = useState('');
  const [running, setRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const timerRef = useRef(null);
  const fileRef = useRef(null);

  useEffect(() => {
    if (!running) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }
    const start = Date.now() - elapsedSec * 1000;
    timerRef.current = setInterval(() => {
      setElapsedSec(Math.round(((Date.now() - start) / 1000) * 10) / 10);
    }, 100);
    return () => clearInterval(timerRef.current);
  }, [running]);

  const showToast = (msg) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(''), 3000);
  };

  if (!unlocked) {
    return (
      <div className="page-stack">
        <div className="pin-gate-card">
          <div className="pin-icon-wrap">
            <Lock size={32} />
          </div>
          <h1>Caregiver Panel Locked</h1>
          <p>Enter the 4-digit caregiver PIN to manage vocabulary and backup settings.</p>
          <p className="muted-note">Communication screens always remain open for the user.</p>
          <form
            className="pin-form"
            onSubmit={async (e) => {
              e.preventDefault();
              const ok = await verifyLocalPin(pinInput, settings);
              if (ok) {
                setUnlocked(true);
                setPinError('');
              } else {
                setPinError('Incorrect PIN. Please try again.');
              }
            }}
          >
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="Enter PIN"
              className="text-input pin-input"
              aria-label="Caregiver PIN"
            />
            {pinError && <p className="error-text">{pinError}</p>}
            <button type="submit" className="sb-btn sb-btn-primary btn-lg">
              <Unlock size={18} />
              <span>Unlock Caregiver Mode</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  const resetVocabForm = () => {
    setEditingId(null);
    setLabelEn('');
    setLabelTe('');
    setLabelHi('');
    setPhraseEn('');
    setPhraseTe('');
    setPhraseHi('');
    setCategory(categories[0]?.id || 'daily');
    setIcon('star');
    setImageUrl('');
    setAudioData('');
    setIsEmergency(false);
    setIsPinned(false);
  };

  const handleEditItem = (item) => {
    setEditingId(item.id);
    setLabelEn(item.label?.en || '');
    setLabelTe(item.label?.te || '');
    setLabelHi(item.label?.hi || '');
    setPhraseEn(item.phrase?.en || '');
    setPhraseTe(item.phrase?.te || '');
    setPhraseHi(item.phrase?.hi || '');
    setCategory(item.category);
    setIcon(item.icon || 'star');
    setImageUrl(item.imageUrl || '');
    setAudioData(item.audioData || '');
    setIsEmergency(Boolean(item.isEmergency));
    setIsPinned(Boolean(item.isPinned));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file);
      setImageUrl(dataUrl);
      showToast('Photo attached & compressed for offline storage.');
    } catch (err) {
      showToast(err.message || 'Could not load image.');
    }
  };

  const handleSubmitVocab = async (e) => {
    e.preventDefault();
    if (!labelEn.trim() || !phraseEn.trim()) {
      showToast('Please enter at least the English label and spoken phrase.');
      return;
    }
    const existing = editingId ? vocabulary.find((v) => v.id === editingId) : null;
    await onSaveVocab({
      id: editingId || `custom_${Date.now()}`,
      category,
      icon,
      imageUrl,
      audioData,
      isEmergency,
      isPinned,
      label: {
        en: labelEn.trim(),
        te: labelTe.trim() || labelEn.trim(),
        hi: labelHi.trim() || labelEn.trim(),
      },
      phrase: {
        en: phraseEn.trim(),
        te: phraseTe.trim() || phraseEn.trim(),
        hi: phraseHi.trim() || phraseEn.trim(),
      },
      usageCount: existing?.usageCount || 0,
      order: existing?.order ?? vocabulary.length + 1,
    });
    resetVocabForm();
    showToast(existing ? 'Phrase updated.' : 'New phrase saved offline.');
  };

  const handleAddCategory = async (e) => {
    e.preventDefault();
    if (!catNameEn.trim()) return;
    const preset = COLOR_PRESETS[catColorIdx] || COLOR_PRESETS[0];
    const id = `cat_${catNameEn.toLowerCase().replace(/[^a-z0-9]/g, '_')}_${Date.now().toString().slice(-3)}`;
    await onSaveCategory({
      id,
      order: categories.length + 1,
      name: {
        en: catNameEn.trim(),
        te: catNameTe.trim() || catNameEn.trim(),
        hi: catNameHi.trim() || catNameEn.trim(),
      },
      icon: catIcon,
      color: preset.color,
      bg: preset.bg,
      border: preset.border,
    });
    setCatNameEn('');
    setCatNameTe('');
    setCatNameHi('');
    showToast('Custom category created.');
  };

  const handleSaveEvaluation = async (e) => {
    e.preventDefault();
    setRunning(false);
    await onAddEvaluation({
      participant: participant.trim() || 'Participant',
      role,
      task: evalTask,
      completed,
      durationSec: Number(elapsedSec) || 0,
      taps: Number(taps) || 1,
      satisfaction: Number(satisfaction) || 3,
      notes: notes.trim(),
    });
    setElapsedSec(0);
    setNotes('');
    setTaps(1);
    showToast('Evaluation observation saved honestly to local log.');
  };

  const exportEvalCsv = () => {
    if (!evaluations.length) return;
    const header = 'Timestamp,Participant,Role,Task,Completed,DurationSec,Taps,Satisfaction,Notes\n';
    const rows = evaluations
      .map((ev) =>
        [
          new Date(ev.timestamp).toISOString(),
          `"${(ev.participant || '').replace(/"/g, '""')}"`,
          ev.role,
          `"${(ev.task || '').replace(/"/g, '""')}"`,
          ev.completed ? 'Yes' : 'No',
          ev.durationSec,
          ev.taps,
          ev.satisfaction,
          `"${(ev.notes || '').replace(/"/g, '""')}"`,
        ].join(',')
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vocabridge-usability-log-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Real computed evaluation metrics (zero invented data!)
  const completionRate = evaluations.length
    ? Math.round((evaluations.filter((e) => e.completed).length / evaluations.length) * 100)
    : null;
  const avgTime = evaluations.length
    ? (evaluations.reduce((s, e) => s + (Number(e.durationSec) || 0), 0) / evaluations.length).toFixed(1)
    : null;
  const avgSatisfaction = evaluations.length
    ? (evaluations.reduce((s, e) => s + (Number(e.satisfaction) || 0), 0) / evaluations.length).toFixed(1)
    : null;

  return (
    <div className="page-stack">
      <div className="hero-compact">
        <div>
          <h1 className="page-title">Caregiver Panel</h1>
          <p className="page-subtitle">
            Manage custom vocabulary, personal photos, SOS contacts, and QR portal.
          </p>
        </div>
        {feedback && <span className="toast-inline">{feedback}</span>}
      </div>

      {/* Sub-navigation tabs */}
      <div className="filter-pills">
        <button
          type="button"
          className={`filter-pill ${section === 'vocab' ? 'active' : ''}`}
          onClick={() => setSection('vocab')}
        >
          <Plus size={16} />
          <span>Vocabulary ({vocabulary.length})</span>
        </button>
        <button
          type="button"
          className={`filter-pill ${section === 'categories' ? 'active' : ''}`}
          onClick={() => setSection('categories')}
        >
          <FolderPlus size={16} />
          <span>Categories ({categories.length})</span>
        </button>
        <button
          type="button"
          className={`filter-pill ${section === 'contacts' ? 'active' : ''}`}
          onClick={() => setSection('contacts')}
        >
          <Phone size={16} />
          <span>SOS Contacts ({contacts.length})</span>
        </button>
        <button
          type="button"
          className={`filter-pill ${section === 'qr' ? 'active' : ''}`}
          onClick={() => setSection('qr')}
        >
          <QrCode size={16} />
          <span>QR Portal</span>
        </button>
      </div>

      {/* TAB 1: Vocabulary Manager */}
      {section === 'vocab' && (
        <div className="caregiver-split">
          <form className="panel-card" onSubmit={handleSubmitVocab}>
            <h2 className="section-title" style={{ marginBottom: 14 }}>
              {editingId ? 'Edit Phrase' : 'Add Custom Phrase'}
            </h2>

            <div className="form-grid">
              <div className="setting-group">
                <label className="setting-label">Short Label (English) *</label>
                <input
                  className="text-input"
                  value={labelEn}
                  onChange={(e) => setLabelEn(e.target.value)}
                  placeholder="e.g. Watch TV"
                  required
                />
              </div>

              <div className="setting-group">
                <label className="setting-label">Category</label>
                <select
                  className="text-input"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {getLocalizedField(c, 'name', 'en')}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="setting-group">
              <div className="slider-head">
                <label className="setting-label">Spoken Sentence (English) *</label>
                <button
                  type="button"
                  className="auth-link-btn"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                  disabled={translating || !labelEn.trim() || !phraseEn.trim()}
                  onClick={async () => {
                    setTranslating(true);
                    try {
                      const t = await translateCardWithAi(labelEn.trim(), phraseEn.trim());
                      if (t.labelTe) setLabelTe(t.labelTe);
                      if (t.labelHi) setLabelHi(t.labelHi);
                      if (t.phraseTe) setPhraseTe(t.phraseTe);
                      if (t.phraseHi) setPhraseHi(t.phraseHi);
                      showToast('Auto-translated to Telugu & Hindi with Gemini AI!');
                    } catch (err) {
                      showToast(err.message || 'AI translation unavailable.');
                    } finally {
                      setTranslating(false);
                    }
                  }}
                >
                  <Sparkles size={14} />
                  {translating ? 'Translating…' : 'AI Auto-Translate (TE + HI)'}
                </button>
              </div>
              <input
                className="text-input"
                value={phraseEn}
                onChange={(e) => setPhraseEn(e.target.value)}
                placeholder="e.g. I want to watch television."
                required
              />
            </div>

            <div className="form-grid">
              <div className="setting-group">
                <label className="setting-label">Telugu Label (Optional)</label>
                <input
                  className="text-input"
                  value={labelTe}
                  onChange={(e) => setLabelTe(e.target.value)}
                  placeholder="టీవీ చూడాలి"
                />
              </div>
              <div className="setting-group">
                <label className="setting-label">Telugu Sentence (Optional)</label>
                <input
                  className="text-input"
                  value={phraseTe}
                  onChange={(e) => setPhraseTe(e.target.value)}
                  placeholder="నాకు టీవీ చూడాలని ఉంది."
                />
              </div>
            </div>

            <div className="form-grid">
              <div className="setting-group">
                <label className="setting-label">Hindi Label (Optional)</label>
                <input
                  className="text-input"
                  value={labelHi}
                  onChange={(e) => setLabelHi(e.target.value)}
                  placeholder="टीवी देखना"
                />
              </div>
              <div className="setting-group">
                <label className="setting-label">Hindi Sentence (Optional)</label>
                <input
                  className="text-input"
                  value={phraseHi}
                  onChange={(e) => setPhraseHi(e.target.value)}
                  placeholder="मुझे टीवी देखना है।"
                />
              </div>
            </div>

            <div className="setting-group">
              <label className="setting-label">Picture / Personal Photo</label>
              <div className="photo-upload-row">
                <div className="photo-preview">
                  <SymbolIcon icon={icon} imageUrl={imageUrl} size={52} />
                </div>
                <label className="btn-outline upload-label">
                  <ImagePlus size={18} />
                  <span>Upload Real Photo</span>
                  <input type="file" accept="image/*" onChange={handlePhotoUpload} hidden />
                </label>
                {imageUrl && (
                  <button type="button" className="btn-text-danger" onClick={() => setImageUrl('')}>
                    Remove photo
                  </button>
                )}
              </div>

              <div className="icon-picker-grid">
                {ICON_CHOICES.map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    className={`icon-choice-btn ${icon === ch.id && !imageUrl ? 'active' : ''}`}
                    onClick={() => {
                      setIcon(ch.id);
                      setImageUrl('');
                    }}
                    title={ch.label}
                  >
                    <SymbolIcon icon={ch.id} size={28} />
                  </button>
                ))}
              </div>
            </div>

            <div className="setting-group">
              <label className="setting-label">
                <Mic size={14} style={{ verticalAlign: 'text-bottom', marginRight: 5 }} />
                Familiar Voice Clip (Optional — ideal for Telugu/Hindi!)
              </label>
              <AudioRecorder audioData={audioData} onChange={setAudioData} />
            </div>

            <label className="toggle-row compact">
              <div>
                <strong>Pin to Home Favorites Strip</strong>
              </div>
              <input
                type="checkbox"
                checked={isPinned}
                onChange={(e) => setIsPinned(e.target.checked)}
              />
            </label>

            <label className="toggle-row compact">
              <div>
                <strong>Pin to Emergency / Quick Help Strip on Home</strong>
              </div>
              <input
                type="checkbox"
                checked={isEmergency}
                onChange={(e) => setIsEmergency(e.target.checked)}
              />
            </label>

            <div className="form-actions">
              <button type="submit" className="sb-btn sb-btn-primary">
                <Plus size={18} />
                <span>{editingId ? 'Save Changes' : 'Add Phrase'}</span>
              </button>
              {editingId && (
                <button type="button" className="btn-outline" onClick={resetVocabForm}>
                  Cancel Edit
                </button>
              )}
            </div>
          </form>

          <section className="panel-card">
            <h2 className="section-title" style={{ marginBottom: 14 }}>
              Saved Vocabulary ({vocabulary.length})
            </h2>
            <div className="vocab-admin-list">
              {vocabulary.map((item) => {
                const cat = categories.find((c) => c.id === item.category);
                return (
                  <div key={item.id} className="vocab-admin-row">
                    <div className="vocab-row-icon">
                      <SymbolIcon icon={item.icon} imageUrl={item.imageUrl} size={36} />
                    </div>
                    <div className="vocab-row-info">
                      <strong>{item.label?.en}</strong>
                      <span>{item.phrase?.en}</span>
                      <small>
                        {cat ? getLocalizedField(cat, 'name', 'en') : item.category}
                        {item.isEmergency ? ' • Emergency Strip' : ''}
                        {item.usageCount ? ` • Used ${item.usageCount}×` : ''}
                      </small>
                    </div>
                    <div className="vocab-row-actions">
                      <button
                        type="button"
                        className={`icon-btn ${item.isPinned ? 'is-pinned-star' : ''}`}
                        onClick={() => onSaveVocab({ ...item, isPinned: !item.isPinned })}
                        aria-label={item.isPinned ? `Unpin ${item.label?.en}` : `Pin ${item.label?.en}`}
                        title={item.isPinned ? 'Remove from favorites' : 'Pin to Home favorites'}
                      >
                        <Star size={16} fill={item.isPinned ? 'currentColor' : 'none'} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => handleEditItem(item)}
                        aria-label={`Edit ${item.label?.en}`}
                      >
                        <Edit3 size={16} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn danger"
                        onClick={() => onDeleteVocab(item.id)}
                        aria-label={`Delete ${item.label?.en}`}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: Categories */}
      {section === 'categories' && (
        <div className="caregiver-split">
          <form className="panel-card" onSubmit={handleAddCategory}>
            <h2 className="section-title" style={{ marginBottom: 14 }}>
              Create New Category
            </h2>
            <div className="setting-group">
              <label className="setting-label">Category Name (English) *</label>
              <input
                className="text-input"
                value={catNameEn}
                onChange={(e) => setCatNameEn(e.target.value)}
                placeholder="e.g. School / Classroom"
                required
              />
            </div>
            <div className="form-grid">
              <div className="setting-group">
                <label className="setting-label">Telugu Name (Optional)</label>
                <input
                  className="text-input"
                  value={catNameTe}
                  onChange={(e) => setCatNameTe(e.target.value)}
                  placeholder="పాఠశాల"
                />
              </div>
              <div className="setting-group">
                <label className="setting-label">Hindi Name (Optional)</label>
                <input
                  className="text-input"
                  value={catNameHi}
                  onChange={(e) => setCatNameHi(e.target.value)}
                  placeholder="स्कूल"
                />
              </div>
            </div>
            <div className="setting-group">
              <label className="setting-label">Color</label>
              <div className="color-dots-row">
                {COLOR_PRESETS.map((p, idx) => (
                  <button
                    key={p.color}
                    type="button"
                    className={`color-dot-btn ${catColorIdx === idx ? 'active' : ''}`}
                    style={{ background: p.color }}
                    onClick={() => setCatColorIdx(idx)}
                    aria-label={`Color ${idx + 1}`}
                  />
                ))}
              </div>
            </div>
            <div className="setting-group">
              <label className="setting-label">Symbol</label>
              <div className="icon-picker-grid">
                {ICON_CHOICES.slice(0, 18).map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    className={`icon-choice-btn ${catIcon === ch.id ? 'active' : ''}`}
                    onClick={() => setCatIcon(ch.id)}
                  >
                    <SymbolIcon icon={ch.id} size={26} />
                  </button>
                ))}
              </div>
            </div>
            <button type="submit" className="sb-btn sb-btn-primary">
              <FolderPlus size={18} />
              <span>Add Category</span>
            </button>
          </form>

          <section className="panel-card">
            <h2 className="section-title" style={{ marginBottom: 14 }}>
              Active Categories ({categories.length})
            </h2>
            <div className="vocab-admin-list">
              {categories.map((c) => {
                const count = vocabulary.filter((v) => v.category === c.id).length;
                return (
                  <div key={c.id} className="vocab-admin-row">
                    <div
                      className="vocab-row-icon"
                      style={{ background: c.bg, border: `1.5px solid ${c.border}` }}
                    >
                      <SymbolIcon icon={c.icon} size={30} color={c.color} />
                    </div>
                    <div className="vocab-row-info">
                      <strong>{c.name?.en}</strong>
                      <span>
                        {c.name?.te} • {c.name?.hi}
                      </span>
                      <small>{count} phrases</small>
                    </div>
                    {categories.length > 1 && c.id !== 'emergency' && (
                      <button
                        type="button"
                        className="icon-btn danger"
                        onClick={() => onDeleteCategory(c.id)}
                        title="Delete category"
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2b: Emergency SOS Caller Details, Caretaker Contacts & Alerts */}
      {section === 'contacts' && (
        <div className="caregiver-split">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <form
              className="panel-card"
              onSubmit={async (e) => {
                e.preventDefault();
                if (callerEmailDraft.trim() && !isValidEmail(callerEmailDraft)) {
                  showToast('Enter a valid caller email address.');
                  return;
                }
                if (callerPhoneDraft.trim() && !isValidPhoneNumber(callerPhoneDraft)) {
                  showToast('Enter a valid real caller phone number (10–15 digits).');
                  return;
                }
                await onUpdateSettings({
                  callerEmail: callerEmailDraft.trim().toLowerCase(),
                  callerPhone: callerPhoneDraft.trim(),
                  callerAddress: callerAddrDraft.trim(),
                });
                showToast('Caller email & phone saved for Emergency SOS.');
              }}
            >
              <h2 className="section-title" style={{ marginBottom: 10 }}>Caller (User) Details</h2>
              <p className="muted-note" style={{ marginTop: 0, marginBottom: 12 }}>
                Included automatically when sending emergency emails &amp; alerts to all caretakers.
              </p>
              <div className="form-grid">
                <div className="setting-group">
                  <label className="setting-label">Caller Email Address</label>
                  <input
                    className="text-input"
                    type="email"
                    value={callerEmailDraft}
                    onChange={(e) => setCallerEmailDraft(e.target.value)}
                    placeholder="caller@example.com"
                  />
                </div>
                <div className="setting-group">
                  <label className="setting-label">Caller Real Phone Number</label>
                  <input
                    className="text-input"
                    type="tel"
                    value={callerPhoneDraft}
                    onChange={(e) => setCallerPhoneDraft(e.target.value)}
                    placeholder="e.g. +919876543210"
                  />
                </div>
              </div>
              <div className="setting-group">
                <label className="setting-label">Address / Hospital Room / Landmark</label>
                <input
                  className="text-input"
                  value={callerAddrDraft}
                  onChange={(e) => setCallerAddrDraft(e.target.value)}
                  placeholder="e.g. Flat 302, Green Park Apartments"
                />
              </div>
              <button type="submit" className="sb-btn sb-btn-secondary">
                Save Caller Details
              </button>
            </form>

            <form
              className="panel-card"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!contactName.trim() || !contactPhone.trim()) return;
                if (!isValidPhoneNumber(contactPhone)) {
                  showToast('Enter a real valid phone number (10–15 digits).');
                  return;
                }
                if (contactEmail.trim() && !isValidEmail(contactEmail)) {
                  showToast('Enter a valid caretaker email address.');
                  return;
                }
                await onSaveContact?.({
                  id: `ec_${Date.now()}`,
                  name: contactName.trim(),
                  relationship: contactRel.trim() || 'Caretaker',
                  phone: contactPhone.trim(),
                  email: contactEmail.trim().toLowerCase(),
                  emailVerified: false,
                  isPrimary: contactPrimary,
                  sortOrder: contacts.length + 1,
                });
                setContactName('');
                setContactRel('');
                setContactPhone('');
                setContactEmail('');
                showToast('Real caretaker details saved.');
              }}
            >
              <h2 className="section-title" style={{ marginBottom: 14 }}>Add Real Caretaker Number</h2>
              <div className="setting-group">
                <label className="setting-label">Caretaker Name *</label>
                <input className="text-input" value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="Real full name" required />
              </div>
              <div className="form-grid">
                <div className="setting-group">
                  <label className="setting-label">Relationship</label>
                  <input className="text-input" value={contactRel} onChange={(e) => setContactRel(e.target.value)} placeholder="Mother / Father / Doctor" />
                </div>
                <div className="setting-group">
                  <label className="setting-label">Real Phone Number *</label>
                  <input className="text-input" type="tel" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} placeholder="+91 98765 43210" required />
                </div>
              </div>
              <div className="setting-group">
                <label className="setting-label">Caretaker Email (for verified alert signals)</label>
                <input className="text-input" type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} placeholder="caretaker@example.com" />
              </div>
              <label className="toggle-row compact">
                <div><strong>Primary Caretaker (alerted first in SOS)</strong></div>
                <input type="checkbox" checked={contactPrimary} onChange={(e) => setContactPrimary(e.target.checked)} />
              </label>
              <button type="submit" className="sb-btn sb-btn-primary">
                <Phone size={18} />
                <span>Save Real Contact</span>
              </button>
            </form>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <AlertApiConfigCard
              activeProfileId={activeProfileId}
              settings={settings}
              onNotify={onNotify}
            />

            <section className="panel-card">
              <h2 className="section-title" style={{ marginBottom: 10 }}>Default Emergency Helplines</h2>
              <div className="vocab-admin-list" style={{ marginBottom: 16 }}>
                {DEFAULT_EMERGENCY_SERVICES.map((svc) => (
                  <div key={svc.id} className="vocab-admin-row">
                    <div className="vocab-row-info">
                      <strong>{svc.name} • Default</strong>
                      <span>{svc.relationship} • {svc.phone}</span>
                    </div>
                    <a href={buildCallHref(svc.phone)} className="btn-outline" style={{ textDecoration: 'none' }}>
                      <Phone size={15} /> Call {svc.phone}
                    </a>
                  </div>
                ))}
              </div>

              <h2 className="section-title" style={{ marginBottom: 14 }}>Saved Caretaker Numbers ({contacts.length})</h2>
              {contacts.length > 0 ? (
                <div className="vocab-admin-list">
                  {contacts.map((c) => (
                    <div key={c.id} className="vocab-admin-row" style={{ flexWrap: 'wrap' }}>
                      <div className="vocab-row-info">
                        <strong>{c.name} {c.isPrimary ? '• Primary' : ''}</strong>
                        <span>{c.relationship} • {c.phone}</span>
                        {c.email && (
                          <small style={{ color: c.emailVerified ? '#15803d' : '#b45309', fontWeight: 700 }}>
                            {c.email} — {c.emailVerified ? 'Verified ✓' : 'Unverified'}
                          </small>
                        )}
                      </div>
                      <div className="vocab-row-actions">
                        {!c.emailVerified && (
                          <button
                            type="button"
                            className="btn-outline"
                            onClick={() => {
                              setCgVerifyId(c.id);
                              setCgVerifyEmail(c.email || '');
                              setCgVerifyCode('');
                              setCgVerifyMsg('');
                            }}
                          >
                            Verify Email
                          </button>
                        )}
                        <button
                          type="button"
                          className="icon-btn danger"
                          onClick={() => onDeleteContact?.(c.id)}
                          aria-label={`Delete ${c.name}`}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                      {cgVerifyId === c.id && (
                        <div style={{ width: '100%', marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--border)' }}>
                          <div className="form-grid" style={{ marginBottom: 6 }}>
                            <input className="text-input" type="email" value={cgVerifyEmail} onChange={(e) => setCgVerifyEmail(e.target.value)} placeholder="Caretaker email" />
                            <button
                              type="button"
                              className="sb-btn sb-btn-secondary"
                              onClick={async () => {
                                if (!isValidEmail(cgVerifyEmail)) {
                                  setCgVerifyMsg('Enter a valid email.');
                                  return;
                                }
                                const r = await onSendEmailVerification?.(c.id, cgVerifyEmail.trim());
                                if (r?.message) setCgVerifyMsg(r.devVerifyCode ? `${r.message} Code: ${r.devVerifyCode}` : r.message);
                              }}
                            >
                              Send Code
                            </button>
                          </div>
                          <div className="form-grid">
                            <input className="text-input" maxLength={6} inputMode="numeric" value={cgVerifyCode} onChange={(e) => setCgVerifyCode(e.target.value)} placeholder="6-digit code" />
                            <button
                              type="button"
                              className="sb-btn sb-btn-primary"
                              onClick={async () => {
                                const ok = await onVerifyEmailCode?.(c.id, cgVerifyCode.trim());
                                if (ok) { setCgVerifyId(null); setCgVerifyMsg(''); }
                              }}
                            >
                              Confirm Code
                            </button>
                          </div>
                          {cgVerifyMsg && <p className="muted-note" style={{ margin: '6px 0 0' }}>{cgVerifyMsg}</p>}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-inline-card">
                  <p>No real caretaker numbers added yet.</p>
                </div>
              )}
            </section>

            <section className="panel-card">
              <h2 className="section-title" style={{ marginBottom: 10 }}>
                Recent Emergency Alerts ({emergencyAlerts.length})
              </h2>
              {emergencyAlerts.length > 0 ? (
                <div className="vocab-admin-list">
                  {emergencyAlerts.map((al) => (
                    <div key={al.id} className="vocab-admin-row">
                      <div className="vocab-row-info">
                        <strong>{al.callerName} {al.callerPhone ? `(${al.callerPhone})` : ''}</strong>
                        <span>{al.message}</span>
                        <small>
                          {new Date(al.createdAt).toLocaleString()}
                          {al.caretakerPhone ? ` • To: ${al.caretakerName || 'Caretaker'} (${al.caretakerPhone})` : ''}
                          {al.caretakerEmail ? ` • Email: ${al.caretakerEmail} (${al.emailStatus})` : ''}
                          {al.acknowledged ? ' • Acknowledged' : ' • Unread'}
                        </small>
                      </div>
                      {!al.acknowledged && (
                        <button
                          type="button"
                          className="btn-outline"
                          onClick={() => onAcknowledgeAlert?.(al.id)}
                        >
                          Acknowledge
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="empty-inline-card">
                  <p>No emergency alerts triggered yet.</p>
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB 2c: Caretaker QR Portal Management */}
      {section === 'qr' && (
        <QrProfilePanel
          profileId={activeProfileId}
          mode="caretaker"
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
