import React, { useState, useEffect, useRef } from 'react';
import {
  Volume2,
  Send,
  AlertTriangle,
  MessageSquare,
  ShieldCheck,
  Globe,
  HelpCircle,
  Bell,
  ArrowLeft,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import {
  fetchPublicQrProfile,
  submitPublicQrRequest,
  requestPublicQrAssistance,
  fetchPublicQrMessages,
  sendPublicQrMessage,
  sendPublicQuickTap,
  subscribePublicQrStream,
} from '../services/qr';
import { speakMessage } from '../services/speech';
import { requestBrowserLocation } from '../services/emergency';

const FALLBACK_QUICK_BUTTONS = [
  { id: 'qb_hello', text: 'Hello!' },
  { id: 'qb_help', text: 'I need help.' },
  { id: 'qb_water', text: 'I want water.' },
  { id: 'qb_hungry', text: 'I am hungry.' },
  { id: 'qb_unwell', text: 'I am not feeling well.' },
  { id: 'qb_wait', text: 'Please wait.' },
  { id: 'qb_washroom', text: 'I need to go to the washroom.' },
  { id: 'qb_thanks', text: 'Thank you.' },
  { id: 'qb_yes', text: 'Yes.' },
  { id: 'qb_no', text: 'No.' },
];

const GUIDE_LABELS = {
  attention: 'How to get attention',
  responseTime: 'Time needed to respond',
  simpleQuestions: 'How to ask simple questions',
  preferredMethods: 'Preferred communication methods',
  avoid: 'Things to avoid',
  support: 'How to support in difficult situations',
};

const DEFAULT_COMM_GUIDE_FALLBACK = {
  attention: 'Gently tap my shoulder or wave in front of me before speaking.',
  responseTime: 'Please wait 5–10 seconds for me to respond.',
  simpleQuestions: 'Ask one short yes/no or simple question at a time.',
  preferredMethods: 'I use picture buttons, short typed messages, and text-to-speech.',
  avoid: 'Avoid speaking loudly, rushing me, or finishing my sentences.',
  support: 'Stay calm, show this screen, and notify my caretaker if I seem distressed.',
};

function decodeQrFallbackFromUrl() {
  try {
    const hash = window.location.hash || '';
    const hashMatch = hash.match(/d=([A-Za-z0-9_-]+)/);
    const searchParams = new URLSearchParams(window.location.search || '');
    const raw = (hashMatch && hashMatch[1]) || searchParams.get('d');
    if (!raw) return null;
    const base64 = raw.replace(/-/g, '+').replace(/_/g, '/');
    const pad = base64.length % 4 ? '='.repeat(4 - (base64.length % 4)) : '';
    const binary = atob(base64 + pad);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json);
    if (!parsed || typeof parsed !== 'object') return null;

    // Support both compact format (n, m, d, s, l, e) and full format
    if ('n' in parsed || 'l' in parsed) {
      return {
        displayName: parsed.n || 'VocaBridge User',
        avatarUrl: '',
        preferredMethod: parsed.m || '',
        difficulties: parsed.d || '',
        specificNeeds: parsed.s || '',
        preferredLanguage: parsed.l || 'en',
        commGuide: parsed.sg !== 0 ? DEFAULT_COMM_GUIDE_FALLBACK : null,
        quickButtons: parsed.sq !== 0 ? FALLBACK_QUICK_BUTTONS : [],
        emergencyInstructions: parsed.e || '',
        bloodGroup: parsed.bg || '',
        allergies: parsed.al || '',
        medicalNotes: parsed.mn || '',
        requireApproval: false,
        showEmergency: parsed.se !== 0,
        expiresAt: null,
      };
    }
    return parsed;
  } catch {
    return null;
  }
}

export function QrPublicPortal({ token, onExit }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [profile, setProfile] = useState(null);

  const [spokenBanner, setSpokenBanner] = useState('');
  const [ttsDraft, setTtsDraft] = useState('');

  // Live two-way chat session
  const [visitorName, setVisitorName] = useState('');
  const [visitorNote, setVisitorNote] = useState('');
  const [sessionToken, setSessionToken] = useState(() => {
    try { return sessionStorage.getItem(`vb_qr_sess_${token}`) || ''; } catch { return ''; }
  });
  const [reqStatus, setReqStatus] = useState('');
  const [messages, setMessages] = useState([]);
  const [chatText, setChatText] = useState('');
  const [assistMsg, setAssistMsg] = useState('');
  const [assistBusy, setAssistBusy] = useState(false);
  const [chatBusy, setChatBusy] = useState(false);
  const msgEndRef = useRef(null);
  const seenMsgIdsRef = useRef(new Set());

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    fetchPublicQrProfile(token)
      .then((res) => {
        if (!active) return;
        setProfile(res.profile);
      })
      .catch((err) => {
        if (!active) return;
        const fallback = decodeQrFallbackFromUrl();
        if (fallback) {
          setProfile(fallback);
        } else {
          setError(err.message || 'This QR code is invalid or unavailable.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [token]);

  useEffect(() => {
    if (!sessionToken || !token) return;
    fetchPublicQrMessages(token, sessionToken)
      .then((res) => {
        setReqStatus(res.status);
        const list = res.messages || [];
        for (const m of list) seenMsgIdsRef.current.add(m.id);
        setMessages(list);
      })
      .catch(() => {
        setSessionToken('');
      });

    const stopSse = subscribePublicQrStream(token, sessionToken, {
      onStatus: (s) => setReqStatus(s.status),
      onMessage: (msg) => {
        const isNew = !seenMsgIdsRef.current.has(msg.id);
        seenMsgIdsRef.current.add(msg.id);
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        if (isNew && msg.senderRole !== 'visitor') {
          speakMessage(msg.text, { language: msg.language || 'en' });
        }
      },
    });

    const pollTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      fetchPublicQrMessages(token, sessionToken)
        .then((res) => {
          if (res.status) setReqStatus(res.status);
          const list = res.messages || [];
          const newNonVisitor = [];
          for (const m of list) {
            if (!seenMsgIdsRef.current.has(m.id)) {
              seenMsgIdsRef.current.add(m.id);
              if (m.senderRole !== 'visitor') newNonVisitor.push(m);
            }
          }
          if (newNonVisitor.length > 0) {
            const latest = newNonVisitor[newNonVisitor.length - 1];
            speakMessage(latest.text, { language: latest.language || 'en' });
          }
          setMessages((prev) => {
            const merged = [...prev];
            for (const m of list) {
              if (!merged.some((x) => x.id === m.id)) merged.push(m);
            }
            return merged.length === prev.length ? prev : merged;
          });
        })
        .catch(() => {});
    }, 3000);

    return () => {
      stopSse();
      clearInterval(pollTimer);
    };
  }, [token, sessionToken]);

  useEffect(() => {
    msgEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const lang = profile?.preferredLanguage || 'en';
  const langLabel = lang === 'te' ? 'Telugu (తెలుగు)' : lang === 'hi' ? 'Hindi (हिन्दी)' : 'English';
  const quickButtons = profile?.quickButtons?.length ? profile.quickButtons : FALLBACK_QUICK_BUTTONS;

  const speakAndShow = (text) => {
    setSpokenBanner(text);
    speakMessage(text, { language: lang });
  };

  const handleStartChat = async (e) => {
    e.preventDefault();
    if (!visitorName.trim()) return;
    setChatBusy(true);
    try {
      const res = await submitPublicQrRequest(token, {
        visitorName: visitorName.trim(),
        visitorNote: visitorNote.trim(),
      });
      setSessionToken(res.sessionToken);
      setReqStatus(res.request.status);
      try { sessionStorage.setItem(`vb_qr_sess_${token}`, res.sessionToken); } catch {}
    } catch (err) {
      setAssistMsg(err.message || 'Could not start chat.');
    } finally {
      setChatBusy(false);
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    const clean = chatText.trim();
    if (!clean || !sessionToken) return;
    setChatText('');
    try {
      const { message } = await sendPublicQrMessage(token, {
        sessionToken,
        text: clean,
        language: lang,
      });
      setMessages((prev) => (prev.some((m) => m.id === message.id) ? prev : [...prev, message]));
    } catch (err) {
      setAssistMsg(err.message || 'Could not send message.');
    }
  };

  const handleQuickButton = async (btnText) => {
    speakAndShow(btnText);
    try {
      const res = await sendPublicQuickTap(token, {
        sessionToken,
        text: btnText,
        language: lang,
        visitorName: visitorName.trim() || 'QR Visitor',
      });
      if (res?.sessionToken && res.sessionToken !== sessionToken) {
        setSessionToken(res.sessionToken);
        setReqStatus(res.status || 'approved');
        try { sessionStorage.setItem(`vb_qr_sess_${token}`, res.sessionToken); } catch {}
      }
      if (res?.message) {
        seenMsgIdsRef.current.add(res.message.id);
        setMessages((prev) => (prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]));
      }
    } catch {
      // already spoken locally
    }
  };

  const handleRequestAssistance = async () => {
    setAssistBusy(true);
    setAssistMsg('');
    try {
      const shareGps = window.confirm('Share your current GPS location with the caretaker for faster assistance?');
      const loc = shareGps ? await requestBrowserLocation(4500) : null;
      const res = await requestPublicQrAssistance(token, {
        visitorName: visitorName.trim() || 'QR Portal Visitor',
        note: visitorNote.trim() || 'Assistance requested via QR communication portal.',
        locationLat: loc?.lat ?? null,
        locationLng: loc?.lng ?? null,
      });
      setAssistMsg(res.message || 'Caretaker notified.');
    } catch (err) {
      setAssistMsg(err.message || 'Could not notify caretaker.');
    } finally {
      setAssistBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="qr-portal-shell">
        <div className="panel-card" style={{ textAlign: 'center', padding: 36 }}>
          <img src="/icon.svg" alt="VocaBridge" className="loading-logo" style={{ marginBottom: 12 }} />
          <p>Loading communication profile…</p>
        </div>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="qr-portal-shell">
        <div className="panel-card" style={{ textAlign: 'center', padding: 36 }}>
          <AlertTriangle size={40} style={{ color: '#dc2626', marginBottom: 10 }} />
          <h1>QR Profile Unavailable</h1>
          <p className="muted-note">{error || 'This link may have expired or been deactivated.'}</p>
          {onExit && (
            <button type="button" className="btn-outline" onClick={onExit}>
              <ArrowLeft size={16} /> Back to VocaBridge
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="qr-portal-shell">
      <header className="qr-portal-header">
        <div className="qr-portal-identity">
          {profile.avatarUrl ? (
            <img src={profile.avatarUrl} alt={profile.displayName} className="qr-portal-avatar" />
          ) : (
            <div className="qr-portal-avatar-fallback">{(profile.displayName || 'U')[0]}</div>
          )}
          <div>
            <h1>{profile.displayName}</h1>
            <p>
              <Globe size={14} style={{ verticalAlign: 'text-bottom', marginRight: 4 }} />
              {langLabel}
              {profile.preferredMethod ? ` • ${profile.preferredMethod}` : ''}
            </p>
          </div>
        </div>
        {onExit && (
          <button type="button" className="btn-outline" onClick={onExit}>
            <ArrowLeft size={16} /> Home
          </button>
        )}
      </header>

      <div className="qr-privacy-banner">
        <ShieldCheck size={16} />
        <span>Safe public communication portal — private contacts &amp; medical records stay hidden.</span>
      </div>

      {/* Live spoken banner */}
      {spokenBanner && (
        <div className="qr-spoken-banner" aria-live="polite">
          <Volume2 size={24} />
          <strong>{spokenBanner}</strong>
        </div>
      )}

      {/* Difficulties & Needs */}
      {(profile.difficulties || profile.specificNeeds) && (
        <section className="panel-card">
          <h2 className="section-title" style={{ marginBottom: 8 }}>Communication Needs</h2>
          {profile.difficulties && <p style={{ margin: '0 0 6px' }}><strong>Difficulties:</strong> {profile.difficulties}</p>}
          {profile.specificNeeds && <p style={{ margin: 0 }}><strong>Specific Needs:</strong> {profile.specificNeeds}</p>}
        </section>
      )}

      {/* How to Communicate With Me */}
      {profile.commGuide && (
        <section className="panel-card">
          <div className="section-title-row" style={{ marginBottom: 12 }}>
            <HelpCircle size={20} />
            <h2 className="section-title">How to Communicate With Me</h2>
          </div>
          <div className="qr-guide-grid">
            {Object.entries(GUIDE_LABELS).map(([key, label]) =>
              profile.commGuide[key] ? (
                <div key={key} className="qr-guide-item">
                  <strong>{label}</strong>
                  <p>{profile.commGuide[key]}</p>
                </div>
              ) : null
            )}
          </div>
        </section>
      )}

      {/* Emergency Instructions + Caretaker Assistance */}
      {profile.showEmergency && (
        <section className="panel-card qr-emergency-box">
          <div className="section-title-row" style={{ marginBottom: 8 }}>
            <AlertTriangle size={20} style={{ color: '#dc2626' }} />
            <h2 className="section-title" style={{ color: '#991b1b' }}>Need Caretaker Assistance?</h2>
          </div>
          {profile.emergencyInstructions && <p style={{ marginTop: 0 }}>{profile.emergencyInstructions}</p>}
          {(profile.bloodGroup || profile.allergies || profile.medicalNotes) && (
            <div
              className="sos-medical-card"
              style={{
                background: '#fff',
                border: '1px solid #fecaca',
                borderRadius: 10,
                padding: '10px 14px',
                marginBottom: 12,
              }}
            >
              <strong style={{ display: 'block', color: '#991b1b', marginBottom: 4 }}>
                SOS Medical Info Card
              </strong>
              {profile.bloodGroup && (
                <div><strong>Blood Group:</strong> {profile.bloodGroup}</div>
              )}
              {profile.allergies && (
                <div><strong>Allergies:</strong> {profile.allergies}</div>
              )}
              {profile.medicalNotes && (
                <div><strong>Medical Notes:</strong> {profile.medicalNotes}</div>
              )}
            </div>
          )}
          <button
            type="button"
            className="sb-btn sb-btn-danger btn-lg"
            onClick={handleRequestAssistance}
            disabled={assistBusy}
          >
            <Bell size={20} />
            <span>{assistBusy ? 'Notifying Caretaker…' : 'Request Caretaker Assistance'}</span>
          </button>
          {assistMsg && <p className="qr-assist-status"><CheckCircle2 size={16} /> {assistMsg}</p>}
        </section>
      )}

      {/* Quick Conversation Buttons (10 required buttons) */}
      <section className="panel-card">
        <h2 className="section-title" style={{ marginBottom: 12 }}>Quick Conversation Buttons</h2>
        <div className="qr-quick-grid">
          {quickButtons.map((b) => (
            <button
              key={b.id || b.text}
              type="button"
              className="qr-quick-btn"
              onClick={() => handleQuickButton(b.text)}
            >
              <span>{b.text}</span>
              <Volume2 size={18} />
            </button>
          ))}
        </div>
      </section>

      {/* Type & Speak for the New Person */}
      <section className="panel-card">
        <h2 className="section-title" style={{ marginBottom: 10 }}>Speak a Message (Text-to-Speech)</h2>
        <div className="qr-chat-input-row">
          <input
            className="text-input"
            value={ttsDraft}
            onChange={(e) => setTtsDraft(e.target.value)}
            placeholder="Type your message so they can hear & read it…"
          />
          <button
            type="button"
            className="sb-btn sb-btn-primary"
            disabled={!ttsDraft.trim()}
            onClick={() => speakAndShow(ttsDraft.trim())}
          >
            <Volume2 size={18} /> Speak
          </button>
        </div>
      </section>

      {/* Live Two-Way Text Communication */}
      <section className="panel-card">
        <div className="section-title-row" style={{ marginBottom: 12 }}>
          <MessageSquare size={20} />
          <h2 className="section-title">Live Two-Way Chat</h2>
        </div>

        {!sessionToken ? (
          <form className="qr-editor-stack" onSubmit={handleStartChat}>
            <div className="form-grid">
              <input
                className="text-input"
                value={visitorName}
                onChange={(e) => setVisitorName(e.target.value)}
                placeholder="Your name *"
                required
              />
              <input
                className="text-input"
                value={visitorNote}
                onChange={(e) => setVisitorNote(e.target.value)}
                placeholder="Optional note (e.g. Store helper)"
              />
            </div>
            <button type="submit" className="sb-btn sb-btn-primary" disabled={chatBusy}>
              <MessageSquare size={18} />
              <span>{chatBusy ? 'Connecting…' : 'Start Live Conversation'}</span>
            </button>
          </form>
        ) : reqStatus === 'pending' ? (
          <div className="empty-inline-card">
            <Clock size={22} />
            <p>Waiting for caretaker approval to start chatting…</p>
          </div>
        ) : reqStatus === 'rejected' ? (
          <div className="auth-alert is-error">This communication request was declined by the caretaker.</div>
        ) : (
          <>
            <div className="qr-chat-messages">
              {messages.map((m) => (
                <div key={m.id} className={`qr-msg qr-msg-${m.senderRole}`}>
                  <div className="qr-msg-meta">
                    <strong>{m.senderName}</strong>
                    <button
                      type="button"
                      className="qr-speak-mini"
                      onClick={() => speakMessage(m.text, { language: m.language || lang })}
                      aria-label="Speak message"
                    >
                      <Volume2 size={14} />
                    </button>
                  </div>
                  <p>{m.text}</p>
                </div>
              ))}
              {!messages.length && <p className="muted-note">Say hello to start chatting in real time!</p>}
              <div ref={msgEndRef} />
            </div>
            <form className="qr-chat-input-row" onSubmit={handleSendMessage}>
              <input
                className="text-input"
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Type a message…"
              />
              <button type="submit" className="sb-btn sb-btn-primary" disabled={!chatText.trim()}>
                <Send size={16} /> Send
              </button>
            </form>
          </>
        )}
      </section>
    </div>
  );
}
