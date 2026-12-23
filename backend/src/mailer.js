import nodemailer from 'nodemailer';

export function getEmailProvider() {
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    return 'smtp';
  }
  if (process.env.RESEND_API_KEY) {
    return 'resend';
  }
  return 'not_configured';
}

function getFromAddress() {
  return (
    process.env.ALERT_FROM_EMAIL ||
    process.env.SMTP_USER ||
    'onboarding@resend.dev'
  );
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function sendEmail({ to, subject, text, html }) {
  const provider = getEmailProvider();
  if (!to) {
    return { status: 'no_email', provider, reason: 'No caretaker email provided.' };
  }

  if (provider === 'resend') {
    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY.trim()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: getFromAddress(),
          to: [to],
          subject,
          text,
          html,
        }),
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        return {
          status: 'email_failed',
          provider: 'resend',
          reason: json?.message || `Resend error HTTP ${resp.status}`,
        };
      }
      return {
        status: 'email_sent',
        provider: 'resend',
        id: json?.id || '',
        reason: `Alert email sent via Resend to ${to}.`,
      };
    } catch (err) {
      return { status: 'email_failed', provider: 'resend', reason: err.message || 'Resend unreachable.' };
    }
  }

  if (provider === 'smtp') {
    try {
      const port = Number(process.env.SMTP_PORT || 465);
      const secure = process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465;
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST.trim(),
        port,
        secure,
        auth: {
          user: process.env.SMTP_USER.trim(),
          pass: process.env.SMTP_PASS.trim(),
        },
      });
      const info = await transporter.sendMail({
        from: `"VocaBridge Emergency" <${getFromAddress()}>`,
        to,
        subject,
        text,
        html,
      });
      return {
        status: 'email_sent',
        provider: 'smtp',
        id: info.messageId || '',
        reason: `Alert email sent via SMTP to ${to}.`,
      };
    } catch (err) {
      return { status: 'email_failed', provider: 'smtp', reason: err.message || 'SMTP send failed.' };
    }
  }

  return {
    status: 'not_configured',
    provider: 'not_configured',
    reason: 'Configure SMTP_HOST/SMTP_USER/SMTP_PASS (e.g. Gmail App Password) or RESEND_API_KEY in .env for automatic emails.',
  };
}

export async function sendVerificationCodeEmail({ to, caretakerName, code }) {
  const subject = 'VocaBridge — Verify Caretaker Emergency Email';
  const text = [
    `Hello ${caretakerName || 'Caretaker'},`,
    '',
    'Someone added this email to receive emergency alert signals from VocaBridge AAC.',
    `Your 6-digit verification code is: ${code}`,
    '',
    'This code expires in 15 minutes. If you did not expect this, ignore this email.',
  ].join('\n');

  const html = `
    <div style="font-family:Segoe UI,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:16px">
      <h2 style="margin:0 0 8px;color:#0f766e">VocaBridge Emergency Alert Verification</h2>
      <p style="color:#334155">Hello ${escapeHtml(caretakerName || 'Caretaker')},</p>
      <p style="color:#334155">Enter the 6-digit code below to verify this email for receiving real VocaBridge emergency alert signals:</p>
      <div style="margin:20px 0;padding:16px;text-align:center;font-size:28px;letter-spacing:8px;font-weight:800;background:#f0fdfa;color:#0f766e;border:2px dashed #14b8a6;border-radius:12px">
        ${escapeHtml(code)}
      </div>
      <p style="color:#64748b;font-size:13px">Expires in 15 minutes. If you did not request this, you can safely ignore this message.</p>
    </div>
  `;

  return sendEmail({ to, subject, text, html });
}

export async function sendCaretakerUserInfoEmail({
  to,
  caretakerName,
  userName,
  userEmail,
  preferredLanguage,
  bloodGroup,
  allergies,
  medicalNotes,
  qrShareUrl,
}) {
  const subject = `VocaBridge — Caretaker Verified & Profile Info for ${userName || 'User'}`;
  const langLabel = preferredLanguage === 'te' ? 'Telugu' : preferredLanguage === 'hi' ? 'Hindi' : 'English';
  const text = [
    `Hello ${caretakerName || 'Caretaker'},`,
    '',
    `Your email (${to}) is now verified as a caretaker for ${userName || 'a VocaBridge user'}.`,
    '',
    'User Profile & SOS Medical Information:',
    `Name: ${userName || 'VocaBridge User'}`,
    userEmail ? `Account Email: ${userEmail}` : null,
    `Preferred Language: ${langLabel}`,
    bloodGroup ? `Blood Group: ${bloodGroup}` : null,
    allergies ? `Allergies: ${allergies}` : null,
    medicalNotes ? `Medical Notes: ${medicalNotes}` : null,
    qrShareUrl ? `\nQR Communication Portal: ${qrShareUrl}` : null,
    '',
    'You will also receive real-time emergency alerts here whenever Emergency SOS is triggered.',
  ]
    .filter(Boolean)
    .join('\n');

  const html = `
    <div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #cbd5e1;border-radius:16px">
      <h2 style="margin:0 0 8px;color:#0f766e">Caretaker Email Verified — VocaBridge AAC</h2>
      <p style="color:#334155">Hello ${escapeHtml(caretakerName || 'Caretaker')},</p>
      <p style="color:#334155">Your email is now verified as a caretaker for <strong>${escapeHtml(userName || 'VocaBridge User')}</strong>. Here is their profile &amp; SOS medical card information:</p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:14px;margin:14px 0;color:#0f172a">
        <div><strong>Name:</strong> ${escapeHtml(userName || 'VocaBridge User')}</div>
        ${userEmail ? `<div><strong>Email:</strong> ${escapeHtml(userEmail)}</div>` : ''}
        <div><strong>Preferred Language:</strong> ${escapeHtml(langLabel)}</div>
        ${bloodGroup ? `<div><strong>Blood Group:</strong> ${escapeHtml(bloodGroup)}</div>` : ''}
        ${allergies ? `<div><strong>Allergies:</strong> ${escapeHtml(allergies)}</div>` : ''}
        ${medicalNotes ? `<div><strong>Medical Notes:</strong> ${escapeHtml(medicalNotes)}</div>` : ''}
      </div>
      ${
        qrShareUrl
          ? `<p style="margin:14px 0"><a href="${escapeHtml(qrShareUrl)}" style="display:inline-block;background:#0d9488;color:#ffffff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:600">Open QR Communication Portal</a></p>`
          : ''
      }
      <p style="color:#64748b;font-size:13px">You will also receive real-time emergency alerts here if Emergency SOS is activated.</p>
    </div>
  `;

  return sendEmail({ to, subject, text, html });
}

export async function sendEmergencyAlertEmail({
  to,
  caretakerName,
  callerName,
  callerEmail,
  callerPhone,
  callerAddress,
  bloodGroup,
  allergies,
  message,
  locationLat,
  locationLng,
}) {
  const mapsUrl =
    typeof locationLat === 'number' && typeof locationLng === 'number'
      ? `https://maps.google.com/?q=${locationLat},${locationLng}`
      : '';
  const timestamp = new Date().toLocaleString();
  const subject = `EMERGENCY ALERT: ${callerName} needs help now`;

  const text = [
    `EMERGENCY ALERT — VocaBridge AAC`,
    `Hello ${caretakerName || 'Caretaker'},`,
    ``,
    `Caller: ${callerName}`,
    callerEmail ? `Caller Email: ${callerEmail}` : null,
    callerPhone ? `Caller Phone: ${callerPhone}` : null,
    callerAddress ? `Address / Room: ${callerAddress}` : null,
    bloodGroup ? `Blood Group: ${bloodGroup}` : null,
    allergies ? `Allergies: ${allergies}` : null,
    `Message: ${message}`,
    `Time: ${timestamp}`,
    mapsUrl ? `Live GPS Map: ${mapsUrl}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  const html = `
    <div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:0 auto;border:3px solid #dc2626;border-radius:18px;overflow:hidden">
      <div style="background:#dc2626;color:#ffffff;padding:20px 24px">
        <h1 style="margin:0;font-size:22px">EMERGENCY ALERT — NEED HELP</h1>
        <p style="margin:6px 0 0;opacity:.92">VocaBridge Assistive Communication Signal</p>
      </div>
      <div style="padding:22px 24px;color:#0f172a;background:#ffffff">
        <p style="margin:0 0 12px">Hello <strong>${escapeHtml(caretakerName || 'Caretaker')}</strong>,</p>
        <div style="padding:14px 16px;background:#fef2f2;border-left:4px solid #dc2626;border-radius:8px;margin-bottom:16px;font-size:16px;font-weight:700;color:#7f1d1d">
          ${escapeHtml(message)}
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:14px">
          <tr><td style="padding:6px 0;color:#64748b;width:130px"><strong>Caller Name</strong></td><td>${escapeHtml(callerName)}</td></tr>
          ${callerEmail ? `<tr><td style="padding:6px 0;color:#64748b"><strong>Caller Email</strong></td><td><a href="mailto:${escapeHtml(callerEmail)}" style="color:#0f766e;font-weight:700">${escapeHtml(callerEmail)}</a></td></tr>` : ''}
          ${callerPhone ? `<tr><td style="padding:6px 0;color:#64748b"><strong>Caller Phone</strong></td><td><a href="tel:${escapeHtml(callerPhone)}" style="color:#0f766e;font-weight:700">${escapeHtml(callerPhone)}</a></td></tr>` : ''}
          ${callerAddress ? `<tr><td style="padding:6px 0;color:#64748b"><strong>Address / Room</strong></td><td>${escapeHtml(callerAddress)}</td></tr>` : ''}
          ${bloodGroup ? `<tr><td style="padding:6px 0;color:#64748b"><strong>Blood Group</strong></td><td>${escapeHtml(bloodGroup)}</td></tr>` : ''}
          ${allergies ? `<tr><td style="padding:6px 0;color:#64748b"><strong>Allergies</strong></td><td>${escapeHtml(allergies)}</td></tr>` : ''}
          <tr><td style="padding:6px 0;color:#64748b"><strong>Time</strong></td><td>${escapeHtml(timestamp)}</td></tr>
        </table>
        ${mapsUrl ? `<p style="margin:18px 0 0"><a href="${mapsUrl}" style="display:inline-block;padding:12px 18px;background:#0f766e;color:#fff;text-decoration:none;border-radius:10px;font-weight:700">Open Live GPS Location on Map</a></p>` : ''}
      </div>
    </div>
  `;

  return sendEmail({ to, subject, text, html });
}
