const nodemailer = require('nodemailer');

let customTransporter = null;

const isPlaceholderValue = (val) => {
  if (!val) return true;
  const lower = String(val).trim().toLowerCase();
  if (!lower) return true;
  return (
    lower.includes('your_gmail') ||
    lower.includes('your-email') ||
    lower.includes('your_app_password') ||
    lower.includes('your_brevo') ||
    lower.includes('your_verified') ||
    lower.includes('<') ||
    lower.includes('replace_with')
  );
};

/**
 * Resolve email provider credentials from environment variables.
 * - Local Development (NODE_ENV !== 'production'): prefers Gmail SMTP (GMAIL_USER + GMAIL_APP_PASSWORD),
 *   with optional Brevo/Resend/Webhook fallback if SMTP is not configured.
 * - Production (NODE_ENV === 'production'): prefers Brevo HTTP API (BREVO_API_KEY over HTTPS port 443),
 *   so Render Free Tier (which blocks SMTP ports 25/465/587) can reliably deliver OTP emails.
 */
const getEmailConfig = () => {
  const isProduction = process.env.NODE_ENV === 'production';
  const preferredProvider = (process.env.EMAIL_PROVIDER || 'auto').trim().toLowerCase();

  const user = (
    process.env.GMAIL_USER ||
    process.env.SMTP_USER ||
    process.env.EMAIL_USER ||
    ''
  ).trim();

  const rawPass = (
    process.env.GMAIL_APP_PASSWORD ||
    process.env.SMTP_PASS ||
    process.env.EMAIL_PASS ||
    ''
  ).trim();

  const host = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const port = parseInt(process.env.SMTP_PORT, 10) || (host === 'smtp.gmail.com' ? 465 : 587);
  const secure =
    process.env.SMTP_SECURE !== undefined
      ? process.env.SMTP_SECURE === 'true'
      : port === 465;

  // Gmail App Passwords are often copied with spaces ("abcd efgh ijkl mnop")
  const pass = host.includes('gmail') ? rawPass.replace(/\s+/g, '') : rawPass;

  const brevoApiKey = (process.env.BREVO_API_KEY || '').trim();
  const brevoSenderEmail = (process.env.BREVO_SENDER_EMAIL || '').trim();
  const brevoSenderName = (process.env.BREVO_SENDER_NAME || 'SmartCareer AI').trim();

  const from = (
    process.env.EMAIL_FROM ||
    (brevoSenderEmail ? `${brevoSenderName} <${brevoSenderEmail}>` : '') ||
    (user ? `SmartCareer AI <${user}>` : '')
  ).trim();

  const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
  const emailWebhookUrl = (process.env.EMAIL_WEBHOOK_URL || '').trim();
  const emailWebhookSecret = (process.env.EMAIL_WEBHOOK_SECRET || '').trim();

  return {
    isProduction,
    preferredProvider,
    user,
    pass,
    host,
    port,
    secure,
    from,
    brevoApiKey,
    brevoSenderEmail,
    brevoSenderName,
    resendApiKey,
    emailWebhookUrl,
    emailWebhookSecret
  };
};

const getOrderedProviders = (cfg = getEmailConfig()) => {
  const hasBrevo = !isPlaceholderValue(cfg.brevoApiKey);
  const hasResend = !isPlaceholderValue(cfg.resendApiKey);
  const hasWebhook = !isPlaceholderValue(cfg.emailWebhookUrl);
  const hasSmtp = !isPlaceholderValue(cfg.user) && !isPlaceholderValue(cfg.pass);

  if (cfg.preferredProvider === 'brevo') {
    return [
      hasBrevo ? 'brevo-https' : null,
      hasResend ? 'resend-https' : null,
      hasWebhook ? 'webhook-https' : null,
      hasSmtp ? 'smtp' : null
    ].filter(Boolean);
  }

  if (cfg.preferredProvider === 'smtp') {
    return [
      hasSmtp ? 'smtp' : null,
      hasBrevo ? 'brevo-https' : null,
      hasResend ? 'resend-https' : null,
      hasWebhook ? 'webhook-https' : null
    ].filter(Boolean);
  }

  if (cfg.isProduction) {
    return [
      hasBrevo ? 'brevo-https' : null,
      hasResend ? 'resend-https' : null,
      hasWebhook ? 'webhook-https' : null,
      hasSmtp ? 'smtp' : null
    ].filter(Boolean);
  }

  // Local development: keep Gmail SMTP primary, fall back to HTTPS APIs if SMTP isn't configured
  return [
    hasSmtp ? 'smtp' : null,
    hasBrevo ? 'brevo-https' : null,
    hasResend ? 'resend-https' : null,
    hasWebhook ? 'webhook-https' : null
  ].filter(Boolean);
};

const getEmailProviderStatus = () => {
  if (customTransporter) {
    return { configured: true, provider: 'test-transporter' };
  }
  const cfg = getEmailConfig();
  const providers = getOrderedProviders(cfg);
  if (providers.length === 0) {
    return { configured: false, provider: 'unconfigured' };
  }
  const primary = providers[0];
  return {
    configured: true,
    provider: primary === 'smtp' && cfg.host.includes('gmail') ? 'gmail-smtp' : primary
  };
};

/**
 * Returns true if valid SMTP/Gmail or HTTPS email API credentials are configured.
 */
const isEmailConfigured = () => getEmailProviderStatus().configured;

/**
 * Override Nodemailer transporter (for automated tests).
 */
const setTransporterForTesting = (transporter) => {
  customTransporter = transporter;
};

const escapeHtml = (str = '') =>
  String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const parseFromField = (fromStr, fallbackEmail, fallbackName = 'SmartCareer AI') => {
  const trimmed = (fromStr || '').trim();
  const match = trimmed.match(/^(.*?)\s*<([^>]+)>$/);
  if (match) {
    return {
      name: match[1].replace(/^"|"$/g, '').trim() || fallbackName,
      email: match[2].trim()
    };
  }
  if (trimmed.includes('@')) {
    return { name: fallbackName, email: trimmed };
  }
  if (fallbackEmail && fallbackEmail.includes('@')) {
    return { name: fallbackName, email: fallbackEmail.trim() };
  }
  return null;
};

const createTransporter = (cfg) => {
  if (customTransporter) return customTransporter;

  if (isPlaceholderValue(cfg.user) || isPlaceholderValue(cfg.pass)) {
    const err = new Error(
      'Email OTP service is not configured. Set BREVO_API_KEY + BREVO_SENDER_EMAIL in production (or GMAIL_USER + GMAIL_APP_PASSWORD locally).'
    );
    err.code = 'EMAIL_NOT_CONFIGURED';
    err.statusCode = 503;
    throw err;
  }

  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: { user: cfg.user, pass: cfg.pass },
    connectionTimeout: 12000,
    greetingTimeout: 12000,
    socketTimeout: 15000
  });
};

const createPublicEmailError = (message, code, statusCode = 502, retryable = false) => {
  const err = new Error(message);
  err.code = code;
  err.statusCode = statusCode;
  err.retryable = retryable;
  return err;
};

const sendViaBrevo = async ({ cfg, to, subject, text, html, role }) => {
  const sender = parseFromField(
    cfg.from,
    cfg.brevoSenderEmail || cfg.user,
    cfg.brevoSenderName || 'SmartCareer AI'
  );

  if (!sender || !sender.email || isPlaceholderValue(sender.email)) {
    throw createPublicEmailError(
      'Brevo sender email is not configured. Set BREVO_SENDER_EMAIL (or EMAIL_FROM) to a verified sender address in Brevo.',
      'EMAIL_SENDER_NOT_CONFIGURED',
      503,
      false
    );
  }

  let res;
  try {
    res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'api-key': cfg.brevoApiKey
      },
      body: JSON.stringify({
        sender,
        to: [{ email: to }],
        subject,
        textContent: text,
        htmlContent: html,
        tags: ['otp-verification', role]
      }),
      signal: AbortSignal.timeout(15000)
    });
  } catch (networkErr) {
    if (networkErr.name === 'TimeoutError' || networkErr.name === 'AbortError') {
      throw createPublicEmailError(
        'Email delivery request timed out. Please try again.',
        'EMAIL_TIMEOUT',
        504,
        true
      );
    }
    throw createPublicEmailError(
      'Unable to reach the email delivery service right now. Please try again.',
      'EMAIL_NETWORK_ERROR',
      502,
      true
    );
  }

  if (!res.ok) {
    const errPayload = await res.json().catch(() => null);
    const providerCode = errPayload?.code ? String(errPayload.code) : '';
    const providerMsg = errPayload?.message ? String(errPayload.message) : '';

    // Log safe diagnostic summary only (never log API keys or request headers)
    console.error(`Brevo API error (${res.status}) ${providerCode}: ${providerMsg}`);

    if (res.status === 401 || res.status === 403) {
      throw createPublicEmailError(
        'Email service authentication failed. Please verify the Brevo API key configuration.',
        'EMAIL_AUTH_FAILED',
        502,
        false
      );
    }

    if (res.status === 429) {
      throw createPublicEmailError(
        'Email delivery rate limit reached. Please wait a few minutes and try again.',
        'EMAIL_RATE_LIMITED',
        429,
        false
      );
    }

    if (res.status === 400 && /sender/i.test(`${providerCode} ${providerMsg}`)) {
      throw createPublicEmailError(
        'Sender email is not verified in Brevo. Please verify your sender address in Brevo Senders & IP settings.',
        'EMAIL_SENDER_UNVERIFIED',
        502,
        false
      );
    }

    if (res.status >= 500) {
      throw createPublicEmailError(
        'Email delivery provider is temporarily unavailable. Please try again.',
        'EMAIL_PROVIDER_UNAVAILABLE',
        502,
        true
      );
    }

    throw createPublicEmailError(
      'Unable to send verification OTP email. Please verify your email address and try again.',
      'EMAIL_SEND_FAILED',
      502,
      false
    );
  }

  const data = await res.json().catch(() => ({}));
  return { sent: true, provider: 'brevo-https', messageId: data.messageId || 'brevo' };
};

const sendViaResend = async ({ cfg, to, subject, text, html }) => {
  const fromValue =
    cfg.from ||
    (cfg.user ? `SmartCareer AI <${cfg.user}>` : 'SmartCareer AI <onboarding@resend.dev>');

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.resendApiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: fromValue,
      to: [to],
      subject,
      text,
      html
    }),
    signal: AbortSignal.timeout(15000)
  });

  if (!res.ok) {
    console.error(`Resend API error (${res.status})`);
    throw createPublicEmailError(
      'Unable to send verification OTP email via fallback provider.',
      'EMAIL_SEND_FAILED',
      502,
      res.status >= 500
    );
  }
  const data = await res.json().catch(() => ({}));
  return { sent: true, provider: 'resend-https', messageId: data.id || 'resend' };
};

const sendViaWebhook = async ({ cfg, to, subject, text, html, otp }) => {
  const res = await fetch(cfg.emailWebhookUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(cfg.emailWebhookSecret ? { 'x-webhook-secret': cfg.emailWebhookSecret } : {})
    },
    body: JSON.stringify({
      secret: cfg.emailWebhookSecret || undefined,
      to,
      subject,
      text,
      html,
      otp
    }),
    signal: AbortSignal.timeout(15000)
  });

  if (!res.ok) {
    console.error(`Email webhook error (${res.status})`);
    throw createPublicEmailError(
      'Unable to send verification OTP email via webhook provider.',
      'EMAIL_SEND_FAILED',
      502,
      res.status >= 500
    );
  }
  return { sent: true, provider: 'webhook-https', messageId: `webhook-${Date.now()}` };
};

const sendViaSmtp = async ({ cfg, to, subject, text, html }) => {
  try {
    const transporter = createTransporter(cfg);
    const info = await transporter.sendMail({
      from: cfg.from || 'SmartCareer AI <no-reply@smartcareer.ai>',
      to,
      subject,
      text,
      html
    });
    return {
      sent: true,
      provider: customTransporter ? 'test-transporter' : 'gmail-smtp',
      messageId: info.messageId
    };
  } catch (err) {
    console.error('SMTP OTP delivery failed:', err.code || err.message);
    if (err.code === 'EMAIL_NOT_CONFIGURED') {
      throw err;
    }
    if (err.code === 'EAUTH' || err.responseCode === 535) {
      throw createPublicEmailError(
        'Gmail SMTP authentication failed. Check GMAIL_USER and your 16-character Gmail App Password.',
        'EMAIL_AUTH_FAILED',
        502,
        false
      );
    }
    if (err.code === 'ETIMEDOUT' || err.code === 'ECONNECTION' || err.code === 'ESOCKET') {
      throw createPublicEmailError(
        'SMTP connection timed out. On Render Free Tier, configure BREVO_API_KEY and BREVO_SENDER_EMAIL for HTTPS email delivery.',
        'SMTP_BLOCKED_OR_TIMEOUT',
        502,
        true
      );
    }
    throw createPublicEmailError(
      'Unable to send verification OTP email right now. Please try again.',
      'EMAIL_SEND_FAILED',
      502,
      true
    );
  }
};

/**
 * Send a 6-digit registration OTP to the user's Gmail/email inbox.
 */
const sendRegistrationOtpEmail = async ({ to, name, role = 'candidate', otp, expiresInMinutes = 10 }) => {
  const cfg = getEmailConfig();
  const portalLabel = role === 'recruiter' ? 'Recruiter & Hiring Portal' : 'Candidate Career Portal';
  const safeName = escapeHtml(name || 'there');
  const safeOtp = escapeHtml(otp);
  const safePortal = escapeHtml(portalLabel);

  const subject = `${otp} is your SmartCareer AI verification code (${portalLabel})`;

  const text = [
    `Hi ${name || 'there'},`,
    '',
    `Your verification code for creating an account on the ${portalLabel} is: ${otp}`,
    '',
    `This OTP is valid for ${expiresInMinutes} minutes. Do not share this code with anyone.`,
    '',
    'If you did not request this account registration, you can safely ignore this email.',
    '',
    '— SmartCareer AI Team'
  ].join('\n');

  const html = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 520px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 14px; overflow: hidden;">
      <div style="background: linear-gradient(135deg, #7c3aed, #4f46e5); padding: 24px 28px; color: #ffffff;">
        <h1 style="margin: 0; font-size: 20px; font-weight: 700;">SmartCareer AI</h1>
        <p style="margin: 6px 0 0; font-size: 13px; opacity: 0.9;">${safePortal} • Email Verification</p>
      </div>
      <div style="padding: 28px; color: #1e293b;">
        <p style="margin: 0 0 14px; font-size: 15px;">Hi <strong>${safeName}</strong>,</p>
        <p style="margin: 0 0 20px; font-size: 14px; line-height: 1.6; color: #475569;">
          Use the One-Time Password (OTP) below to verify your email address and complete your <strong>${safePortal}</strong> registration:
        </p>
        <div style="background: #f8fafc; border: 1px dashed #7c3aed; border-radius: 10px; padding: 18px; text-align: center; margin: 20px 0;">
          <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 1.5px; color: #64748b; margin-bottom: 6px;">Verification OTP</div>
          <div style="font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #4f46e5; font-family: monospace;">${safeOtp}</div>
        </div>
        <p style="margin: 0 0 12px; font-size: 13px; color: #64748b;">
          This code will expire in <strong>${expiresInMinutes} minutes</strong>. For your security, please do not share this OTP with anyone.
        </p>
        <p style="margin: 0; font-size: 12px; color: #94a3b8;">
          If you did not initiate this request, you can safely ignore this email — no account will be created.
        </p>
      </div>
    </div>
  `;

  if (customTransporter) {
    return await sendViaSmtp({ cfg, to, subject, text, html });
  }

  const providers = getOrderedProviders(cfg);
  if (providers.length === 0) {
    throw createPublicEmailError(
      'Email OTP service is not configured. Set BREVO_API_KEY + BREVO_SENDER_EMAIL in production (or GMAIL_USER + GMAIL_APP_PASSWORD locally).',
      'EMAIL_NOT_CONFIGURED',
      503,
      false
    );
  }

  let lastError = null;
  for (let i = 0; i < providers.length; i += 1) {
    const provider = providers[i];
    // On Render Free Tier (NODE_ENV=production), do not mask HTTPS API errors by falling back to blocked SMTP
    if (i > 0 && cfg.isProduction && provider === 'smtp') {
      break;
    }

    try {
      if (provider === 'brevo-https') {
        return await sendViaBrevo({ cfg, to, subject, text, html, role });
      }
      if (provider === 'resend-https') {
        return await sendViaResend({ cfg, to, subject, text, html });
      }
      if (provider === 'webhook-https') {
        return await sendViaWebhook({ cfg, to, subject, text, html, otp });
      }
      if (provider === 'smtp') {
        return await sendViaSmtp({ cfg, to, subject, text, html });
      }
    } catch (err) {
      lastError = err;
      if (!err.retryable || i === providers.length - 1) {
        throw err;
      }
      console.warn(`Primary email provider (${provider}) failed transiently; trying fallback provider.`);
    }
  }

  throw lastError;
};

module.exports = {
  getEmailConfig,
  getEmailProviderStatus,
  isEmailConfigured,
  setTransporterForTesting,
  sendRegistrationOtpEmail
};
