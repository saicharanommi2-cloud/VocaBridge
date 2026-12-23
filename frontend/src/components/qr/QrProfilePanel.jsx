import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  QrCode,
  Download,
  Printer,
  Share2,
  RefreshCw,
  Copy,
  Check,
  Shield,
  Power,
  MessageSquare,
  Save,
  ImagePlus,
  ExternalLink,
  Volume2,
  CheckCircle2,
  XCircle,
  Clock,
  Send,
  Bell,
} from 'lucide-react';
import {
  fetchQrProfile,
  saveQrProfile,
  regenerateQrCode,
  setQrActiveStatus,
  fetchQrRequests,
  updateQrRequestStatus,
  fetchQrMessages,
  sendOwnerQrMessage,
  subscribeOwnerQrEvents,
} from '../../services/qr';
import { compressImageFile } from '../../services/database';
import { speakMessage } from '../../services/speech';

const PRIVACY_LABELS = [
  { key: 'showName', label: 'Show Name' },
  { key: 'showPhoto', label: 'Show Profile Photo' },
  { key: 'showMethod', label: 'Show Preferred Method' },
  { key: 'showNeeds', label: 'Show Difficulties & Needs' },
  { key: 'showLanguage', label: 'Show Preferred Language' },
  { key: 'showGuide', label: 'Show "How to Communicate With Me"' },
  { key: 'showQuickButtons', label: 'Show Quick Conversation Buttons' },
  { key: 'showEmergency', label: 'Show Emergency Instructions' },
  { key: 'requireApproval', label: 'Require Caretaker Approval Before Chat' },
];

const GUIDE_FIELDS = [
  { key: 'attention', label: 'How to get my attention' },
  { key: 'responseTime', label: 'How much time I need to respond' },
  { key: 'simpleQuestions', label: 'How to ask simple questions' },
  { key: 'preferredMethods', label: 'Preferred communication methods' },
  { key: 'avoid', label: 'Things to avoid while communicating' },
  { key: 'support', label: 'How to support me in difficult situations' },
];

const EXPIRY_OPTIONS = [
  { value: 'never', label: 'Never expires' },
  { value: '24h', label: '24 hours' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
];

export function QrProfilePanel({
  profileId,
  mode = 'user', // 'user' | 'caretaker'
  onNotify,
  onOpenPortalPreview,
}) {
  const [subTab, setSubTab] = useState(mode === 'caretaker' ? 'requests' : 'qr'); // 'qr'|'guide'|'privacy'|'requests'
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [qrData, setQrData] = useState(null); // { qrProfile, shareUrl, qrDataUrl }
  const [draft, setDraft] = useState(null);
  const [expiryChoice, setExpiryChoice] = useState('never');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  // Live requests, activity & chat
  const [requests, setRequests] = useState([]);
  const [activity, setActivity] = useState([]);
  const [activeReqId, setActiveReqId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [replyText, setReplyText] = useState('');
  const seenMessageIdsRef = useRef(new Set());
  const ownRole = mode === 'caretaker' ? 'caretaker' : 'user';

  const handleIncomingMessages = useCallback(
    (incomingList, shouldNotify = true) => {
      if (!Array.isArray(incomingList)) return;
      const newIncoming = [];
      for (const msg of incomingList) {
        if (!seenMessageIdsRef.current.has(msg.id)) {
          seenMessageIdsRef.current.add(msg.id);
          if (shouldNotify && msg.senderRole !== ownRole) {
            newIncoming.push(msg);
          }
        }
      }
      if (newIncoming.length > 0) {
        const latest = newIncoming[newIncoming.length - 1];
        const label = latest.senderRole === 'caretaker' ? 'Caretaker' : 'Visitor';
        onNotify?.(`${label}: ${latest.text}`, 'info');
        speakMessage(latest.text, { language: latest.language || 'en' });
      }
    },
    [ownRole, onNotify]
  );

  const loadAll = useCallback(async () => {
    if (!profileId) return;
    setLoading(true);
    setError('');
    try {
      const [profRes, reqRes] = await Promise.all([
        fetchQrProfile(profileId),
        fetchQrRequests(profileId),
      ]);
      setQrData(profRes);
      setDraft(profRes.qrProfile);
      setRequests(reqRes.requests || []);
      setActivity(reqRes.activity || []);
      if (!activeReqId && reqRes.requests?.length) {
        setActiveReqId(reqRes.requests[0].id);
      }
    } catch (err) {
      setError(err.message || 'Could not load QR communication profile.');
    } finally {
      setLoading(false);
    }
  }, [profileId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    if (!profileId || !activeReqId) return;
    fetchQrMessages(profileId, activeReqId)
      .then((res) => {
        const list = res.messages || [];
        handleIncomingMessages(list, false);
        setMessages(list);
      })
      .catch(() => {});
  }, [profileId, activeReqId, handleIncomingMessages]);

  // Real-time SSE + polling fallback (for serverless deployments) for scans, requests, assistance alerts, & chat messages
  useEffect(() => {
    if (!profileId) return;
    const stopSse = subscribeOwnerQrEvents(profileId, {
      onScan: ({ scanCount }) => {
        setQrData((prev) =>
          prev ? { ...prev, qrProfile: { ...prev.qrProfile, scanCount } } : prev
        );
        onNotify?.('Someone just scanned your QR code!', 'info');
      },
      onRequest: (req) => {
        setRequests((prev) => [req, ...prev.filter((r) => r.id !== req.id)]);
        setActiveReqId((curr) => curr || req.id);
        onNotify?.(`New QR chat request from ${req.visitorName}`, 'info');
      },
      onActivity: (item) => {
        setActivity((prev) => [item, ...prev].slice(0, 60));
      },
      onAssistance: (al) => {
        onNotify?.(`ASSISTANCE REQUEST from ${al.visitorName}: ${al.note}`, 'error');
      },
      onMessage: (msg) => {
        handleIncomingMessages([msg], true);
        setMessages((prev) =>
          msg.requestId === activeReqId && !prev.some((m) => m.id === msg.id)
            ? [...prev, msg]
            : prev
        );
      },
    });

    const pollTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      fetchQrRequests(profileId)
        .then((reqRes) => {
          if (reqRes.requests) {
            setRequests(reqRes.requests);
            if (!activeReqId && reqRes.requests.length) {
              setActiveReqId(reqRes.requests[0].id);
            }
          }
          if (reqRes.activity) setActivity(reqRes.activity);
        })
        .catch(() => {});

      if (activeReqId) {
        fetchQrMessages(profileId, activeReqId)
          .then((res) => {
            const list = res.messages || [];
            handleIncomingMessages(list, true);
            setMessages((prev) => {
              const merged = [...prev];
              for (const m of list) {
                if (!merged.some((x) => x.id === m.id)) merged.push(m);
              }
              return merged.length === prev.length ? prev : merged;
            });
          })
          .catch(() => {});
      }
    }, 3000);

    return () => {
      stopSse();
      clearInterval(pollTimer);
    };
  }, [profileId, activeReqId, onNotify, handleIncomingMessages]);

  const computeExpiryIso = (choice) => {
    if (choice === '24h') return new Date(Date.now() + 24 * 3600 * 1000).toISOString();
    if (choice === '7d') return new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();
    if (choice === '30d') return new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
    return null;
  };

  const handleSaveProfile = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      const expiresAt = expiryChoice === 'keep' ? draft.expiresAt : computeExpiryIso(expiryChoice);
      const res = await saveQrProfile({
        profileId,
        displayName: draft.displayName,
        avatarUrl: draft.avatarUrl,
        preferredMethod: draft.preferredMethod,
        difficulties: draft.difficulties,
        specificNeeds: draft.specificNeeds,
        preferredLanguage: draft.preferredLanguage,
        emergencyInstructions: draft.emergencyInstructions,
        expiresAt,
        commGuide: draft.commGuide,
        privacy: draft.privacy,
        quickButtons: draft.quickButtons,
      });
      setQrData(res);
      setDraft(res.qrProfile);
      onNotify?.('QR Communication Profile saved!', 'success');
    } catch (err) {
      onNotify?.(err.message || 'Could not save QR profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRegenerate = async () => {
    if (!window.confirm('Regenerate QR code? Your old printed/shared QR link will stop working immediately.')) return;
    try {
      const res = await regenerateQrCode(profileId);
      setQrData(res);
      setDraft(res.qrProfile);
      onNotify?.('New secure QR code generated. Old link invalidated.', 'success');
    } catch (err) {
      onNotify?.(err.message || 'Could not regenerate QR.', 'error');
    }
  };

  const handleToggleActive = async () => {
    const next = !qrData?.qrProfile?.isActive;
    try {
      const res = await setQrActiveStatus(profileId, next);
      setQrData((prev) => ({ ...prev, qrProfile: res.qrProfile }));
      setDraft(res.qrProfile);
      onNotify?.(next ? 'Public QR access enabled.' : 'Public QR access disabled immediately.', 'info');
    } catch (err) {
      onNotify?.(err.message || 'Failed to update QR status.', 'error');
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(qrData.shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      onNotify?.('Secure QR link copied!', 'success');
    } catch {
      onNotify?.('Could not copy link.', 'error');
    }
  };

  const handleDownloadQr = () => {
    if (!qrData?.qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrData.qrDataUrl;
    a.download = `vocabridge-qr-${(draft?.displayName || 'profile').replace(/\s+/g, '-').toLowerCase()}.png`;
    a.click();
  };

  const handleShareQr = async () => {
    if (!qrData?.shareUrl) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${draft?.displayName || 'My'} VocaBridge Communication Card`,
          text: 'Scan or open this link to communicate with me easily.',
          url: qrData.shareUrl,
        });
        return;
      } catch {
        // fallback to copy
      }
    }
    handleCopyLink();
  };

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, 260, 0.8);
      setDraft((prev) => ({ ...prev, avatarUrl: dataUrl }));
      onNotify?.('Profile photo ready — click Save Changes.', 'info');
    } catch (err) {
      onNotify?.(err.message || 'Invalid image.', 'error');
    }
  };

  const handleModerateRequest = async (id, status) => {
    try {
      const res = await updateQrRequestStatus(id, status);
      setRequests((prev) => prev.map((r) => (r.id === id ? { ...r, ...res.request } : r)));
      onNotify?.(`Request ${status}.`, 'success');
    } catch (err) {
      onNotify?.(err.message || 'Could not update request.', 'error');
    }
  };

  const handleSendReply = async (e) => {
    e.preventDefault();
    if (!replyText.trim() || !activeReqId) return;
    try {
      const { message } = await sendOwnerQrMessage({
        profileId,
        requestId: activeReqId,
        text: replyText.trim(),
        senderRole: mode === 'caretaker' ? 'caretaker' : 'user',
        language: draft?.preferredLanguage || 'en',
      });
      setMessages((prev) => (prev.some((m) => m.id === message.id) ? prev : [...prev, message]));
      setReplyText('');
    } catch (err) {
      onNotify?.(err.message || 'Could not send message.', 'error');
    }
  };

  if (!profileId) {
    return (
      <section className="panel-card">
        <div className="section-title-row" style={{ marginBottom: 8 }}>
          <QrCode size={22} />
          <h2 className="section-title">Unique QR Communication Profile</h2>
        </div>
        <p className="muted-note">
          Sign in to generate your secure, unique QR code, customize &ldquo;How to Communicate With Me&rdquo;, and chat in real time with new people who scan it.
        </p>
      </section>
    );
  }

  if (loading) {
    return (
      <section className="panel-card">
        <p className="muted-note">Generating your unique QR profile…</p>
      </section>
    );
  }

  if (error || !qrData || !draft) {
    return (
      <section className="panel-card">
        <p className="error-text">{error || 'QR profile unavailable.'}</p>
        <button type="button" className="btn-outline" onClick={loadAll}>Retry</button>
      </section>
    );
  }

  const pendingCount = requests.filter((r) => r.status === 'pending').length;

  return (
    <section className="panel-card qr-panel">
      <div className="panel-header">
        <div className="section-title-row">
          <QrCode size={22} />
          <div>
            <h2 className="section-title">
              {mode === 'caretaker' ? 'QR Portal Management' : 'My Unique QR Communication Card'}
            </h2>
            <p className="muted-note" style={{ margin: 0 }}>
              Scans: <strong>{qrData.qrProfile.scanCount}</strong> • Status:{' '}
              <strong style={{ color: qrData.qrProfile.isActive ? '#15803d' : '#dc2626' }}>
                {qrData.qrProfile.isActive ? 'Active (Public)' : 'Deactivated (Private)'}
              </strong>
              {pendingCount > 0 ? ` • ${pendingCount} pending request(s)` : ''}
            </p>
          </div>
        </div>
        <button
          type="button"
          className={qrData.qrProfile.isActive ? 'btn-outline-danger' : 'sb-btn sb-btn-primary'}
          onClick={handleToggleActive}
        >
          <Power size={15} />
          <span>{qrData.qrProfile.isActive ? 'Disable Public Access' : 'Activate QR'}</span>
        </button>
      </div>

      {/* Sub-tabs */}
      <div className="filter-pills" style={{ marginBottom: 16 }}>
        <button type="button" className={`filter-pill ${subTab === 'qr' ? 'active' : ''}`} onClick={() => setSubTab('qr')}>
          <QrCode size={15} /> QR Code
        </button>
        <button type="button" className={`filter-pill ${subTab === 'guide' ? 'active' : ''}`} onClick={() => setSubTab('guide')}>
          <MessageSquare size={15} /> Profile &amp; Guide
        </button>
        <button type="button" className={`filter-pill ${subTab === 'privacy' ? 'active' : ''}`} onClick={() => setSubTab('privacy')}>
          <Shield size={15} /> Privacy &amp; Expiry
        </button>
        <button type="button" className={`filter-pill ${subTab === 'requests' ? 'active' : ''}`} onClick={() => setSubTab('requests')}>
          <Bell size={15} /> Live Chat &amp; Requests ({requests.length})
        </button>
      </div>

      {/* TAB 1: QR CODE CARD */}
      {subTab === 'qr' && (
        <div className="qr-main-grid">
          <div className="qr-printable-badge">
            <img src={qrData.qrDataUrl} alt="Unique communication QR code" className="qr-image" />
            <strong>{draft.displayName || 'VocaBridge User'}</strong>
            <span>Scan to communicate with me</span>
            <small>Powered by VocaBridge AAC</small>
          </div>

          <div className="qr-actions-col">
            <p className="muted-note" style={{ marginTop: 0 }}>
              Anyone who scans this QR code with their mobile camera opens your secure communication portal — <strong>zero passwords, phone numbers, or private medical records</strong> are exposed.
            </p>
            <div className="qr-link-box">
              <code>{qrData.shareUrl}</code>
              <button type="button" className="btn-outline" onClick={handleCopyLink}>
                {copied ? <Check size={15} /> : <Copy size={15} />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <div className="qr-btn-grid">
              <button type="button" className="sb-btn sb-btn-primary" onClick={handleDownloadQr}>
                <Download size={16} /> Download PNG
              </button>
              <button type="button" className="btn-outline" onClick={() => window.print()}>
                <Printer size={16} /> Print Badge
              </button>
              <button type="button" className="btn-outline" onClick={handleShareQr}>
                <Share2 size={16} /> Share Link
              </button>
              <button
                type="button"
                className="btn-outline"
                onClick={() =>
                  onOpenPortalPreview
                    ? onOpenPortalPreview(qrData.qrProfile.token)
                    : window.open(qrData.shareUrl, '_blank')
                }
              >
                <ExternalLink size={16} /> Open Portal
              </button>
              <button type="button" className="btn-outline-danger" onClick={handleRegenerate}>
                <RefreshCw size={16} /> Regenerate QR
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PROFILE & "HOW TO COMMUNICATE WITH ME" */}
      {subTab === 'guide' && (
        <div className="qr-editor-stack">
          <div className="photo-upload-row">
            <div className="photo-preview">
              {draft.avatarUrl ? (
                <img src={draft.avatarUrl} alt="Profile" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 12 }} />
              ) : (
                <span style={{ fontWeight: 900, fontSize: '1.3rem' }}>{(draft.displayName || 'U')[0]}</span>
              )}
            </div>
            <label className="btn-outline upload-label">
              <ImagePlus size={16} /> Upload Profile Photo
              <input type="file" accept="image/*" hidden onChange={handleAvatarUpload} />
            </label>
          </div>

          <div className="form-grid">
            <div className="setting-group">
              <label className="setting-label">Public Display Name</label>
              <input className="text-input" value={draft.displayName} onChange={(e) => setDraft({ ...draft, displayName: e.target.value })} />
            </div>
            <div className="setting-group">
              <label className="setting-label">Preferred Language</label>
              <select className="text-input" value={draft.preferredLanguage} onChange={(e) => setDraft({ ...draft, preferredLanguage: e.target.value })}>
                <option value="en">English</option>
                <option value="te">Telugu (తెలుగు)</option>
                <option value="hi">Hindi (हिन्दी)</option>
              </select>
            </div>
          </div>

          <div className="setting-group">
            <label className="setting-label">Preferred Communication Method</label>
            <input className="text-input" value={draft.preferredMethod} onChange={(e) => setDraft({ ...draft, preferredMethod: e.target.value })} />
          </div>

          <div className="form-grid">
            <div className="setting-group">
              <label className="setting-label">Communication Difficulties</label>
              <textarea className="text-input" rows={2} value={draft.difficulties} onChange={(e) => setDraft({ ...draft, difficulties: e.target.value })} placeholder="e.g. Non-verbal, uses picture cards" />
            </div>
            <div className="setting-group">
              <label className="setting-label">Specific Needs</label>
              <textarea className="text-input" rows={2} value={draft.specificNeeds} onChange={(e) => setDraft({ ...draft, specificNeeds: e.target.value })} placeholder="e.g. Please speak slowly & face me" />
            </div>
          </div>

          <h3 className="sub-heading" style={{ marginTop: 6 }}>How to Communicate With Me</h3>
          <div className="form-grid">
            {GUIDE_FIELDS.map((f) => (
              <div key={f.key} className="setting-group">
                <label className="setting-label">{f.label}</label>
                <textarea
                  className="text-input"
                  rows={2}
                  value={draft.commGuide?.[f.key] || ''}
                  onChange={(e) =>
                    setDraft({ ...draft, commGuide: { ...draft.commGuide, [f.key]: e.target.value } })
                  }
                />
              </div>
            ))}
          </div>

          <div className="setting-group">
            <label className="setting-label">Public Emergency Instructions (shown only if enabled in Privacy)</label>
            <textarea className="text-input" rows={2} value={draft.emergencyInstructions} onChange={(e) => setDraft({ ...draft, emergencyInstructions: e.target.value })} placeholder="e.g. Please stay calm and press Request Caretaker Assistance." />
          </div>

          <button type="button" className="sb-btn sb-btn-primary" onClick={handleSaveProfile} disabled={saving}>
            <Save size={16} /> {saving ? 'Saving…' : 'Save Profile & Instructions'}
          </button>
        </div>
      )}

      {/* TAB 3: PRIVACY & EXPIRATION */}
      {subTab === 'privacy' && (
        <div className="qr-editor-stack">
          <p className="muted-note" style={{ marginTop: 0 }}>
            Control exactly what a new person can see when they scan your QR code. Passwords, private phone numbers, emails, and medical records are <strong>never</strong> shared publicly.
          </p>
          <div className="qr-privacy-grid">
            {PRIVACY_LABELS.map((item) => (
              <label key={item.key} className="toggle-row compact">
                <strong>{item.label}</strong>
                <input
                  type="checkbox"
                  checked={Boolean(draft.privacy?.[item.key])}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      privacy: { ...draft.privacy, [item.key]: e.target.checked },
                    })
                  }
                />
              </label>
            ))}
          </div>

          <div className="setting-group" style={{ marginTop: 10 }}>
            <label className="setting-label">
              <Clock size={14} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} />
              QR Link Expiration
            </label>
            <select className="text-input" value={expiryChoice} onChange={(e) => setExpiryChoice(e.target.value)}>
              {EXPIRY_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
            {draft.expiresAt && (
              <small className="muted-note">Current expiry: {new Date(draft.expiresAt).toLocaleString()}</small>
            )}
          </div>

          <button type="button" className="sb-btn sb-btn-primary" onClick={handleSaveProfile} disabled={saving}>
            <Save size={16} /> {saving ? 'Saving…' : 'Save Privacy Settings'}
          </button>
        </div>
      )}

      {/* TAB 4: LIVE CHAT, REQUESTS & ACTIVITY */}
      {subTab === 'requests' && (
        <div className="caregiver-split">
          <div>
            <h3 className="sub-heading" style={{ marginBottom: 10 }}>Communication Requests</h3>
            {requests.length ? (
              <div className="vocab-admin-list" style={{ marginBottom: 16 }}>
                {requests.map((r) => (
                  <div
                    key={r.id}
                    className={`vocab-admin-row ${activeReqId === r.id ? 'qr-row-active' : ''}`}
                    style={{ cursor: 'pointer', flexWrap: 'wrap' }}
                    onClick={() => setActiveReqId(r.id)}
                  >
                    <div className="vocab-row-info">
                      <strong>{r.visitorName} ({r.status})</strong>
                      {r.visitorNote && <span>{r.visitorNote}</span>}
                      <small>{new Date(r.createdAt).toLocaleString()}</small>
                    </div>
                    {r.status === 'pending' && (
                      <div className="vocab-row-actions">
                        <button type="button" className="btn-outline" onClick={(e) => { e.stopPropagation(); handleModerateRequest(r.id, 'approved'); }}>
                          <CheckCircle2 size={15} /> Approve
                        </button>
                        <button type="button" className="btn-outline-danger" onClick={(e) => { e.stopPropagation(); handleModerateRequest(r.id, 'rejected'); }}>
                          <XCircle size={15} /> Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="muted-note">No QR scan requests yet. Share or scan your QR code to start a live chat.</p>
            )}

            <h3 className="sub-heading" style={{ marginBottom: 8 }}>Activity History</h3>
            <div className="vocab-admin-list">
              {activity.slice(0, 12).map((a) => (
                <div key={a.id} className="vocab-admin-row">
                  <div className="vocab-row-info">
                    <strong>{a.eventType.toUpperCase()}</strong>
                    <span>{a.summary}</span>
                    <small>{new Date(a.createdAt).toLocaleString()}</small>
                  </div>
                </div>
              ))}
              {!activity.length && <p className="muted-note">No QR activity recorded yet.</p>}
            </div>
          </div>

          <div className="qr-chat-box">
            <h3 className="sub-heading" style={{ marginBottom: 10 }}>Real-Time Conversation</h3>
            {activeReqId ? (
              <>
                <div className="qr-chat-messages">
                  {messages.map((m) => (
                    <div key={m.id} className={`qr-msg qr-msg-${m.senderRole}`}>
                      <div className="qr-msg-meta">
                        <strong>{m.senderName}</strong>
                        <button
                          type="button"
                          className="qr-speak-mini"
                          onClick={() => speakMessage(m.text, { language: m.language || 'en' })}
                          aria-label="Speak message"
                        >
                          <Volume2 size={14} />
                        </button>
                      </div>
                      <p>{m.text}</p>
                    </div>
                  ))}
                  {!messages.length && <p className="muted-note">No messages in this conversation yet.</p>}
                </div>
                <form className="qr-chat-input-row" onSubmit={handleSendReply}>
                  <input
                    className="text-input"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Type reply (speaks live to visitor)…"
                  />
                  <button type="submit" className="sb-btn sb-btn-primary">
                    <Send size={16} /> Send
                  </button>
                </form>
              </>
            ) : (
              <p className="muted-note">Select a request on the left to chat in real time.</p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
