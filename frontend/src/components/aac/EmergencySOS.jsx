import React, { useState, useEffect } from 'react';
import {
  AlertTriangle,
  Phone,
  MessageSquareText,
  Volume2,
  HeartPulse,
  X,
  Bell,
  BellRing,
  MapPin,
  UserPlus,
  Edit3,
  CheckCircle2,
  Send,
  User,
  Copy,
  Check,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import {
  DEFAULT_EMERGENCY_SERVICES,
  buildEmergencyAlertText,
  buildCallHref,
  buildMailtoHref,
  isValidPhoneNumber,
  isValidEmail,
  getNotificationPermission,
  requestNotificationPermission,
  requestBrowserLocation,
} from '../../services/emergency';

const QUICK_SOS_MESSAGES = [
  'I need help right now.',
  'I am having severe pain.',
  'Please bring my medicine.',
  'Call an ambulance immediately.',
  'I am lost — please check my GPS location.',
];

export function EmergencySOS({
  open,
  settings,
  userEmail = '',
  contacts = [],
  activeProfile,
  alertMessage,
  alertStatus,
  onClose,
  onSpeakEmergency,
  onNotifyCaretaker,
  onSendAllCaretakers,
  onSaveCallerDetails,
  onSaveContact,
  onSendEmailVerification,
  onVerifyEmailCode,
  onOpenApiSetup,
}) {
  const [showEditCaller, setShowEditCaller] = useState(false);
  const [showAddContact, setShowAddContact] = useState(false);
  const [sendingAll, setSendingAll] = useState(false);
  const [inlineSendResult, setInlineSendResult] = useState(null);
  const [customMsg, setCustomMsg] = useState('');
  const [location, setLocation] = useState(null);
  const [locLoading, setLocLoading] = useState(false);
  const [notifPerm, setNotifPerm] = useState(getNotificationPermission());
  const [copied, setCopied] = useState(false);

  // Sync message, GPS preview & notification permission whenever SOS opens
  useEffect(() => {
    if (open) {
      setNotifPerm(getNotificationPermission());
      setCustomMsg(alertMessage || '');
      setInlineSendResult(null);
      requestBrowserLocation(4000).then((pos) => {
        if (pos) setLocation(pos);
      });
    }
  }, [open, alertMessage]);

  useEffect(() => {
    if (open) setNotifPerm(getNotificationPermission());
  }, [open, alertStatus]);

  // Caller form state
  const [callerName, setCallerName] = useState(activeProfile?.displayName || settings.userName || '');
  const [callerEmail, setCallerEmail] = useState(settings.callerEmail || userEmail || '');
  const [callerPhone, setCallerPhone] = useState(settings.callerPhone || '');
  const [callerAddress, setCallerAddress] = useState(settings.callerAddress || '');
  const [bloodGroup, setBloodGroup] = useState(activeProfile?.bloodGroup || settings.medicalBloodGroup || '');
  const [allergies, setAllergies] = useState(activeProfile?.allergies || settings.medicalAllergies || '');
  const [notes, setNotes] = useState(activeProfile?.medicalNotes || settings.medicalNotes || '');
  const [formError, setFormError] = useState('');

  // Caretaker quick add & email verification state
  const [ctName, setCtName] = useState('');
  const [ctRel, setCtRel] = useState('');
  const [ctPhone, setCtPhone] = useState('');
  const [ctEmail, setCtEmail] = useState('');
  const [ctError, setCtError] = useState('');
  const [verifyContactId, setVerifyContactId] = useState(null);
  const [verifyEmailInput, setVerifyEmailInput] = useState('');
  const [verifyCodeInput, setVerifyCodeInput] = useState('');
  const [verifyMsg, setVerifyMsg] = useState('');

  if (!open) return null;

  const displayName = activeProfile?.displayName || settings.userName || 'VocaBridge User';
  const displayCallerEmail = settings.callerEmail || userEmail || '';
  const displayCallerPhone = settings.callerPhone || '';
  const displayAddress = settings.callerAddress || '';
  const displayBlood = activeProfile?.bloodGroup || settings.medicalBloodGroup || '';
  const displayAllergies = activeProfile?.allergies || settings.medicalAllergies || '';
  const displayNotes = activeProfile?.medicalNotes || settings.medicalNotes || '';
  const verifiedContactsCount = contacts.filter((c) => c.email && c.emailVerified).length;
  void verifiedContactsCount;

  const defaultHelpMessage =
    alertMessage ||
    (settings.language === 'te'
      ? 'అత్యవసరం! నాకు వెంటనే సహాయం కావాలి. దయచేసి నా కుటుంబాన్ని పిలవండి.'
      : settings.language === 'hi'
      ? 'आपातकाल! मुझे तुरंत मदद चाहिए। कृपया मेरे परिवार को बुलाएं।'
      : 'EMERGENCY! I need help right now. Please assist me or call my family.');

  const helpMessage = (customMsg || defaultHelpMessage).trim();

  const fullAlertBody = buildEmergencyAlertText({
    callerName: displayName,
    callerEmail: displayCallerEmail,
    callerPhone: displayCallerPhone,
    callerAddress: displayAddress,
    bloodGroup: displayBlood,
    allergies: displayAllergies,
    message: helpMessage,
    location,
  });

  const handleSendAll = async () => {
    if (sendingAll) return;
    setSendingAll(true);
    setInlineSendResult({ ok: true, text: 'Capturing GPS & sending emergency alert to all caretakers…' });
    try {
      let activeLoc = location;
      if (!activeLoc) {
        setLocLoading(true);
        activeLoc = await requestBrowserLocation(2500);
        setLocLoading(false);
        if (activeLoc) setLocation(activeLoc);
      }
      if (typeof onSendAllCaretakers !== 'function') {
        setInlineSendResult({ ok: false, text: 'Send handler is not connected. Please refresh the page.' });
        return;
      }
      const res = await onSendAllCaretakers(helpMessage, activeLoc);
      if (res?.text) {
        setInlineSendResult({ ok: Boolean(res.ok), text: res.text });
      }
    } catch (err) {
      setInlineSendResult({ ok: false, text: err?.message || 'Failed to send emergency alert.' });
    } finally {
      setSendingAll(false);
    }
  };

  const handleCopyAlert = async () => {
    try {
      await navigator.clipboard.writeText(fullAlertBody);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleEnableNotifications = async () => {
    const res = await requestNotificationPermission();
    setNotifPerm(res);
  };

  const handleShareLocation = async () => {
    setLocLoading(true);
    const pos = await requestBrowserLocation(6000);
    setLocLoading(false);
    if (pos) {
      setLocation(pos);
      if (contacts[0]) {
        onNotifyCaretaker?.(helpMessage, contacts[0], pos);
      }
    }
  };

  const handleSaveCaller = async (e) => {
    e.preventDefault();
    setFormError('');
    if (callerEmail.trim() && !isValidEmail(callerEmail)) {
      setFormError('Please enter a valid caller email address.');
      return;
    }
    if (callerPhone.trim() && !isValidPhoneNumber(callerPhone)) {
      setFormError('Please enter a valid real caller phone number (10–15 digits).');
      return;
    }
    await onSaveCallerDetails?.({
      userName: callerName.trim(),
      callerEmail: callerEmail.trim().toLowerCase(),
      callerPhone: callerPhone.trim(),
      callerAddress: callerAddress.trim(),
      medicalBloodGroup: bloodGroup.trim(),
      medicalAllergies: allergies.trim(),
      medicalNotes: notes.trim(),
    });
    setShowEditCaller(false);
  };

  const handleQuickAddContact = async (e) => {
    e.preventDefault();
    setCtError('');
    if (!ctName.trim()) {
      setCtError('Please enter the caretaker name.');
      return;
    }
    if (!isValidPhoneNumber(ctPhone)) {
      setCtError('Please enter a real valid phone number (10–15 digits, include country code like +91 if needed).');
      return;
    }
    if (ctEmail.trim() && !isValidEmail(ctEmail)) {
      setCtError('Please enter a valid caretaker email address.');
      return;
    }
    await onSaveContact?.({
      id: `ec_${Date.now()}`,
      name: ctName.trim(),
      relationship: ctRel.trim() || 'Caretaker',
      phone: ctPhone.trim(),
      email: ctEmail.trim().toLowerCase(),
      emailVerified: false,
      isPrimary: contacts.length === 0,
      sortOrder: contacts.length + 1,
    });
    setCtName('');
    setCtRel('');
    setCtPhone('');
    setCtEmail('');
    setShowAddContact(false);
  };

  const openEditCaller = () => {
    setCallerName(displayName === 'VocaBridge User' ? '' : displayName);
    setCallerEmail(displayCallerEmail);
    setCallerPhone(displayCallerPhone);
    setCallerAddress(displayAddress);
    setBloodGroup(displayBlood);
    setAllergies(displayAllergies);
    setNotes(displayNotes);
    setFormError('');
    setShowEditCaller((v) => !v);
  };

  return (
    <div className="sos-overlay" role="alertdialog" aria-modal="true" aria-label="Emergency SOS Help Card">
      <div className="sos-card">
        <button type="button" className="sos-close-btn" onClick={onClose} aria-label="Close SOS card">
          <X size={24} />
        </button>

        <div className="sos-banner">
          <AlertTriangle size={38} />
          <h1>EMERGENCY — NEED HELP</h1>
          <p>{displayName}</p>
        </div>

        {/* Live Notification Status */}
        {alertStatus && (
          <div className={`sos-status-banner ${alertStatus.ok ? 'is-ok' : 'is-warn'}`}>
            {alertStatus.ok ? <CheckCircle2 size={18} /> : <Bell size={18} />}
            <span>{alertStatus.text}</span>
          </div>
        )}

        <div className="sos-top-actions">
          <button
            type="button"
            className="sos-speak-btn"
            onClick={() => onSpeakEmergency(helpMessage)}
          >
            <Volume2 size={22} />
            <span>Speak Alert</span>
          </button>
          <button
            type="button"
            className="sos-loc-btn"
            onClick={handleShareLocation}
            disabled={locLoading}
          >
            <MapPin size={19} />
            <span>{locLoading ? 'Getting GPS…' : location ? 'GPS Ready ✓' : 'Add GPS'}</span>
          </button>
          <button
            type="button"
            className="sos-loc-btn"
            onClick={handleCopyAlert}
            title="Copy alert message to clipboard"
          >
            {copied ? <Check size={18} /> : <Copy size={18} />}
            <span>{copied ? 'Copied!' : 'Copy Alert'}</span>
          </button>
          {notifPerm !== 'granted' && notifPerm !== 'unsupported' && (
            <button
              type="button"
              className="sos-loc-btn"
              onClick={handleEnableNotifications}
            >
              <BellRing size={18} />
              <span>Enable Alerts</span>
            </button>
          )}
        </div>

        {/* Caller Details Card */}
        <div className="sos-medical-card">
          <div className="sos-med-head">
            <div className="sos-med-title">
              <User size={18} />
              <span>Caller Details</span>
            </div>
            <button type="button" className="sos-mini-btn" onClick={openEditCaller}>
              <Edit3 size={14} /> {showEditCaller ? 'Close' : 'Edit'}
            </button>
          </div>

          {!showEditCaller ? (
            <div className="sos-med-grid">
              <div><strong>Name:</strong> {displayName}</div>
              <div>
                <strong>Phone:</strong>{' '}
                {displayCallerPhone ? (
                  <a href={buildCallHref(displayCallerPhone)} className="sos-inline-link">
                    {displayCallerPhone}
                  </a>
                ) : (
                  <span style={{ opacity: 0.75 }}>Not set (tap Edit)</span>
                )}
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <strong>Email:</strong>{' '}
                {displayCallerEmail ? (
                  <a href={`mailto:${displayCallerEmail}`} className="sos-inline-link">
                    {displayCallerEmail}
                  </a>
                ) : (
                  <span style={{ opacity: 0.75 }}>Not set (tap Edit)</span>
                )}
              </div>
              {displayAddress && (
                <div style={{ gridColumn: '1 / -1' }}><strong>Address / Room:</strong> {displayAddress}</div>
              )}
              {displayBlood && <div><strong>Blood Group:</strong> {displayBlood}</div>}
              {displayAllergies && <div><strong>Allergies:</strong> {displayAllergies}</div>}
              {displayNotes && (
                <div style={{ gridColumn: '1 / -1' }}>
                  <HeartPulse size={14} style={{ verticalAlign: 'text-bottom', marginRight: 4 }} />
                  <strong>Notes:</strong> {displayNotes}
                </div>
              )}
              {location && (
                <div style={{ gridColumn: '1 / -1' }}>
                  <strong>Live GPS:</strong>{' '}
                  <a
                    href={`https://maps.google.com/?q=${location.lat},${location.lng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="sos-inline-link"
                  >
                    Open Map ({location.lat}, {location.lng})
                  </a>
                </div>
              )}
            </div>
          ) : (
            <form className="sos-inline-form" onSubmit={handleSaveCaller}>
              {formError && <p className="sos-form-err">{formError}</p>}
              <input className="text-input" placeholder="Caller full name" value={callerName} onChange={(e) => setCallerName(e.target.value)} />
              <div className="sos-two-col">
                <input className="text-input" type="email" placeholder="Caller email address" value={callerEmail} onChange={(e) => setCallerEmail(e.target.value)} />
                <input className="text-input" type="tel" placeholder="Caller phone (+91...)" value={callerPhone} onChange={(e) => setCallerPhone(e.target.value)} />
              </div>
              <input className="text-input" placeholder="Address / Hospital Room / Landmark" value={callerAddress} onChange={(e) => setCallerAddress(e.target.value)} />
              <div className="sos-two-col">
                <input className="text-input" placeholder="Blood group (e.g. O+)" value={bloodGroup} onChange={(e) => setBloodGroup(e.target.value)} />
                <input className="text-input" placeholder="Allergies" value={allergies} onChange={(e) => setAllergies(e.target.value)} />
              </div>
              <input className="text-input" placeholder="Medical notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
              <button type="submit" className="sos-save-btn">Save Caller Details</button>
            </form>
          )}
        </div>

        {/* Emergency Message Picker + Editable Text */}
        <div className="sos-medical-card">
          <div className="sos-med-title" style={{ marginBottom: 8 }}>
            <AlertTriangle size={17} />
            <span>Emergency Message to Send</span>
          </div>
          <div className="sos-msg-presets">
            {QUICK_SOS_MESSAGES.map((preset) => (
              <button
                key={preset}
                type="button"
                className={`sos-preset-chip ${helpMessage === preset ? 'active' : ''}`}
                onClick={() => setCustomMsg(preset)}
              >
                {preset}
              </button>
            ))}
          </div>
          <textarea
            className="sos-msg-input"
            rows={2}
            value={customMsg}
            onChange={(e) => setCustomMsg(e.target.value)}
            placeholder={defaultHelpMessage}
            aria-label="Emergency message to send with location"
          />
        </div>

        {/* Default Emergency Services: Police, Ambulance, Fire Office */}
        <div className="sos-contacts">
          <div className="sos-med-head" style={{ marginBottom: 8 }}>
            <h2 style={{ margin: 0 }}>Emergency Helplines (Default)</h2>
          </div>
          <div className="sos-services-grid">
            {DEFAULT_EMERGENCY_SERVICES.map((svc) => (
              <a
                key={svc.id}
                href={buildCallHref(svc.phone)}
                className={`sos-service-card tone-${svc.tone}`}
                aria-label={`Call ${svc.name} at ${svc.phone}`}
              >
                <div className="sos-svc-copy">
                  <strong>{svc.name}</strong>
                  <span>{svc.relationship}</span>
                </div>
                <span className="sos-svc-num">
                  <Phone size={15} /> {svc.phone}
                </span>
              </a>
            ))}
          </div>
        </div>

        {/* Real Caretaker Contacts */}
        <div className="sos-contacts">
          <div className="sos-med-head" style={{ marginBottom: 10 }}>
            <h2 style={{ margin: 0 }}>All Caretakers ({contacts.length})</h2>
            <button type="button" className="sos-mini-btn" onClick={() => { setCtError(''); setShowAddContact((v) => !v); }}>
              <UserPlus size={14} /> {showAddContact ? 'Close' : 'Add Caretaker'}
            </button>
          </div>

          {inlineSendResult && (
            <div
              className={`sos-status-banner ${inlineSendResult.ok ? 'is-ok' : 'is-warn'}`}
              role="status"
              style={{ marginBottom: 12 }}
            >
              {inlineSendResult.ok ? <CheckCircle2 size={18} /> : <Bell size={18} />}
              <span>{inlineSendResult.text}</span>
            </div>
          )}

          {showAddContact && (
            <form className="sos-inline-form" style={{ marginBottom: 12 }} onSubmit={handleQuickAddContact}>
              {ctError && <p className="sos-form-err">{ctError}</p>}
              <div className="sos-two-col">
                <input className="text-input" placeholder="Caretaker name *" value={ctName} onChange={(e) => setCtName(e.target.value)} required />
                <input className="text-input" placeholder="Relation (e.g. Mother)" value={ctRel} onChange={(e) => setCtRel(e.target.value)} />
              </div>
              <input className="text-input" type="tel" placeholder="Real phone number * (e.g. +919876543210)" value={ctPhone} onChange={(e) => setCtPhone(e.target.value)} required />
              <input className="text-input" type="email" placeholder="Caretaker email for alert signals (optional)" value={ctEmail} onChange={(e) => setCtEmail(e.target.value)} />
              <button type="submit" className="sos-save-btn">Save Real Caretaker Details</button>
            </form>
          )}

          {contacts.length > 0 ? (
            <div className="sos-contact-list">
              {contacts.map((c) => (
                <div key={c.id} className="sos-contact-row">
                  <div>
                    <strong>{c.name} {c.isPrimary ? '• Primary' : ''}</strong>
                    <span>{c.relationship || 'Caretaker'} • {c.phone}</span>
                    {c.email && (
                      <span className={`sos-email-pill ${c.emailVerified ? 'verified' : 'unverified'}`}>
                        {c.emailVerified ? <ShieldCheck size={12} /> : <Mail size={12} />}
                        {c.email} ({c.emailVerified ? 'Verified' : 'Unverified'})
                      </span>
                    )}
                    {!c.emailVerified && (
                      <button
                        type="button"
                        className="sos-verify-link"
                        onClick={() => {
                          setVerifyContactId(c.id);
                          setVerifyEmailInput(c.email || '');
                          setVerifyCodeInput('');
                          setVerifyMsg('');
                        }}
                      >
                        {c.email ? 'Verify email for auto-alerts' : '+ Add & verify alert email'}
                      </button>
                    )}
                  </div>
                  <div className="sos-contact-actions">
                    {c.email && (
                      <a
                        href={buildMailtoHref(c.email, `EMERGENCY ALERT: ${displayName}`, fullAlertBody)}
                        className="sos-action-link email"
                        title={`Email ${c.email}`}
                      >
                        <Mail size={16} /> Email
                      </a>
                    )}
                  </div>

                  {verifyContactId === c.id && (
                    <div className="sos-verify-box">
                      <div className="sos-two-col">
                        <input
                          className="text-input"
                          type="email"
                          placeholder="Caretaker email"
                          value={verifyEmailInput}
                          onChange={(e) => setVerifyEmailInput(e.target.value)}
                        />
                        <button
                          type="button"
                          className="sos-save-btn"
                          onClick={async () => {
                            if (!isValidEmail(verifyEmailInput)) {
                              setVerifyMsg('Enter a valid email address.');
                              return;
                            }
                            const res = await onSendEmailVerification?.(c.id, verifyEmailInput.trim());
                            if (res?.message) {
                              setVerifyMsg(res.devVerifyCode ? `${res.message} Code: ${res.devVerifyCode}` : res.message);
                            }
                          }}
                        >
                          Send Code
                        </button>
                      </div>
                      <div className="sos-two-col" style={{ marginTop: 6 }}>
                        <input
                          className="text-input"
                          inputMode="numeric"
                          maxLength={6}
                          placeholder="6-digit code"
                          value={verifyCodeInput}
                          onChange={(e) => setVerifyCodeInput(e.target.value)}
                        />
                        <button
                          type="button"
                          className="sos-save-btn"
                          onClick={async () => {
                            const ok = await onVerifyEmailCode?.(c.id, verifyCodeInput.trim());
                            if (ok) {
                              setVerifyContactId(null);
                              setVerifyMsg('');
                            }
                          }}
                        >
                          Verify Now
                        </button>
                      </div>
                      {verifyMsg && <p className="sos-verify-msg">{verifyMsg}</p>}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="sos-empty-note">
              No real caretaker phone number added yet. Tap <strong>Add Real Number</strong> above to add one (zero fake numbers are pre-filled).
            </p>
          )}
        </div>

        <p className="sos-honest-note">
          Live GPS location is requested automatically when Emergency is clicked.
          For automatic silent email alerts to verified caretakers,{' '}
          <button
            type="button"
            className="sos-inline-btn"
            onClick={onOpenApiSetup}
          >
            configure your Resend API Key or Gmail App Password
          </button>{' '}
          in <strong>Caregiver → SOS Contacts</strong>.
        </p>
      </div>
    </div>
  );
}
