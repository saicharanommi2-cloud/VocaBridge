import React, { useState, useEffect, useCallback, useRef } from 'react';
import { ScanLine } from 'lucide-react';
import { Navbar } from './components/Navbar';
import { SpeechBar } from './components/SpeechBar';
import { FullscreenText } from './components/FullscreenText';
import { Toast } from './components/common/Toast';
import { BodyPainMap } from './components/aac/BodyPainMap';
import { EmergencySOS } from './components/aac/EmergencySOS';
import { Dashboard } from './pages/Dashboard';
import { Communication } from './pages/Communication';
import { SentenceBuilder } from './pages/SentenceBuilder';
import { TextToSpeech } from './pages/TextToSpeech';
import { Routines } from './pages/Routines';
import { Settings } from './pages/Settings';
import { Caregiver } from './pages/Caregiver';
import { AuthPage } from './pages/AuthPage';
import { Onboarding } from './pages/Onboarding';
import { QrPublicPortal } from './pages/QrPublicPortal';
import { NotificationPortal } from './components/qr/NotificationPortal';
import {
  fetchQrRequests,
  fetchQrMessages,
  sendOwnerQrMessage,
  updateQrRequestStatus,
  subscribeOwnerQrEvents,
} from './services/qr';
import { STARTER_CATEGORIES, STARTER_VOCABULARY } from './data/vocabulary';
import { getLocalizedField, getText } from './data/translations';
import {
  DEFAULT_SETTINGS,
  initializeData,
  saveSettings,
  putVocabularyItem,
  deleteVocabularyItem,
  putCategory,
  deleteCategory,
  putRoutine,
  deleteRoutine,
  putContact,
  deleteContact,
  getHistory,
  addHistoryEntry,
  clearHistory,
  getEvaluations,
  addEvaluation,
  deleteEvaluation,
  clearEvaluations,
  exportAllData,
  importAllData,
  resetToDefaults,
  getAllCategories,
  getAllVocabulary,
  getAllRoutines,
  getAllContacts,
  getSettings,
  getMeta,
  setMeta,
} from './services/database';
import {
  getAvailableVoices,
  subscribeVoicesChanged,
  speakMessage,
  stopSpeaking,
  pauseSpeaking,
  resumeSpeaking,
  playEmergencyChime,
  triggerHaptic,
} from './services/speech';
import { playAudioClip, stopAudioClip } from './services/audio';
import {
  sendBrowserNotification,
  dispatchEmergencyAlert,
  fetchEmergencyAlerts,
  acknowledgeEmergencyAlert,
  sendCaretakerEmailVerification,
  verifyCaretakerEmailCode,
  requestNotificationPermission,
  getNotificationPermission,
  requestBrowserLocation,
} from './services/emergency';
import { checkApiHealth, refreshSession, logoutUser } from './services/auth';
import { syncWithServer } from './services/sync';
import { isOnline, subscribeConnectivity } from './services/offline';

export default function App() {
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('home'); // 'home'|'board'|'builder'|'type'|'routines'|'settings'|'caregiver'|'auth'
  const [selectedCategory, setSelectedCategory] = useState('all');

  const [categories, setCategories] = useState(STARTER_CATEGORIES);
  const [vocabulary, setVocabulary] = useState(STARTER_VOCABULARY);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [routines, setRoutines] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [history, setHistory] = useState([]);
  const [evaluations, setEvaluations] = useState([]);

  const [voices, setVoices] = useState([]);
  const [online, setOnline] = useState(isOnline());

  // Auth & SQLite sync state
  const [user, setUser] = useState(null);
  const [profiles, setProfiles] = useState([]);
  const [activeProfileId, setActiveProfileId] = useState(null);
  const [apiHealth, setApiHealth] = useState(null);
  const [syncStatus, setSyncStatus] = useState('local'); // 'local'|'syncing'|'synced'|'error'
  const [lastSyncedAt, setLastSyncedAt] = useState(null);

  // Overlays & toast
  const [toast, setToast] = useState(null);
  const [painMapOpen, setPainMapOpen] = useState(false);
  const [sosOpen, setSosOpen] = useState(false);
  const [sosMessage, setSosMessage] = useState('');
  const [sosStatus, setSosStatus] = useState(null);
  const [emergencyAlerts, setEmergencyAlerts] = useState([]);

  // Global Notification Portal state (QR scans, visitor requests, caretaker messages)
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadNotifs, setUnreadNotifs] = useState(0);
  const [qrRequests, setQrRequests] = useState([]);
  const [notifReqId, setNotifReqId] = useState(null);
  const [notifMessages, setNotifMessages] = useState([]);
  const notifReqIdRef = useRef(null);
  const seenNotifIdsRef = useRef(new Set());
  const seenNotifMsgIdsRef = useRef(new Set());
  const notifSeededRef = useRef(false);

  useEffect(() => {
    notifReqIdRef.current = notifReqId;
  }, [notifReqId]);

  // Speech bar state
  const [message, setMessage] = useState('');
  const [activeIcon, setActiveIcon] = useState('message');
  const [activeImageUrl, setActiveImageUrl] = useState('');
  const [activeItemId, setActiveItemId] = useState(null);
  const [isEmergencyMessage, setIsEmergencyMessage] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [speechNotice, setSpeechNotice] = useState('');
  const [fullscreenOpen, setFullscreenOpen] = useState(false);

  // Switch / Auto-Scanning mode state
  const scanIndexRef = useRef(-1);
  const syncTimerRef = useRef(null);
  const [scanLabel, setScanLabel] = useState('');

  const notify = useCallback((messageText, tone = 'info', onClick = null) => {
    setToast({ message: messageText, tone, onClick });
    setTimeout(() => {
      setToast((prev) => (prev?.message === messageText ? null : prev));
    }, 5000);
  }, []);

  const reloadLocalStores = useCallback(async () => {
    const [cats, vocab, sett, rts, cts, evs] = await Promise.all([
      getAllCategories(),
      getAllVocabulary(),
      getSettings(),
      getAllRoutines(),
      getAllContacts(),
      getEvaluations(),
    ]);
    if (cats.length) setCategories(cats);
    if (vocab.length) setVocabulary(vocab);
    if (sett) setSettings({ ...DEFAULT_SETTINGS, ...sett });
    setRoutines(rts);
    setContacts(cts);
    setEvaluations(evs);
  }, []);

  const runSync = useCallback(
    async (profileIdOverride, opts = {}) => {
      const targetId = profileIdOverride || activeProfileId;
      if (!targetId) return;
      setSyncStatus('syncing');
      try {
        const res = await syncWithServer(targetId, opts);
        if (res.status === 'synced') {
          setSyncStatus('synced');
          setLastSyncedAt(res.serverTime);
          if (res.pulledCount > 0 || opts.reload) {
            await reloadLocalStores();
          }
        } else {
          setSyncStatus(res.status === 'offline' ? 'offline' : 'local');
        }
      } catch {
        setSyncStatus('error');
      }
    },
    [activeProfileId, reloadLocalStores]
  );

  const scheduleSync = useCallback(() => {
    if (!user || !activeProfileId) return;
    if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    syncTimerRef.current = setTimeout(() => {
      runSync(activeProfileId);
    }, 2800);
  }, [user, activeProfileId, runSync]);

  // Global QR scan, communication request & caretaker message listener
  useEffect(() => {
    if (!user || !activeProfileId) {
      notifSeededRef.current = false;
      seenNotifIdsRef.current.clear();
      seenNotifMsgIdsRef.current.clear();
      setQrRequests([]);
      setNotifMessages([]);
      return;
    }

    const pushNotif = (id, type, title, body, createdAt = new Date().toISOString()) => {
      if (seenNotifIdsRef.current.has(id)) return;
      seenNotifIdsRef.current.add(id);
      setNotifications((prev) => [{ id, type, title, body, createdAt }, ...prev].slice(0, 30));
      if (notifSeededRef.current) {
        setUnreadNotifs((c) => c + 1);
      }
    };

    const syncQrInbox = async (notifyNew = true) => {
      try {
        const reqRes = await fetchQrRequests(activeProfileId);
        const reqs = reqRes.requests || [];
        const acts = reqRes.activity || [];
        setQrRequests(reqs);

        let targetReq =
          notifReqIdRef.current && reqs.some((r) => r.id === notifReqIdRef.current)
            ? notifReqIdRef.current
            : reqs[0]?.id || null;
        if (targetReq && targetReq !== notifReqIdRef.current) {
          setNotifReqId(targetReq);
        }

        for (const r of reqs) {
          if (!seenNotifIdsRef.current.has(`req_${r.id}`)) {
            pushNotif(
              `req_${r.id}`,
              'request',
              `${r.visitorName || 'Someone'} wants to communicate`,
              r.visitorNote || 'Scanned your QR code and requested chat.',
              r.createdAt
            );
            if (notifyNew && notifSeededRef.current) {
              notify(`${r.visitorName || 'Someone'} wants to communicate via QR!`, 'info', () => {
                setNotifOpen(true);
                setUnreadNotifs(0);
              });
            }
          }
        }

        for (const a of acts) {
          if (a.eventType === 'scanned' && !seenNotifIdsRef.current.has(`act_${a.id}`)) {
            pushNotif(
              `act_${a.id}`,
              'scan',
              'Someone scanned your QR code',
              a.summary || 'Open Notification Portal to view or respond.',
              a.createdAt
            );
            if (notifyNew && notifSeededRef.current) {
              notify('Someone scanned your QR code and may want to communicate.', 'info', () => {
                setNotifOpen(true);
                setUnreadNotifs(0);
              });
            }
          }
        }

        const msgRes = await fetchQrMessages(activeProfileId);
        const allMsgs = msgRes.messages || [];
        let latestIncomingReqId = null;
        for (const m of allMsgs) {
          if (!seenNotifMsgIdsRef.current.has(m.id)) {
            seenNotifMsgIdsRef.current.add(m.id);
            if (m.senderRole !== 'user') {
              const who = m.senderRole === 'caretaker' ? 'Caretaker' : 'Visitor';
              pushNotif(
                `msg_${m.id}`,
                m.senderRole === 'caretaker' ? 'caretaker' : 'request',
                `Message from ${who}`,
                m.text,
                m.createdAt
              );
              if (notifyNew && notifSeededRef.current) {
                latestIncomingReqId = m.requestId;
                notify(`${who}: ${m.text}`, 'info', () => {
                  if (m.requestId) setNotifReqId(m.requestId);
                  setNotifOpen(true);
                  setUnreadNotifs(0);
                });
                speakMessage(m.text, { language: m.language || settings.language || 'en' });
              }
            }
          }
        }
        if (latestIncomingReqId) {
          targetReq = latestIncomingReqId;
          setNotifReqId(latestIncomingReqId);
        }
        if (targetReq) {
          setNotifMessages(allMsgs.filter((m) => m.requestId === targetReq));
        }
        notifSeededRef.current = true;
      } catch {
        // ignore transient network errors
      }
    };

    syncQrInbox(false);

    const stopSse = subscribeOwnerQrEvents(activeProfileId, {
      onScan: () => {
        const id = `scan_live_${Date.now()}`;
        pushNotif(id, 'scan', 'Someone scanned your QR code', 'Someone may want to communicate with you.');
        notify('Someone just scanned your QR code!', 'info', () => {
          setNotifOpen(true);
          setUnreadNotifs(0);
        });
      },
      onRequest: (req) => {
        setQrRequests((prev) => [req, ...prev.filter((r) => r.id !== req.id)]);
        setNotifReqId((curr) => curr || req.id);
        pushNotif(
          `req_${req.id}`,
          'request',
          `${req.visitorName || 'Someone'} wants to communicate`,
          req.visitorNote || 'Requested to chat via QR.',
          req.createdAt
        );
        notify(`${req.visitorName || 'Someone'} wants to communicate with you!`, 'info', () => {
          setNotifOpen(true);
          setUnreadNotifs(0);
        });
      },
      onMessage: (msg) => {
        if (!seenNotifMsgIdsRef.current.has(msg.id)) {
          seenNotifMsgIdsRef.current.add(msg.id);
          if (msg.senderRole !== 'user') {
            const who = msg.senderRole === 'caretaker' ? 'Caretaker' : 'Visitor';
            pushNotif(`msg_${msg.id}`, msg.senderRole === 'caretaker' ? 'caretaker' : 'request', `Message from ${who}`, msg.text, msg.createdAt);
            notify(`${who}: ${msg.text}`, 'info', () => {
              setNotifOpen(true);
              setUnreadNotifs(0);
            });
            speakMessage(msg.text, { language: msg.language || settings.language || 'en' });
          }
        }
        if (msg.requestId === notifReqIdRef.current) {
          setNotifMessages((prev) => (prev.some((x) => x.id === msg.id) ? prev : [...prev, msg]));
        }
      },
    });

    const poll = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      syncQrInbox(true);
    }, 3000);

    return () => {
      stopSse();
      clearInterval(poll);
    };
  }, [user, activeProfileId, notify, settings.language]);

  // Initial offline-first load + silent session restore
  useEffect(() => {
    let mounted = true;
    (async () => {
      const data = await initializeData(STARTER_CATEGORIES, STARTER_VOCABULARY);
      const [hist, evals, savedProfileId] = await Promise.all([
        getHistory(50),
        getEvaluations(),
        getMeta('activeProfileId', null),
      ]);
      if (!mounted) return;
      setCategories(data.categories);
      setVocabulary(data.vocabulary);
      setSettings(data.settings);
      setRoutines(data.routines || []);
      setContacts(data.contacts || []);
      setHistory(hist);
      setEvaluations(evals);
      setVoices(getAvailableVoices());
      setLoading(false);

      // Non-blocking backend health + session check
      const health = await checkApiHealth();
      if (!mounted) return;
      setApiHealth(health);
      if (health) {
        const session = await refreshSession();
        if (mounted && session?.user) {
          setUser(session.user);
          setProfiles(session.profiles || []);
          const chosen =
            (session.profiles || []).find((p) => p.id === savedProfileId)?.id ||
            session.profiles?.[0]?.id ||
            null;
          setActiveProfileId(chosen);
          if (chosen) {
            const last = await getMeta(`lastSync_${chosen}`, null);
            setLastSyncedAt(last);
            setSyncStatus('synced');
            runSync(chosen);
            fetchEmergencyAlerts(chosen).then(setEmergencyAlerts);
          }
        }
      }
    })();

    const unsubVoices = subscribeVoicesChanged(setVoices);
    const unsubConn = subscribeConnectivity((isNowOnline) => {
      setOnline(isNowOnline);
      if (isNowOnline && user && activeProfileId) {
        runSync(activeProfileId);
      }
    });

    return () => {
      mounted = false;
      unsubVoices();
      unsubConn();
      stopSpeaking();
      stopAudioClip();
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
    };
  }, []);

  // Apply theme (including system auto detection), text scaling & language
  useEffect(() => {
    const applyTheme = () => {
      let resolved = settings.theme || 'calm';
      if (resolved === 'system') {
        const prefersDark =
          typeof window !== 'undefined' &&
          window.matchMedia?.('(prefers-color-scheme: dark)').matches;
        resolved = prefersDark ? 'slate' : 'calm';
      }
      document.documentElement.setAttribute('data-theme', resolved);
    };
    applyTheme();
    document.documentElement.setAttribute('data-text-size', settings.textSize || 'medium');
    document.documentElement.setAttribute('lang', settings.language || 'en');

    if (settings.theme === 'system' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener?.('change', applyTheme);
      return () => mq.removeEventListener?.('change', applyTheme);
    }
  }, [settings.theme, settings.textSize, settings.language]);

  // Refresh backend health indicator whenever user opens the Auth page
  useEffect(() => {
    if (activeTab !== 'auth') return;
    let active = true;
    checkApiHealth().then((h) => {
      if (active) setApiHealth(h);
    });
    return () => { active = false; };
  }, [activeTab]);

  // Auto-Scanning / Switch Access Mode
  const clearScanFocus = useCallback(() => {
    document.querySelectorAll('.scan-focused').forEach((el) => el.classList.remove('scan-focused'));
    setScanLabel('');
  }, []);

  const activateScannedItem = useCallback(() => {
    const focused = document.querySelector('.scan-focused');
    if (focused && typeof focused.click === 'function') focused.click();
  }, []);

  useEffect(() => {
    if (!settings.scanMode) {
      clearScanFocus();
      scanIndexRef.current = -1;
      return;
    }
    const step = () => {
      const items = Array.from(document.querySelectorAll('main .scannable'));
      document.querySelectorAll('.scan-focused').forEach((el) => el.classList.remove('scan-focused'));
      if (!items.length) return setScanLabel('');
      scanIndexRef.current = (scanIndexRef.current + 1) % items.length;
      const el = items[scanIndexRef.current];
      el.classList.add('scan-focused');
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      setScanLabel(el.getAttribute('data-scan-label') || el.textContent?.trim() || '');
    };
    step();
    const timer = setInterval(step, settings.scanIntervalMs || 2200);
    const onKeyDown = (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        activateScannedItem();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      clearInterval(timer);
      window.removeEventListener('keydown', onKeyDown);
      clearScanFocus();
    };
  }, [settings.scanMode, settings.scanIntervalMs, activeTab, selectedCategory, clearScanFocus, activateScannedItem]);

  // Core Speak Helper (recorded clip -> TTS -> visual fallback)
  const handleSpeakText = useCallback(
    async (text, opts = {}) => {
      const clean = (text || '').trim();
      if (!clean) return;

      const emergency = Boolean(opts.isEmergency);
      setMessage(clean);
      setActiveIcon(opts.icon || 'message');
      setActiveImageUrl(opts.imageUrl || '');
      setActiveItemId(opts.itemId || null);
      setIsEmergencyMessage(emergency);
      setSpeechNotice('');

      if (settings.hapticsEnabled) triggerHaptic(emergency ? 45 : 18);
      if (emergency && settings.emergencyTone) playEmergencyChime();

      const shouldSpeak = opts.forceSpeak !== false && (opts.forceSpeak || settings.autoSpeak);
      if (shouldSpeak) {
        if (opts.audioData) {
          stopSpeaking();
          const played = playAudioClip(opts.audioData, {
            onStart: () => { setIsSpeaking(true); setIsPaused(false); },
            onEnd: () => { setIsSpeaking(false); setIsPaused(false); },
            onError: () => {
              // Fallback to local Web Speech API
              speakMessage(clean, {
                language: settings.language,
                rate: settings.speechRate,
                pitch: settings.speechPitch,
                voiceURI: settings.voiceURI,
                onStart: () => { setIsSpeaking(true); setIsPaused(false); },
                onEnd: () => { setIsSpeaking(false); setIsPaused(false); },
                onError: (msg) => setSpeechNotice(msg),
              });
            },
          });
          if (played) {
            if (settings.saveHistory && !opts.skipHistory) {
              const entry = await addHistoryEntry({ text: clean, language: settings.language, icon: opts.icon || 'message', isEmergency: emergency });
              setHistory((prev) => [entry, ...prev].slice(0, 50));
            }
            return;
          }
        }

        const res = speakMessage(clean, {
          language: settings.language,
          rate: settings.speechRate,
          pitch: settings.speechPitch,
          voiceURI: settings.voiceURI,
          onStart: () => { setIsSpeaking(true); setIsPaused(false); },
          onEnd: () => { setIsSpeaking(false); setIsPaused(false); },
          onError: (msg) => setSpeechNotice(msg),
        });
        if (res.missingLanguageVoice) {
          setSpeechNotice(getText(settings.language, 'voiceMissingNotice'));
        }
      }

      if (settings.saveHistory && !opts.skipHistory) {
        const entry = await addHistoryEntry({
          text: clean,
          language: settings.language,
          icon: opts.icon || 'message',
          isEmergency: emergency,
        });
        setHistory((prev) => [entry, ...prev].slice(0, 50));
        scheduleSync();
      }
    },
    [settings, scheduleSync]
  );

  const triggerCaretakerAlert = useCallback(
    async (msgText, targetContact = null, locationOverride = null, sendToAll = true) => {
      const primary = targetContact || contacts.find((c) => c.isPrimary) || contacts[0] || null;
      const callerName =
        profiles.find((p) => p.id === activeProfileId)?.displayName ||
        settings.userName ||
        'VocaBridge User';
      const callerEmail = settings.callerEmail || user?.email || '';

      // Automatically grab caller's live GPS location (never blocks > 4.5s)
      const location = locationOverride || (await requestBrowserLocation(4500));

      const mapNote = location
        ? ` • GPS: https://maps.google.com/?q=${location.lat},${location.lng}`
        : '';
      const notifBody = `Caller: ${callerName}${callerEmail ? ` (${callerEmail})` : ''}${settings.callerPhone ? ` • ${settings.callerPhone}` : ''} — ${msgText}${mapNote}`;

      if (getNotificationPermission() === 'default') {
        await requestNotificationPermission();
      }
      const osNotified = await sendBrowserNotification('VocaBridge Emergency Alert', notifBody);

      const serverRes = await dispatchEmergencyAlert({
        profileId: activeProfileId,
        callerName,
        callerEmail,
        callerPhone: settings.callerPhone || '',
        callerAddress: settings.callerAddress || '',
        caretakerName: sendToAll ? contacts.map((c) => c.name).join(', ') : (primary?.name || ''),
        caretakerPhone: primary?.phone || '',
        caretakerEmail: !sendToAll && primary?.emailVerified ? primary.email : '',
        sendToAll,
        message: msgText,
        location,
      });

      if (serverRes.alert) {
        setEmergencyAlerts((prev) => [serverRes.alert, ...prev.filter((a) => a.id !== serverRes.alert.id)].slice(0, 30));
      }

      const emailPart =
        serverRes.emailStatus === 'email_sent'
          ? `Email sent to all ${serverRes.sentCount || 1} verified caretaker(s): ${serverRes.verifiedEmail}`
          : serverRes.emailStatus === 'partial_sent'
          ? serverRes.emailNote
          : serverRes.emailStatus === 'email_failed'
          ? `Email error: ${serverRes.emailNote}`
          : serverRes.emailStatus === 'not_configured'
          ? `Verified caretaker(s) ready — add your Resend API Key or Gmail App Password in Caregiver → SOS Contacts.`
          : serverRes.emailStatus === 'unverified'
          ? serverRes.emailNote
          : '';

      if (serverRes.smsStatus === 'sms_sent' || serverRes.emailStatus === 'email_sent' || serverRes.emailStatus === 'partial_sent') {
        const parts = [];
        if (serverRes.smsStatus === 'sms_sent') parts.push(serverRes.smsNote);
        if (emailPart) parts.push(emailPart);
        const statusObj = { ok: true, text: parts.join(' • ') };
        setSosStatus(statusObj);
        notify(parts[0], 'success');
        return statusObj;
      } else if (serverRes.smsStatus === 'sms_failed' || serverRes.emailStatus === 'email_failed') {
        const statusObj = {
          ok: false,
          text: [
            serverRes.smsStatus === 'sms_failed' ? `SMS error: ${serverRes.smsNote}` : '',
            serverRes.emailStatus === 'email_failed' ? `Email error: ${serverRes.emailNote}` : '',
          ].filter(Boolean).join(' • '),
        };
        setSosStatus(statusObj);
        notify('Alert logged, but check channel API key setup.', 'error');
        return statusObj;
      } else if (serverRes.logged) {
        const statusObj = {
          ok: true,
          text: `${osNotified ? 'OS alert sent & ' : ''}Logged in SQLite. ${emailPart || 'Add caretaker emails below to notify all.'}`,
        };
        setSosStatus(statusObj);
        notify('Emergency alert logged.', 'success');
        return statusObj;
      } else {
        const statusObj = {
          ok: osNotified,
          text: osNotified
            ? `Browser notification sent. Tap Send Alert to All Caretakers or use Call / SMS / WA / Email.`
            : `Ready — tap Send Alert to All Caretakers or use Call / SMS / WA / Email.`,
        };
        setSosStatus(statusObj);
        return statusObj;
      }
    },
    [contacts, profiles, activeProfileId, user, settings.userName, settings.callerEmail, settings.callerPhone, settings.callerAddress, notify]
  );

  const handleAcknowledgeAlert = async (alertId) => {
    try {
      const { alert } = await acknowledgeEmergencyAlert(alertId);
      setEmergencyAlerts((prev) => prev.map((a) => (a.id === alert.id ? alert : a)));
      notify('Emergency alert acknowledged.', 'success');
    } catch (err) {
      notify(err.message || 'Could not acknowledge alert.', 'error');
    }
  };

  const handleSelectPhrase = useCallback(
    async (item) => {
      const phraseText =
        getLocalizedField(item, 'phrase', settings.language) ||
        getLocalizedField(item, 'label', settings.language);
      const isEmerg = Boolean(item.isEmergency || item.category === 'emergency');
      const updated = { ...item, usageCount: (item.usageCount || 0) + 1, updatedAt: new Date().toISOString() };
      setVocabulary((prev) => prev.map((v) => (v.id === item.id ? updated : v)));
      await putVocabularyItem(updated);
      scheduleSync();

      await handleSpeakText(phraseText, {
        icon: item.icon,
        imageUrl: item.imageUrl,
        audioData: item.audioData,
        itemId: item.id,
        isEmergency: isEmerg,
      });

      // Open Emergency SOS showing ALL available caretakers so the caller can tap Send immediately
      if (isEmerg) {
        setSosMessage(phraseText);
        setSosStatus(null);
        setSosOpen(true);
      }
    },
    [settings.language, handleSpeakText, scheduleSync, triggerCaretakerAlert]
  );

  const handleAppendPhrase = useCallback(
    (item) => {
      const label = getLocalizedField(item, 'label', settings.language);
      setMessage((prev) => (prev ? `${prev} ${label}` : label));
      setActiveIcon(item.icon);
      setActiveImageUrl(item.imageUrl || '');
      setIsEmergencyMessage(false);
      if (settings.hapticsEnabled) triggerHaptic(14);
    },
    [settings.language, settings.hapticsEnabled]
  );

  const handlePauseToggle = () => {
    if (isPaused) { resumeSpeaking(); setIsPaused(false); }
    else { pauseSpeaking(); setIsPaused(true); }
  };

  const handleStopSpeaking = () => {
    stopSpeaking();
    stopAudioClip();
    setIsSpeaking(false);
    setIsPaused(false);
  };

  const handleClearBar = () => {
    handleStopSpeaking();
    setMessage('');
    setActiveIcon('message');
    setActiveImageUrl('');
    setActiveItemId(null);
    setIsEmergencyMessage(false);
    setSpeechNotice('');
  };

  const handleUpdateSettings = async (patch) => {
    const next = { ...settings, ...patch, updatedAt: new Date().toISOString() };
    setSettings(next);
    await saveSettings(next);
    if (
      activeProfileId &&
      ('medicalBloodGroup' in patch || 'medicalAllergies' in patch || 'medicalNotes' in patch)
    ) {
      setProfiles((prev) =>
        prev.map((p) =>
          p.id === activeProfileId
            ? {
                ...p,
                bloodGroup: next.medicalBloodGroup ?? p.bloodGroup ?? '',
                allergies: next.medicalAllergies ?? p.allergies ?? '',
                medicalNotes: next.medicalNotes ?? p.medicalNotes ?? '',
              }
            : p
        )
      );
    }
    scheduleSync();
  };

  const handleSaveVocab = async (item) => {
    const saved = await putVocabularyItem({ ...item, updatedAt: new Date().toISOString() });
    setVocabulary((prev) => {
      const exists = prev.some((v) => v.id === saved.id);
      return exists ? prev.map((v) => (v.id === saved.id ? saved : v)) : [saved, ...prev];
    });
    scheduleSync();
  };

  const handleDeleteVocab = async (id) => {
    await deleteVocabularyItem(id);
    setVocabulary((prev) => prev.filter((v) => v.id !== id));
    scheduleSync();
  };

  const handleSaveCategory = async (cat) => {
    const saved = await putCategory({ ...cat, updatedAt: new Date().toISOString() });
    setCategories((prev) =>
      [...prev.filter((c) => c.id !== saved.id), saved].sort((a, b) => (a.order ?? 99) - (b.order ?? 99))
    );
    scheduleSync();
  };

  const handleDeleteCategory = async (id) => {
    await deleteCategory(id);
    setCategories((prev) => prev.filter((c) => c.id !== id));
    if (selectedCategory === id) setSelectedCategory('all');
    scheduleSync();
  };

  const handleSaveRoutine = async (item) => {
    const saved = await putRoutine({ ...item, updatedAt: new Date().toISOString() });
    setRoutines((prev) => [...prev.filter((r) => r.id !== saved.id), saved]);
    scheduleSync();
  };

  const handleDeleteRoutine = async (id) => {
    await deleteRoutine(id);
    setRoutines((prev) => prev.filter((r) => r.id !== id));
    scheduleSync();
  };

  const handleSendCaretakerVerification = async (contactId, email) => {
    if (!user || !activeProfileId) {
      notify('Please sign in first to verify a caretaker email.', 'error');
      return null;
    }
    try {
      const target = contacts.find((c) => c.id === contactId);
      const res = await sendCaretakerEmailVerification(activeProfileId, contactId, email, target);
      // Save email locally immediately (unverified until code confirmed)
      if (target) {
        await handleSaveContact({ ...target, email: res.email, emailVerified: false });
      }
      notify(res.message, res.emailStatus === 'email_sent' ? 'success' : 'info');
      return res;
    } catch (err) {
      notify(err.message || 'Could not send verification code.', 'error');
      return { message: err.message };
    }
  };

  const handleVerifyCaretakerCode = async (contactId, code) => {
    if (!user || !activeProfileId) {
      notify('Please sign in first.', 'error');
      return false;
    }
    try {
      const res = await verifyCaretakerEmailCode(activeProfileId, contactId, code);
      if (res?.contact) {
        await handleSaveContact(res.contact);
      }
      notify(
        res?.infoEmailMessage || 'Caretaker email verified! User info & alerts are now enabled.',
        'success'
      );
      return true;
    } catch (err) {
      notify(err.message || 'Invalid verification code.', 'error');
      return false;
    }
  };

  const handleSaveContact = async (contact) => {
    const saved = await putContact({ ...contact, updatedAt: new Date().toISOString() });
    setContacts((prev) => [...prev.filter((c) => c.id !== saved.id), saved]);
    scheduleSync();
  };

  const handleDeleteContact = async (id) => {
    await deleteContact(id);
    setContacts((prev) => prev.filter((c) => c.id !== id));
    scheduleSync();
  };

  const handleSaveFromBuilder = async (data) => {
    await handleSaveVocab({
      id: `sb_saved_${Date.now()}`,
      category: data.category || 'daily',
      icon: data.icon || 'message',
      label: data.label,
      phrase: data.phrase,
      isPinned: true,
      usageCount: 1,
      order: vocabulary.length + 1,
    });
    notify('Saved to Vocabulary & Favorites!', 'success');
  };

  const handleClearHistory = async () => {
    await clearHistory();
    setHistory([]);
    notify('Local history cleared.', 'info');
  };

  const handleExportBackup = async () => {
    const data = await exportAllData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vocabridge-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Backup JSON downloaded.', 'success');
  };

  const handleImportBackup = async (payload, mode = 'merge') => {
    await importAllData(payload, mode);
    await reloadLocalStores();
    scheduleSync();
  };

  const handleResetDefaults = async () => {
    const data = await resetToDefaults(STARTER_CATEGORIES, STARTER_VOCABULARY);
    setCategories(data.categories);
    setVocabulary(data.vocabulary);
    setSettings(data.settings);
    notify('Starter vocabulary restored.', 'info');
  };

  const handleAddEvaluation = async (entry) => {
    const saved = await addEvaluation(entry);
    setEvaluations((prev) => [saved, ...prev]);
    scheduleSync();
  };

  const handleDeleteEvaluation = async (id) => {
    await deleteEvaluation(id);
    setEvaluations((prev) => prev.filter((e) => e.id !== id));
  };

  const handleClearEvaluations = async () => {
    await clearEvaluations();
    setEvaluations([]);
  };

  const handleAuthSuccess = async (data, opts = {}) => {
    setUser(data.user);
    setProfiles(data.profiles || []);
    const chosenId = data.profiles?.[0]?.id || null;
    setActiveProfileId(chosenId);
    await setMeta('activeProfileId', chosenId);
    if (!settings.onboardingDone) {
      await handleUpdateSettings({ onboardingDone: true });
    }
    notify(`Welcome, ${data.user.fullName || data.user.email}!`, 'success');
    if (chosenId) {
      await runSync(chosenId, { fullSync: opts.mergeLocal, reload: true });
    }
    setActiveTab('home');
  };

  const handleLogout = async () => {
    await logoutUser();
    setUser(null);
    setProfiles([]);
    setActiveProfileId(null);
    setSyncStatus('local');
    setLastSyncedAt(null);
    await setMeta('activeProfileId', null);
    notify('Signed out. Local guest communication remains available.', 'info');
  };

  const handleSwitchProfile = async (profileId) => {
    setActiveProfileId(profileId);
    await setMeta('activeProfileId', profileId);
    await runSync(profileId, { fullSync: true, reload: true });
    const prof = profiles.find((p) => p.id === profileId);
    if (prof) notify(`Switched to ${prof.displayName}`, 'success');
  };

  const handleNavigate = (tab) => {
    scanIndexRef.current = -1;
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenCategory = (catId) => {
    setSelectedCategory(catId);
    handleNavigate('board');
  };

  // QR Public Portal route (/qr/<token>)
  const [qrPortalToken, setQrPortalToken] = useState(() => {
    if (typeof window === 'undefined') return '';
    const m = window.location.pathname.match(/^\/qr\/([A-Za-z0-9_-]+)$/);
    return m ? m[1] : '';
  });

  useEffect(() => {
    const onPop = () => {
      const m = window.location.pathname.match(/^\/qr\/([A-Za-z0-9_-]+)$/);
      setQrPortalToken(m ? m[1] : '');
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const openQrPortalPreview = (token) => {
    if (!token) return;
    window.history.pushState({}, '', `/qr/${token}`);
    setQrPortalToken(token);
  };

  const exitQrPortal = () => {
    window.history.pushState({}, '', '/');
    setQrPortalToken('');
  };

  const activeProfile = profiles.find((p) => p.id === activeProfileId) || null;
  const showSpeechBar = activeTab === 'home' || activeTab === 'board';

  if (qrPortalToken) {
    return <QrPublicPortal token={qrPortalToken} onExit={exitQrPortal} />;
  }

  if (loading) {
    return (
      <div className="loading-screen">
        <img src="/icon.svg" alt="VocaBridge" className="loading-logo" />
        <p>Loading VocaBridge...</p>
      </div>
    );
  }

  return (
    <div className={`app-shell ${settings.scanMode ? 'has-scan-bar' : ''}`}>
      {!settings.onboardingDone && activeTab !== 'auth' && (
        <Onboarding
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onCompleteGuest={() => handleUpdateSettings({ onboardingDone: true })}
          onOpenAuth={() => {
            handleUpdateSettings({ onboardingDone: true });
            setActiveTab('auth');
          }}
        />
      )}

      <Navbar
        activeTab={activeTab}
        onNavigate={handleNavigate}
        language={settings.language}
        onLanguageChange={(lang) => handleUpdateSettings({ language: lang, voiceURI: '' })}
        online={online}
        scanMode={settings.scanMode}
        onToggleScanMode={() => handleUpdateSettings({ scanMode: !settings.scanMode })}
        user={user}
        syncStatus={syncStatus}
        unreadNotifications={unreadNotifs}
        onOpenNotifications={() => {
          setNotifOpen(true);
          setUnreadNotifs(0);
        }}
        onOpenSOS={() => {
          const msg = 'Emergency! I need help right now.';
          setSosMessage(msg);
          setSosStatus(null);
          setSosOpen(true);
          handleSpeakText(msg, { isEmergency: true, icon: 'help', forceSpeak: true });
        }}
        onOpenPainMap={() => setPainMapOpen(true)}
      />

      <main className="main-container">
        {showSpeechBar && (
          <SpeechBar
            message={message}
            activeIcon={activeIcon}
            activeImageUrl={activeImageUrl}
            isSpeaking={isSpeaking}
            isPaused={isPaused}
            isEmergencyMessage={isEmergencyMessage}
            language={settings.language}
            notice={speechNotice}
            onSpeak={() =>
              handleSpeakText(message, {
                icon: activeIcon,
                imageUrl: activeImageUrl,
                isEmergency: isEmergencyMessage,
                forceSpeak: true,
                skipHistory: true,
              })
            }
            onPauseToggle={handlePauseToggle}
            onStop={handleStopSpeaking}
            onClear={handleClearBar}
            onShowBig={() => setFullscreenOpen(true)}
          />
        )}

        {activeTab === 'home' && (
          <Dashboard
            categories={categories}
            vocabulary={vocabulary}
            settings={settings}
            activeItemId={activeItemId}
            onSelectPhrase={handleSelectPhrase}
            onOpenCategory={handleOpenCategory}
            onNavigate={handleNavigate}
            onOpenPainMap={() => setPainMapOpen(true)}
          />
        )}

        {activeTab === 'board' && (
          <Communication
            categories={categories}
            vocabulary={vocabulary}
            selectedCategory={selectedCategory}
            onCategoryChange={setSelectedCategory}
            settings={settings}
            activeItemId={activeItemId}
            onSelectPhrase={handleSelectPhrase}
            onAppendPhrase={handleAppendPhrase}
            onBack={() => handleNavigate('home')}
          />
        )}

        {activeTab === 'builder' && (
          <SentenceBuilder
            settings={settings}
            onSpeakText={(text, opts) => handleSpeakText(text, { ...opts, forceSpeak: true })}
            onSaveCustomPhrase={handleSaveFromBuilder}
          />
        )}

        {activeTab === 'type' && (
          <TextToSpeech
            settings={settings}
            history={history}
            onSpeakText={(text, opts) => handleSpeakText(text, { ...opts, forceSpeak: true })}
            onShowBigText={(text, icon) => {
              setMessage(text);
              setActiveIcon(icon || 'message');
              setActiveImageUrl('');
              setIsEmergencyMessage(false);
              setFullscreenOpen(true);
            }}
            onClearHistory={handleClearHistory}
          />
        )}

        {activeTab === 'routines' && (
          <Routines
            routines={routines}
            onSaveRoutine={handleSaveRoutine}
            onDeleteRoutine={handleDeleteRoutine}
            onSpeakText={(text) => handleSpeakText(text, { icon: 'clock', forceSpeak: true })}
          />
        )}

        {activeTab === 'settings' && (
          <Settings
            settings={settings}
            voices={voices}
            onUpdateSettings={handleUpdateSettings}
            onTestVoice={(sample) =>
              handleSpeakText(sample, { icon: 'volume', forceSpeak: true, skipHistory: true })
            }
            onClearHistory={handleClearHistory}
            historyCount={history.length}
          />
        )}

        {activeTab === 'caregiver' && (
          <Caregiver
            categories={categories}
            vocabulary={vocabulary}
            settings={settings}
            contacts={contacts}
            emergencyAlerts={emergencyAlerts}
            activeProfileId={activeProfileId}
            evaluations={evaluations}
            onNotify={notify}
            onSaveVocab={handleSaveVocab}
            onDeleteVocab={handleDeleteVocab}
            onSaveCategory={handleSaveCategory}
            onDeleteCategory={handleDeleteCategory}
            onSaveContact={handleSaveContact}
            onDeleteContact={handleDeleteContact}
            onSendEmailVerification={handleSendCaretakerVerification}
            onVerifyEmailCode={handleVerifyCaretakerCode}
            onAcknowledgeAlert={handleAcknowledgeAlert}
            onUpdateSettings={handleUpdateSettings}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onResetDefaults={handleResetDefaults}
            onAddEvaluation={handleAddEvaluation}
            onDeleteEvaluation={handleDeleteEvaluation}
            onClearEvaluations={handleClearEvaluations}
          />
        )}

        {activeTab === 'auth' && (
          <AuthPage
            user={user}
            profiles={profiles}
            activeProfileId={activeProfileId}
            apiHealth={apiHealth}
            syncStatus={syncStatus}
            lastSyncedAt={lastSyncedAt}
            language={settings.language}
            onAuthSuccess={handleAuthSuccess}
            onLogout={handleLogout}
            onSwitchProfile={handleSwitchProfile}
            onProfilesChange={setProfiles}
            onSyncNow={() => runSync(activeProfileId, { reload: true })}
            onContinueGuest={() => handleNavigate('home')}
            onNotify={notify}
            onOpenPortalPreview={openQrPortalPreview}
          />
        )}
      </main>

      {settings.scanMode && (
        <div className="scan-dock" role="region" aria-label="Auto-scanning control bar">
          <div className="scan-dock-info">
            <ScanLine size={20} />
            <span>
              {scanLabel ? `Highlighted: ${scanLabel}` : getText(settings.language, 'scanHint')}
            </span>
          </div>
          <button type="button" className="scan-select-btn" onClick={activateScannedItem}>
            {getText(settings.language, 'scanSelect')} (Space)
          </button>
          <button
            type="button"
            className="btn-outline"
            onClick={() => handleUpdateSettings({ scanMode: false })}
          >
            Stop
          </button>
        </div>
      )}

      <BodyPainMap
        open={painMapOpen}
        language={settings.language}
        onClose={() => setPainMapOpen(false)}
        onSpeakPain={(sentence) =>
          handleSpeakText(sentence, { icon: 'pain', isEmergency: true, forceSpeak: true })
        }
      />

      <EmergencySOS
        open={sosOpen}
        settings={settings}
        userEmail={user?.email || ''}
        contacts={contacts}
        activeProfile={activeProfile}
        alertMessage={sosMessage}
        alertStatus={sosStatus}
        onClose={() => setSosOpen(false)}
        onSpeakEmergency={(msg) =>
          handleSpeakText(msg, { icon: 'help', isEmergency: true, forceSpeak: true })
        }
        onNotifyCaretaker={(msg, c, loc) => triggerCaretakerAlert(msg, c, loc, false)}
        onSendAllCaretakers={(msg, loc) => triggerCaretakerAlert(msg, null, loc, true)}
        onSaveCallerDetails={async (patch) => {
          await handleUpdateSettings(patch);
          notify('Caller details saved.', 'success');
        }}
        onSaveContact={async (contact) => {
          await handleSaveContact(contact);
          notify(`Real caretaker saved for ${contact.name}.`, 'success');
        }}
        onSendEmailVerification={handleSendCaretakerVerification}
        onVerifyEmailCode={handleVerifyCaretakerCode}
        onOpenApiSetup={() => {
          setSosOpen(false);
          handleNavigate('caregiver');
        }}
      />

      <NotificationPortal
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        notifications={notifications}
        requests={qrRequests}
        activeReqId={notifReqId}
        onSelectRequest={async (id) => {
          setNotifReqId(id);
          if (activeProfileId && id) {
            try {
              const res = await fetchQrMessages(activeProfileId, id);
              setNotifMessages(res.messages || []);
            } catch {}
          }
        }}
        messages={notifMessages}
        onSendReply={async (requestId, text) => {
          if (!activeProfileId) return;
          try {
            const { message: sent } = await sendOwnerQrMessage({
              profileId: activeProfileId,
              requestId,
              text,
              senderRole: 'user',
              language: settings.language || 'en',
            });
            seenNotifMsgIdsRef.current.add(sent.id);
            setNotifMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
            notify('Reply sent.', 'success');
          } catch (err) {
            notify(err.message || 'Could not send reply.', 'error');
          }
        }}
        onModerateRequest={async (requestId, status) => {
          try {
            const res = await updateQrRequestStatus(requestId, status);
            setQrRequests((prev) => prev.map((r) => (r.id === requestId ? { ...r, ...res.request } : r)));
            notify(`Request ${status}.`, 'success');
          } catch (err) {
            notify(err.message || 'Could not update request.', 'error');
          }
        }}
        onClearNotifications={() => {
          setNotifications([]);
          setUnreadNotifs(0);
        }}
        language={settings.language || 'en'}
      />

      <FullscreenText
        open={fullscreenOpen}
        message={message}
        icon={activeIcon}
        imageUrl={activeImageUrl}
        isEmergency={isEmergencyMessage}
        language={settings.language}
        onSpeak={() =>
          handleSpeakText(message, {
            icon: activeIcon,
            imageUrl: activeImageUrl,
            isEmergency: isEmergencyMessage,
            forceSpeak: true,
            skipHistory: true,
          })
        }
        onClose={() => setFullscreenOpen(false)}
      />

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
