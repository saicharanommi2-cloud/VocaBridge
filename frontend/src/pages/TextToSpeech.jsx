import React, { useState, useMemo, useEffect } from 'react';
import { Volume2, Maximize2, Trash2, CheckCircle2, XCircle, HelpCircle, Clock, History, MessageSquare, Sparkles } from 'lucide-react';
import { getText } from '../data/translations';
import { getPredictions } from '../services/predictor';
import { getAiStatus, expandPhraseWithAi, generateSmartReplies } from '../services/ai';

const STARTERS = {
  en: ['I need ', 'Please give me ', 'Where is ', 'Thank you for ', 'Can you help me ', 'I am feeling '],
  te: ['నాకు కావాలి ', 'దయచేసి ఇవ్వండి ', 'ఎక్కడ ఉంది ', 'ధన్యవాదాలు ', 'సహాయం చేస్తారా ', 'నాకు అనిపిస్తోంది '],
  hi: ['मुझे चाहिए ', 'कृपया मुझे दें ', 'कहाँ है ', 'धन्यवाद ', 'क्या आप मदद करेंगे ', 'मुझे लग रहा है '],
};

export function TextToSpeech({
  settings,
  history,
  onSpeakText,
  onShowBigText,
  onClearHistory,
}) {
  const [draft, setDraft] = useState('');
  const [aiStatus, setAiStatus] = useState({ configured: false, model: '' });
  const [aiBusy, setAiBusy] = useState(false);
  const [aiSuggestions, setAiSuggestions] = useState([]);
  const [aiError, setAiError] = useState('');
  const [listenerText, setListenerText] = useState('');
  const [replyBusy, setReplyBusy] = useState(false);
  const [smartReplies, setSmartReplies] = useState([]);
  const { language } = settings;

  useEffect(() => {
    getAiStatus().then(setAiStatus);
  }, []);

  const handleAiExpand = async () => {
    const clean = draft.trim();
    if (!clean || aiBusy) return;
    setAiBusy(true);
    setAiError('');
    try {
      const res = await expandPhraseWithAi(clean, language);
      setAiSuggestions(res.suggestions || []);
    } catch (err) {
      setAiError(err.message || 'AI expansion unavailable.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleAiReplies = async (e) => {
    e.preventDefault();
    const clean = listenerText.trim();
    if (!clean || replyBusy) return;
    setReplyBusy(true);
    setAiError('');
    try {
      const res = await generateSmartReplies(clean, language);
      setSmartReplies(res.replies || []);
    } catch (err) {
      setAiError(err.message || 'Smart replies unavailable.');
    } finally {
      setReplyBusy(false);
    }
  };

  const predictions = useMemo(
    () => getPredictions(draft, language, history, 6),
    [draft, language, history]
  );

  const applyPrediction = (word) => {
    setDraft((prev) => {
      if (!prev || prev.endsWith(' ')) return `${prev}${word} `;
      const parts = prev.split(/\s+/);
      parts[parts.length - 1] = word;
      return `${parts.join(' ')} `;
    });
  };

  const typingAlertText =
    language === 'te'
      ? 'దయచేసి ఆగండి, నేను టైప్ చేస్తున్నాను.'
      : language === 'hi'
      ? 'कृपया रुकिए, मैं अपना संदेश टाइप कर रहा हूँ।'
      : 'Please hold on, I am typing my message.';

  const quickReplies = [
    {
      label: getText(language, 'yes'),
      text: language === 'te' ? 'అవును.' : language === 'hi' ? 'हाँ।' : 'Yes.',
      Icon: CheckCircle2,
      tone: 'yes',
    },
    {
      label: getText(language, 'no'),
      text: language === 'te' ? 'కాదు.' : language === 'hi' ? 'नहीं।' : 'No.',
      Icon: XCircle,
      tone: 'no',
    },
    {
      label: getText(language, 'maybe'),
      text: language === 'te' ? 'బహుశా.' : language === 'hi' ? 'शायद।' : 'Maybe.',
      Icon: HelpCircle,
      tone: 'maybe',
    },
    {
      label: getText(language, 'wait'),
      text: language === 'te' ? 'దయచేసి ఆగండి.' : language === 'hi' ? 'कृपया रुकिए।' : 'Please wait.',
      Icon: Clock,
      tone: 'wait',
    },
  ];

  const handleSpeak = () => {
    const clean = draft.trim();
    if (!clean) return;
    onSpeakText(clean, { icon: 'message' });
  };

  return (
    <div className="page-stack">
      <div className="hero-compact">
        <div>
          <h1 className="page-title">{getText(language, 'typeTitle')}</h1>
          <p className="page-subtitle">{getText(language, 'typeSub')}</p>
        </div>
      </div>

      {/* Instant Yes / No / Maybe / Wait */}
      <section className="quick-reply-grid" aria-label={getText(language, 'quickReplies')}>
        {quickReplies.map(({ label, text, Icon, tone }) => (
          <button
            key={tone}
            type="button"
            className={`reply-btn reply-${tone} scannable`}
            onClick={() => onSpeakText(text, { icon: tone === 'wait' ? 'wait' : tone })}
            data-scan-label={label}
          >
            <Icon size={28} />
            <span>{label}</span>
          </button>
        ))}
      </section>

      {/* Main typing card */}
      <section className="panel-card">
        <div className="tts-top-tools">
          <div className="starter-chips" aria-label="Sentence starters">
            {(STARTERS[language] || STARTERS.en).map((starter) => (
              <button
                key={starter}
                type="button"
                className="starter-pill"
                onClick={() => setDraft((prev) => (prev ? `${prev}${starter}` : starter))}
              >
                + {starter.trim()}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="btn-outline typing-alert-btn"
            onClick={() => onSpeakText(typingAlertText, { icon: 'wait', skipHistory: true })}
          >
            <MessageSquare size={16} />
            <span>I&apos;m typing…</span>
          </button>
        </div>

        {/* Offline Smart Word Prediction Bar */}
        {predictions.length > 0 && (
          <div className="prediction-bar" aria-label="Word predictions">
            <span className="pred-label">Suggest:</span>
            {predictions.map((word) => (
              <button
                key={word}
                type="button"
                className="pred-chip"
                onClick={() => applyPrediction(word)}
              >
                {word}
              </button>
            ))}
          </div>
        )}

        <textarea
          className="tts-textarea"
          rows={4}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={getText(language, 'typePlaceholder')}
          aria-label={getText(language, 'typePlaceholder')}
        />

        <div className="tts-actions">
          <button
            type="button"
            className="sb-btn sb-btn-primary btn-lg"
            onClick={handleSpeak}
            disabled={!draft.trim()}
          >
            <Volume2 size={22} />
            <span>{getText(language, 'speak')}</span>
          </button>
          <button
            type="button"
            className="sb-btn ai-btn btn-lg"
            onClick={handleAiExpand}
            disabled={!draft.trim() || aiBusy || !aiStatus.configured}
            title={aiStatus.configured ? `Expand with Gemini (${aiStatus.model})` : 'Gemini AI offline'}
          >
            <Sparkles size={20} />
            <span>{aiBusy ? 'Thinking…' : 'AI Sentence'}</span>
          </button>
          <button
            type="button"
            className="sb-btn sb-btn-secondary btn-lg"
            onClick={() => draft.trim() && onShowBigText(draft.trim(), 'message')}
            disabled={!draft.trim()}
          >
            <Maximize2 size={20} />
            <span>{getText(language, 'showBig')}</span>
          </button>
          <button
            type="button"
            className="sb-btn sb-btn-ghost btn-lg"
            onClick={() => { setDraft(''); setAiSuggestions([]); setAiError(''); }}
            disabled={!draft}
          >
            <Trash2 size={20} />
            <span>{getText(language, 'clear')}</span>
          </button>
        </div>

        {aiError && <p className="error-text" style={{ marginTop: 10 }}>{aiError}</p>}

        {aiSuggestions.length > 0 && (
          <div className="ai-suggestions-box">
            <div className="ai-box-head">
              <Sparkles size={16} />
              <span>AI Sentence Suggestions ({aiStatus.model || 'Gemini'}) — tap to speak</span>
            </div>
            <div className="ai-chips-list">
              {aiSuggestions.map((s) => (
                <button
                  key={s}
                  type="button"
                  className="ai-suggestion-chip"
                  onClick={() => {
                    setDraft(s);
                    onSpeakText(s, { icon: 'message' });
                  }}
                >
                  <span>{s}</span>
                  <Volume2 size={16} />
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Gemini Smart Reply Assistant */}
      {aiStatus.configured && (
        <section className="panel-card ai-reply-card">
          <div className="panel-header" style={{ marginBottom: 10 }}>
            <div className="section-title-row">
              <Sparkles size={20} />
              <h2 className="section-title">AI Quick Reply Assistant</h2>
            </div>
            <span className="pill-tag pill-teal">{aiStatus.model}</span>
          </div>
          <p className="muted-note" style={{ marginTop: 0, marginBottom: 10 }}>
            Type what someone just asked you — Gemini creates 4 quick tap-to-speak replies.
          </p>
          <form className="routine-add-form" style={{ marginTop: 0 }} onSubmit={handleAiReplies}>
            <input
              type="text"
              className="text-input"
              value={listenerText}
              onChange={(e) => setListenerText(e.target.value)}
              placeholder='e.g. "Would you like tea or water?"'
            />
            <button type="submit" className="sb-btn ai-btn" disabled={replyBusy || !listenerText.trim()}>
              <Sparkles size={16} />
              <span>{replyBusy ? 'Generating…' : 'Get Replies'}</span>
            </button>
          </form>
          {smartReplies.length > 0 && (
            <div className="ai-chips-list" style={{ marginTop: 12 }}>
              {smartReplies.map((r) => (
                <button
                  key={r}
                  type="button"
                  className="ai-suggestion-chip"
                  onClick={() => {
                    setDraft(r);
                    onSpeakText(r, { icon: 'message' });
                  }}
                >
                  <span>{r}</span>
                  <Volume2 size={16} />
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Local Privacy-First History */}
      <section className="panel-card">
        <div className="panel-header">
          <div className="section-title-row">
            <History size={20} />
            <h2 className="section-title">{getText(language, 'recentMessages')}</h2>
          </div>
          {history.length > 0 && (
            <button type="button" className="btn-text-danger" onClick={onClearHistory}>
              <Trash2 size={16} />
              <span>{getText(language, 'clearHistory')}</span>
            </button>
          )}
        </div>

        {history.length > 0 ? (
          <div className="history-list">
            {history.slice(0, 12).map((entry) => (
              <button
                key={entry.id}
                type="button"
                className="history-row scannable"
                onClick={() => {
                  setDraft(entry.text);
                  onSpeakText(entry.text, { icon: entry.icon || 'message', skipHistory: true });
                }}
                data-scan-label={entry.text}
              >
                <span className="history-text">{entry.text}</span>
                <span className="history-meta">
                  {new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
                <Volume2 size={18} className="history-play" />
              </button>
            ))}
          </div>
        ) : (
          <p className="muted-note">{getText(language, 'noHistory')}</p>
        )}
      </section>
    </div>
  );
}
