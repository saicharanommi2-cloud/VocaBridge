import React, { useState, useEffect } from 'react';
import { KeyRound, Mail, CheckCircle2, AlertCircle, Send } from 'lucide-react';
import {
  getAlertConfig,
  saveAlertConfig,
  sendTestAlertEmail,
  requestBrowserLocation,
} from '../../services/emergency';

export function AlertApiConfigCard({ activeProfileId, settings, onNotify }) {
  const [providerTab, setProviderTab] = useState('resend'); // 'resend' | 'smtp'
  const [config, setConfig] = useState(null);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [statusOk, setStatusOk] = useState(true);

  const [resendKey, setResendKey] = useState('');
  const [fromEmail, setFromEmail] = useState('');
  const [smtpHost, setSmtpHost] = useState('smtp.gmail.com');
  const [smtpPort, setSmtpPort] = useState('465');
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPass, setSmtpPass] = useState('');
  const [fast2smsKey, setFast2smsKey] = useState('');

  useEffect(() => {
    let active = true;
    getAlertConfig().then((cfg) => {
      if (!active || !cfg) return;
      setConfig(cfg);
      setFromEmail(cfg.alertFromEmail || '');
      setSmtpHost(cfg.smtpHost || 'smtp.gmail.com');
      setSmtpPort(cfg.smtpPort || '465');
      setSmtpUser(cfg.smtpUser || '');
      if (cfg.emailProvider === 'smtp') setProviderTab('smtp');
    });
    return () => {
      active = false;
    };
  }, [activeProfileId]);

  const handleSave = async (e) => {
    e.preventDefault();
    setStatusMsg('');
    setBusy(true);
    try {
      const payload = {};
      if (providerTab === 'resend') {
        if (resendKey.trim()) payload.RESEND_API_KEY = resendKey.trim();
        payload.ALERT_FROM_EMAIL = fromEmail.trim();
        // Clear SMTP if switching explicitly to Resend with a key
        if (resendKey.trim()) {
          payload.SMTP_USER = '';
          payload.SMTP_PASS = '';
        }
      } else {
        payload.SMTP_HOST = smtpHost.trim() || 'smtp.gmail.com';
        payload.SMTP_PORT = smtpPort.trim() || '465';
        payload.SMTP_SECURE = smtpPort.trim() === '465' ? 'true' : 'false';
        payload.SMTP_USER = smtpUser.trim();
        if (smtpPass.trim()) payload.SMTP_PASS = smtpPass.trim();
        payload.ALERT_FROM_EMAIL = fromEmail.trim() || smtpUser.trim();
      }
      if (fast2smsKey.trim()) {
        payload.FAST2SMS_API_KEY = fast2smsKey.trim();
      }
      const res = await saveAlertConfig(payload);
      setConfig(res.config);
      setResendKey('');
      setSmtpPass('');
      setFast2smsKey('');
      setStatusOk(true);
      setStatusMsg(
        res.config.autoEmailConfigured
          ? `Saved! Live email provider active: ${res.config.emailProvider.toUpperCase()}.`
          : 'Configuration saved.'
      );
      onNotify?.('Alert API configuration saved on server.', 'success');
    } catch (err) {
      setStatusOk(false);
      setStatusMsg(err.message || 'Could not save API keys.');
    } finally {
      setBusy(false);
    }
  };

  const handleTestEmail = async () => {
    if (!activeProfileId) {
      setStatusOk(false);
      setStatusMsg('Please sign in first to send a test alert email.');
      return;
    }
    setTesting(true);
    setStatusMsg('');
    try {
      const pos = await requestBrowserLocation(4000);
      const res = await sendTestAlertEmail({
        profileId: activeProfileId,
        callerEmail: settings?.callerEmail || '',
        callerPhone: settings?.callerPhone || '',
        callerAddress: settings?.callerAddress || '',
        locationLat: pos?.lat ?? null,
        locationLng: pos?.lng ?? null,
      });
      setStatusOk(true);
      setStatusMsg(res.message || `Test alert email sent to ${res.to}!`);
      onNotify?.('Real test alert email sent!', 'success');
    } catch (err) {
      setStatusOk(false);
      setStatusMsg(err.message || 'Test email failed. Check API key and verified caretaker email.');
    } finally {
      setTesting(false);
    }
  };

  return (
    <section className="panel-card">
      <div className="panel-header" style={{ marginBottom: 8 }}>
        <div className="section-title-row">
          <KeyRound size={20} />
          <h2 className="section-title">Email &amp; Alert API Keys</h2>
        </div>
        <span className={`pill-tag ${config?.autoEmailConfigured ? 'pill-green' : 'pill-amber'}`}>
          {config?.autoEmailConfigured
            ? `Active: ${config.emailProvider.toUpperCase()}`
            : 'Not Configured'}
        </span>
      </div>

      <p className="muted-note" style={{ marginTop: 0, marginBottom: 12 }}>
        Keys are saved locally inside <code>server/data/alert_config.json</code> (gitignored, never sent back to the browser) and activate immediately with no restart needed.
      </p>

      <div className="segmented-row" style={{ marginBottom: 12 }}>
        <button
          type="button"
          className={`seg-btn ${providerTab === 'resend' ? 'active' : ''}`}
          onClick={() => setProviderTab('resend')}
        >
          Resend API Key
        </button>
        <button
          type="button"
          className={`seg-btn ${providerTab === 'smtp' ? 'active' : ''}`}
          onClick={() => setProviderTab('smtp')}
        >
          Gmail / SMTP
        </button>
      </div>

      <form onSubmit={handleSave}>
        {providerTab === 'resend' ? (
          <>
            <div className="setting-group">
              <label className="setting-label">
                Resend API Key {config?.hasResendKey ? '(Already saved — enter to replace)' : '*'}
              </label>
              <input
                className="text-input"
                type="password"
                value={resendKey}
                onChange={(e) => setResendKey(e.target.value)}
                placeholder="re_xxxxxxxxxxxxxxxxx"
              />
            </div>
            <div className="setting-group">
              <label className="setting-label">From Email (optional)</label>
              <input
                className="text-input"
                type="email"
                value={fromEmail}
                onChange={(e) => setFromEmail(e.target.value)}
                placeholder="onboarding@resend.dev or alerts@yourdomain.com"
              />
            </div>
          </>
        ) : (
          <>
            <div className="form-grid">
              <div className="setting-group">
                <label className="setting-label">SMTP Host</label>
                <input
                  className="text-input"
                  value={smtpHost}
                  onChange={(e) => setSmtpHost(e.target.value)}
                  placeholder="smtp.gmail.com"
                />
              </div>
              <div className="setting-group">
                <label className="setting-label">Port</label>
                <input
                  className="text-input"
                  value={smtpPort}
                  onChange={(e) => setSmtpPort(e.target.value)}
                  placeholder="465"
                />
              </div>
            </div>
            <div className="setting-group">
              <label className="setting-label">Gmail / SMTP Email *</label>
              <input
                className="text-input"
                type="email"
                value={smtpUser}
                onChange={(e) => setSmtpUser(e.target.value)}
                placeholder="your_email@gmail.com"
              />
            </div>
            <div className="setting-group">
              <label className="setting-label">
                App Password {config?.hasSmtpPass ? '(Already saved — enter to replace)' : '*'}
              </label>
              <input
                className="text-input"
                type="password"
                value={smtpPass}
                onChange={(e) => setSmtpPass(e.target.value)}
                placeholder="16-character Gmail App Password"
              />
            </div>
          </>
        )}

        <div className="setting-group">
          <label className="setting-label">
            Optional: Fast2SMS API Key {config?.hasFast2SmsKey ? '(Saved)' : '(for silent India SMS)'}
          </label>
          <input
            className="text-input"
            type="password"
            value={fast2smsKey}
            onChange={(e) => setFast2smsKey(e.target.value)}
            placeholder="Paste Fast2SMS key (optional)"
          />
        </div>

        {statusMsg && (
          <div className={`auth-alert ${statusOk ? 'is-success' : 'is-error'}`} style={{ marginBottom: 12 }}>
            {statusOk ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>{statusMsg}</span>
          </div>
        )}

        <div className="inline-actions">
          <button type="submit" className="sb-btn sb-btn-primary" disabled={busy}>
            <Mail size={16} />
            <span>{busy ? 'Saving…' : 'Save API Keys'}</span>
          </button>
          <button
            type="button"
            className="btn-outline"
            onClick={handleTestEmail}
            disabled={testing || !config?.autoEmailConfigured}
          >
            <Send size={16} />
            <span>{testing ? 'Sending…' : 'Send Test Alert Email (with GPS)'}</span>
          </button>
        </div>
      </form>
    </section>
  );
}
