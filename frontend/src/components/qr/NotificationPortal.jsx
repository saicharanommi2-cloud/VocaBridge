import React, { useState, useEffect, useRef } from 'react';
import {
  Bell,
  X,
  QrCode,
  MessageSquare,
  Send,
  Volume2,
  CheckCircle2,
  XCircle,
  Clock,
  UserCheck,
  Mic,
  MicOff,
} from 'lucide-react';
import { speakMessage } from '../../services/speech';

const QUICK_REPLIES = [
  'Yes, please.',
  'Please wait a moment.',
  'I need help.',
  'Thank you.',
];

export function NotificationPortal({
  open,
  onClose,
  notifications = [],
  requests = [],
  activeReqId,
  onSelectRequest,
  messages = [],
  onSendReply,
  onModerateRequest,
  onClearNotifications,
  language = 'en',
}) {
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const [sttError, setSttError] = useState('');
  const msgEndRef = useRef(null);
  const recognitionRef = useRef(null);

  useEffect(() => {
    return () => {
      try { recognitionRef.current?.stop(); } catch {}
    };
  }, []);

  const speechLang = language === 'te' ? 'te-IN' : language === 'hi' ? 'hi-IN' : 'en-US';
  const sttSupported =
    typeof window !== 'undefined' &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);

  const toggleSpeechToText = () => {
    setSttError('');
    if (listening) {
      try { recognitionRef.current?.stop(); } catch {}
      setListening(false);
      return;
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      setSttError('Speech-to-text is not supported in this browser.');
      return;
    }
    try {
      const rec = new SR();
      rec.lang = speechLang;
      rec.interimResults = true;
      rec.continuous = false;
      const base = replyText.trim();
      rec.onresult = (event) => {
        let transcript = '';
        for (let i = 0; i < event.results.length; i += 1) {
          transcript += event.results[i][0]?.transcript || '';
        }
        const combined = base ? `${base} ${transcript.trim()}` : transcript.trim();
        setReplyText(combined);
      };
      rec.onerror = (ev) => {
        setSttError(ev.error === 'not-allowed' ? 'Microphone permission denied.' : 'Could not capture voice.');
        setListening(false);
      };
      rec.onend = () => {
        setListening(false);
      };
      recognitionRef.current = rec;
      rec.start();
      setListening(true);
    } catch {
      setSttError('Could not start speech-to-text.');
      setListening(false);
    }
  };

  useEffect(() => {
    if (open) {
      msgEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open, messages]);

  if (!open) return null;

  const activeReq = requests.find((r) => r.id === activeReqId) || requests[0] || null;

  const handleSend = async (textToSend) => {
    const clean = String(textToSend ?? replyText).trim();
    if (!clean || !activeReq) return;
    setSending(true);
    try {
      await onSendReply?.(activeReq.id, clean);
      if (!textToSend) setReplyText('');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="vb-modal-backdrop"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.45)',
        zIndex: 1200,
        display: 'flex',
        justifyContent: 'flex-end',
      }}
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Notification Portal"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 'min(460px, 100vw)',
          height: '100%',
          background: 'var(--surface, #ffffff)',
          color: 'var(--text, #0f172a)',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '-8px 0 32px rgba(15, 23, 42, 0.18)',
        }}
      >
        <div
          style={{
            padding: '14px 18px',
            borderBottom: '1px solid var(--border, #e2e8f0)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Bell size={20} style={{ color: '#0d9488' }} />
            <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Notification Portal</h2>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {notifications.length > 0 && (
              <button
                type="button"
                className="btn-outline"
                style={{ padding: '4px 10px', fontSize: '0.82rem' }}
                onClick={onClearNotifications}
              >
                Clear
              </button>
            )}
            <button
              type="button"
              className="btn-outline"
              style={{ padding: '6px' }}
              onClick={onClose}
              aria-label="Close Notification Portal"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Recent QR Scan & Message Alerts */}
          <section>
            <h3 style={{ margin: '0 0 8px', fontSize: '0.92rem', color: 'var(--muted, #475569)' }}>
              Recent Activity &amp; Alerts
            </h3>
            {notifications.length === 0 ? (
              <p className="muted-note" style={{ margin: 0 }}>
                No new alerts yet. When someone scans your QR code or your caretaker sends a message, it will appear here.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {notifications.slice(0, 8).map((n) => (
                  <div
                    key={n.id}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 10,
                      border: '1px solid var(--border, #e2e8f0)',
                      background: n.type === 'scan' ? '#f0fdfa' : n.type === 'caretaker' ? '#eff6ff' : '#fefce8',
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 10,
                    }}
                  >
                    {n.type === 'scan' ? (
                      <QrCode size={18} style={{ color: '#0d9488', flexShrink: 0, marginTop: 2 }} />
                    ) : n.type === 'caretaker' ? (
                      <UserCheck size={18} style={{ color: '#2563eb', flexShrink: 0, marginTop: 2 }} />
                    ) : (
                      <MessageSquare size={18} style={{ color: '#ca8a04', flexShrink: 0, marginTop: 2 }} />
                    )}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{n.title}</div>
                      {n.body && <div style={{ fontSize: '0.86rem', marginTop: 2 }}>{n.body}</div>}
                      <div style={{ fontSize: '0.75rem', opacity: 0.7, marginTop: 3 }}>
                        {new Date(n.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Communication Requests & Two-Way Chat */}
          <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h3 style={{ margin: 0, fontSize: '0.92rem', color: 'var(--muted, #475569)' }}>
              Communication Threads ({requests.length})
            </h3>

            {requests.length === 0 ? (
              <p className="muted-note" style={{ margin: 0 }}>
                No communication requests yet.
              </p>
            ) : (
              <>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {requests.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      className={activeReq?.id === r.id ? 'btn-primary' : 'btn-outline'}
                      style={{ padding: '6px 10px', fontSize: '0.84rem' }}
                      onClick={() => onSelectRequest?.(r.id)}
                    >
                      {r.visitorName || 'Visitor'} ({r.status})
                    </button>
                  ))}
                </div>

                {activeReq && (
                  <div
                    style={{
                      border: '1px solid var(--border, #e2e8f0)',
                      borderRadius: 12,
                      padding: 12,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <div>
                        <strong>{activeReq.visitorName || 'Visitor'}</strong>
                        {activeReq.visitorNote && (
                          <div className="muted-note" style={{ margin: 0 }}>{activeReq.visitorNote}</div>
                        )}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        {activeReq.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              className="btn-primary"
                              style={{ padding: '4px 10px', fontSize: '0.8rem' }}
                              onClick={() => onModerateRequest?.(activeReq.id, 'approved')}
                            >
                              <CheckCircle2 size={14} /> Approve
                            </button>
                            <button
                              type="button"
                              className="btn-outline"
                              style={{ padding: '4px 10px', fontSize: '0.8rem' }}
                              onClick={() => onModerateRequest?.(activeReq.id, 'declined')}
                            >
                              <XCircle size={14} /> Decline
                            </button>
                          </>
                        )}
                        {activeReq.status === 'approved' && (
                          <span style={{ fontSize: '0.8rem', color: '#0d9488', fontWeight: 600 }}>
                            <CheckCircle2 size={14} style={{ verticalAlign: 'text-bottom' }} /> Active
                          </span>
                        )}
                        {activeReq.status === 'declined' && (
                          <span style={{ fontSize: '0.8rem', color: '#dc2626', fontWeight: 600 }}>
                            <Clock size={14} style={{ verticalAlign: 'text-bottom' }} /> Declined
                          </span>
                        )}
                      </div>
                    </div>

                    <div
                      style={{
                        maxHeight: 240,
                        overflowY: 'auto',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                        padding: '8px',
                        background: 'var(--bg-soft, #f8fafc)',
                        borderRadius: 8,
                      }}
                    >
                      {messages.length === 0 ? (
                        <p className="muted-note" style={{ margin: 0 }}>No messages in this thread yet.</p>
                      ) : (
                        messages.map((m) => (
                          <div
                            key={m.id}
                            style={{
                              alignSelf: m.senderRole === 'user' ? 'flex-end' : 'flex-start',
                              maxWidth: '85%',
                              padding: '8px 10px',
                              borderRadius: 10,
                              background:
                                m.senderRole === 'user'
                                  ? '#0d9488'
                                  : m.senderRole === 'caretaker'
                                  ? '#dbeafe'
                                  : '#ffffff',
                              color: m.senderRole === 'user' ? '#ffffff' : '#0f172a',
                              border: m.senderRole === 'user' ? 'none' : '1px solid #cbd5e1',
                            }}
                          >
                            <div style={{ fontSize: '0.72rem', fontWeight: 700, opacity: 0.8, marginBottom: 2 }}>
                              {m.senderRole === 'user'
                                ? 'You'
                                : m.senderRole === 'caretaker'
                                ? 'Caretaker'
                                : 'Visitor'}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span>{m.text}</span>
                              <button
                                type="button"
                                onClick={() => speakMessage(m.text, { language: m.language || language })}
                                aria-label="Speak message"
                                style={{
                                  background: 'transparent',
                                  border: 'none',
                                  cursor: 'pointer',
                                  color: 'inherit',
                                  padding: 2,
                                }}
                              >
                                <Volume2 size={14} />
                              </button>
                            </div>
                          </div>
                        ))
                      )}
                      <div ref={msgEndRef} />
                    </div>

                    {/* Quick one-tap replies for AAC user */}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {QUICK_REPLIES.map((qr) => (
                        <button
                          key={qr}
                          type="button"
                          className="btn-outline"
                          style={{ padding: '4px 9px', fontSize: '0.8rem' }}
                          disabled={sending}
                          onClick={() => handleSend(qr)}
                        >
                          {qr}
                        </button>
                      ))}
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        handleSend();
                      }}
                      style={{ display: 'flex', gap: 8 }}
                    >
                      <input
                        className="text-input"
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder={listening ? 'Listening… speak now' : 'Type or speak your reply…'}
                      />
                      {sttSupported && (
                        <button
                          type="button"
                          className={listening ? 'btn-primary' : 'btn-outline'}
                          onClick={toggleSpeechToText}
                          title={listening ? 'Stop voice input' : 'Speak reply (Speech-to-Text)'}
                          aria-label={listening ? 'Stop voice input' : 'Speak reply'}
                          style={listening ? { background: '#dc2626', borderColor: '#dc2626' } : undefined}
                        >
                          {listening ? <MicOff size={16} /> : <Mic size={16} />}
                        </button>
                      )}
                      <button
                        type="submit"
                        className="btn-primary"
                        disabled={sending || !replyText.trim()}
                        aria-label="Send reply"
                      >
                        <Send size={16} />
                      </button>
                    </form>
                    {sttError && (
                      <div className="muted-note" style={{ color: '#dc2626', fontSize: '0.8rem' }}>
                        {sttError}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}
