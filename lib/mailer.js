const nodemailer = require('nodemailer');
const { query } = require('./db');

let cachedTransporter = null;

function isSmtpConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_HOST.trim());
}

function getTransporter() {
  if (!isSmtpConfigured()) return null;
  if (cachedTransporter) return cachedTransporter;

  const port = Number(process.env.SMTP_PORT || 587);
  const secure =
    process.env.SMTP_SECURE === 'true' ||
    process.env.SMTP_SECURE === '1' ||
    port === 465;

  cachedTransporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST.trim(),
    port,
    secure,
    auth: process.env.SMTP_USER
      ? {
          user: process.env.SMTP_USER.trim(),
          pass: process.env.SMTP_PASS || '',
        }
      : undefined,
  });

  return cachedTransporter;
}

function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDateTimeDE(isoString) {
  try {
    return new Intl.DateTimeFormat('de-DE', {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Europe/Berlin',
    }).format(new Date(isoString));
  } catch {
    return String(isoString);
  }
}

function formatEur(value) {
  return `${Number(value || 0).toFixed(2).replace('.', ',')} €`;
}

function wrapBordeauxHtml({ preheader, badge, headline, bodyHtml, footerNote }) {
  const appUrl = process.env.APP_URL || 'https://lastcall.vercel.app';
  return `<!DOCTYPE html>
<html lang="de">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(headline)}</title>
</head>
<body style="margin:0;padding:0;background-color:#050507;font-family:-apple-system,BlinkMacSystemFont,'Inter','Segoe UI',Roboto,sans-serif;color:#f5f5f7;">
  <span style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader || headline)}</span>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#050507;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#151516;border:1px solid #2c2c2e;border-radius:20px;overflow:hidden;">
          <tr>
            <td style="padding:28px 32px 20px;background:linear-gradient(135deg,#2a0815 0%,#151516 65%,#1c0d24 100%);border-bottom:1px solid #2c2c2e;">
              <div style="font-size:12px;letter-spacing:0.18em;text-transform:uppercase;color:#ff375f;font-weight:700;margin-bottom:8px;">
                LAST CALL &bull; ${escapeHtml(badge || 'BEAUTY DEALS')}
              </div>
              <h1 style="margin:0;font-size:24px;line-height:1.25;font-weight:700;color:#ffffff;">
                ${escapeHtml(headline)}
              </h1>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 32px;font-size:15px;line-height:1.6;color:#d1d1d6;">
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px;background-color:#0e0e10;border-top:1px solid #262629;font-size:12px;line-height:1.5;color:#8e8e93;">
              ${footerNote ? `<p style="margin:0 0 8px 0;">${footerNote}</p>` : ''}
              <p style="margin:0;">
                LAST CALL &mdash; Beauty-Termine &amp; Last-Minute-Deals &middot;
                <a href="${escapeHtml(appUrl)}" style="color:#ff375f;text-decoration:none;">Zur Plattform</a>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

async function logEmailAttempt({
  recipientEmail,
  subject,
  templateType,
  status,
  providerMessageId = null,
  errorMessage = null,
  previewText = '',
}) {
  try {
    await query(
      `INSERT INTO email_logs (
         recipient_email, subject, template_type, status,
         provider_message_id, error_message, preview_text
       ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        String(recipientEmail || '').trim().toLowerCase(),
        String(subject || '').slice(0, 300),
        String(templateType || 'generic'),
        status,
        providerMessageId,
        errorMessage ? String(errorMessage).slice(0, 1000) : null,
        String(previewText || '').slice(0, 1000),
      ]
    );
  } catch (err) {
    console.error('[MAILER] Konnte email_logs nicht schreiben:', err.message);
  }
}

async function sendEmail({ to, subject, templateType, html, text, previewText }) {
  const from = process.env.SMTP_FROM || 'LAST CALL <no-reply@lastcall-beauty.de>';
  const preview = previewText || text || subject;

  if (!isSmtpConfigured()) {
    console.log('\n==============================================================');
    console.log(`[MAILER dev_console] Template: ${templateType}`);
    console.log(`An:      ${to}`);
    console.log(`Betreff: ${subject}`);
    console.log(`Vorschau:\n${preview}`);
    console.log('==============================================================\n');

    await logEmailAttempt({
      recipientEmail: to,
      subject,
      templateType,
      status: 'dev_console',
      providerMessageId: `dev-${Date.now()}`,
      previewText: preview,
    });

    return { status: 'dev_console', messageId: `dev-${Date.now()}` };
  }

  try {
    const transporter = getTransporter();
    const info = await transporter.sendMail({
      from,
      to,
      subject,
      text: text || preview,
      html,
    });

    await logEmailAttempt({
      recipientEmail: to,
      subject,
      templateType,
      status: 'sent',
      providerMessageId: info.messageId || null,
      previewText: preview,
    });

    return { status: 'sent', messageId: info.messageId };
  } catch (err) {
    console.error(`[MAILER] Versand fehlgeschlagen (${templateType} -> ${to}):`, err.message);
    await logEmailAttempt({
      recipientEmail: to,
      subject,
      templateType,
      status: 'failed',
      errorMessage: err.message,
      previewText: preview,
    });

    return { status: 'failed', error: err.message };
  }
}

// ============================================================================
// Spezialisierte E-Mail-Templates
// ============================================================================

async function sendVerificationCodeEmail({ to, fullName, code }) {
  const subject = `Dein LAST CALL Verifizierungscode: ${code}`;
  const previewText = `Hallo ${fullName}, dein 6-stelliger LAST CALL Code lautet ${code} (15 Minuten gültig).`;
  const html = wrapBordeauxHtml({
    preheader: previewText,
    badge: 'E-MAIL-BESTÄTIGUNG',
    headline: 'Bestätige deine E-Mail-Adresse',
    bodyHtml: `
      <p style="margin:0 0 16px 0;">Hallo <strong style="color:#ffffff;">${escapeHtml(fullName)}</strong>,</p>
      <p style="margin:0 0 20px 0;">willkommen bei <strong>LAST CALL</strong>! Gib diesen 6-stelligen Code direkt im Verifizierungsfenster ein, um deinen Account zu aktivieren:</p>
      <div style="text-align:center;margin:24px 0;">
        <div style="display:inline-block;padding:16px 32px;background:linear-gradient(135deg,#7a1438,#ff375f);border-radius:14px;font-family:'SF Mono','JetBrains Mono',Consolas,monospace;font-size:32px;font-weight:700;letter-spacing:0.28em;color:#ffffff;">
          ${escapeHtml(code)}
        </div>
      </div>
      <p style="margin:0;font-size:13px;color:#a1a1aa;">Der Code ist <strong>15 Minuten</strong> gültig. Falls du dich nicht registriert hast, kannst du diese E-Mail ignorieren.</p>
    `,
    footerNote: 'Aus Sicherheitsgründen teile diesen Code bitte mit niemandem.',
  });

  return sendEmail({ to, subject, templateType: 'email_verify', html, text: previewText, previewText });
}

async function sendPasswordResetEmail({ to, fullName, code }) {
  const subject = `Passwort zurücksetzen – Code: ${code}`;
  const previewText = `Hallo ${fullName}, dein 6-stelliger Code zum Zurücksetzen deines LAST CALL Passworts lautet ${code} (15 Minuten gültig).`;
  const html = wrapBordeauxHtml({
    preheader: previewText,
    badge: 'PASSWORT-RESET',
    headline: 'Neues Passwort festlegen',
    bodyHtml: `
      <p style="margin:0 0 16px 0;">Hallo <strong style="color:#ffffff;">${escapeHtml(fullName)}</strong>,</p>
      <p style="margin:0 0 20px 0;">für deinen LAST CALL Account wurde ein Passwort-Reset angefordert. Verwende diesen 6-stelligen Sicherheitscode:</p>
      <div style="text-align:center;margin:24px 0;">
        <div style="display:inline-block;padding:16px 32px;background:linear-gradient(135deg,#5a1030,#bf48ff);border-radius:14px;font-family:'SF Mono','JetBrains Mono',Consolas,monospace;font-size:32px;font-weight:700;letter-spacing:0.28em;color:#ffffff;">
          ${escapeHtml(code)}
        </div>
      </div>
      <p style="margin:0;font-size:13px;color:#a1a1aa;">Der Code läuft in <strong>15 Minuten</strong> ab. Wenn du das nicht warst, bleibt dein Passwort unverändert.</p>
    `,
  });

  return sendEmail({ to, subject, templateType: 'password_reset', html, text: previewText, previewText });
}

async function sendBookingConfirmationCustomer({ booking, deal, studio }) {
  const when = formatDateTimeDE(deal.appointment_time);
  const subject = `Buchung bestätigt (${booking.booking_code}) – ${deal.title}`;
  const previewText = `Buchungscode ${booking.booking_code}: ${deal.title} bei ${studio.studio_name} am ${when} für ${formatEur(booking.price_eur)} (Bezahlung vor Ort).`;

  const html = wrapBordeauxHtml({
    preheader: previewText,
    badge: 'BUCHUNGSBESTÄTIGUNG',
    headline: 'Dein Beauty-Termin ist reserviert!',
    bodyHtml: `
      <p style="margin:0 0 16px 0;">Hallo <strong style="color:#ffffff;">${escapeHtml(booking.customer_name)}</strong>,</p>
      <p style="margin:0 0 20px 0;">deine Buchung bei <strong style="color:#ffffff;">${escapeHtml(studio.studio_name)}</strong> wurde verbindlich bestätigt.</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#1d1d1f;border:1px solid #2c2c2e;border-radius:14px;padding:18px;margin-bottom:20px;">
        <tr><td style="padding:6px 14px;color:#a1a1aa;font-size:13px;">Buchungscode</td><td style="padding:6px 14px;color:#ff375f;font-family:monospace;font-weight:700;font-size:16px;text-align:right;">${escapeHtml(booking.booking_code)}</td></tr>
        <tr><td style="padding:6px 14px;color:#a1a1aa;font-size:13px;">Behandlung</td><td style="padding:6px 14px;color:#ffffff;font-weight:600;text-align:right;">${escapeHtml(deal.title)}</td></tr>
        <tr><td style="padding:6px 14px;color:#a1a1aa;font-size:13px;">Termin</td><td style="padding:6px 14px;color:#ffffff;text-align:right;">${escapeHtml(when)} (${deal.duration_min} Min.)</td></tr>
        <tr><td style="padding:6px 14px;color:#a1a1aa;font-size:13px;">Studio</td><td style="padding:6px 14px;color:#ffffff;text-align:right;">${escapeHtml(studio.studio_name)}${studio.city ? `, ${escapeHtml(studio.city)}` : ''}</td></tr>
        ${studio.address ? `<tr><td style="padding:6px 14px;color:#a1a1aa;font-size:13px;">Adresse</td><td style="padding:6px 14px;color:#d1d1d6;text-align:right;">${escapeHtml(studio.address)}</td></tr>` : ''}
        <tr><td style="padding:6px 14px;color:#a1a1aa;font-size:13px;">Preis</td><td style="padding:6px 14px;color:#ffffff;font-weight:700;font-size:16px;text-align:right;">${escapeHtml(formatEur(booking.price_eur))}</td></tr>
      </table>
      <div style="padding:14px 16px;background-color:rgba(122,20,56,0.22);border:1px solid rgba(255,55,95,0.35);border-radius:12px;color:#ffd6e0;font-size:13px;">
        <strong>Bezahlung vor Ort im Studio:</strong> Du zahlst den Betrag bequem direkt nach deinem Termin im Studio (bar oder Karte je nach Studio).
      </div>
    `,
    footerNote: 'In deinem Kundenbereich auf LAST CALL kannst du den Termin als .ics-Kalenderdatei speichern oder bei Bedarf stornieren.',
  });

  return sendEmail({
    to: booking.customer_email,
    subject,
    templateType: 'booking_confirmation_customer',
    html,
    text: previewText,
    previewText,
  });
}

async function sendBookingNotificationStudio({ to, booking, deal, studio }) {
  const when = formatDateTimeDE(deal.appointment_time);
  const typeLabel =
    booking.booking_type === 'last_minute'
      ? 'Last-Minute (10,1 %)'
      : booking.booking_type === 'neukunde'
        ? 'Neukunde (10,0 %)'
        : 'Folgetermin (5,0 %)';
  const subject = `Neue Buchung (${booking.booking_code}) – ${deal.title}`;
  const previewText = `Neue Buchung ${booking.booking_code} von ${booking.customer_name} (${booking.customer_email}) für ${deal.title} am ${when}. Preis: ${formatEur(booking.price_eur)}, Provision: ${formatEur(booking.commission_eur)} (${typeLabel}).`;

  const html = wrapBordeauxHtml({
    preheader: previewText,
    badge: 'STUDIO-BENACHRICHTIGUNG',
    headline: 'Du hast eine neue Buchung!',
    bodyHtml: `
      <p style="margin:0 0 16px 0;">Hallo <strong style="color:#ffffff;">${escapeHtml(studio.studio_name)}</strong>,</p>
      <p style="margin:0 0 20px 0;">ein Termin wurde soeben über LAST CALL gebucht:</p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#1d1d1f;border:1px solid #2c2c2e;border-radius:14px;padding:18px;margin-bottom:20px;">
        <tr><td style="padding:6px 14px;color:#a1a1aa;font-size:13px;">Buchungscode</td><td style="padding:6px 14px;color:#ff375f;font-family:monospace;font-weight:700;text-align:right;">${escapeHtml(booking.booking_code)}</td></tr>
        <tr><td style="padding:6px 14px;color:#a1a1aa;font-size:13px;">Behandlung</td><td style="padding:6px 14px;color:#ffffff;font-weight:600;text-align:right;">${escapeHtml(deal.title)}</td></tr>
        <tr><td style="padding:6px 14px;color:#a1a1aa;font-size:13px;">Termin</td><td style="padding:6px 14px;color:#ffffff;text-align:right;">${escapeHtml(when)}</td></tr>
        <tr><td style="padding:6px 14px;color:#a1a1aa;font-size:13px;">Kundin / Kunde</td><td style="padding:6px 14px;color:#ffffff;text-align:right;">${escapeHtml(booking.customer_name)}</td></tr>
        <tr><td style="padding:6px 14px;color:#a1a1aa;font-size:13px;">Kontakt</td><td style="padding:6px 14px;color:#d1d1d6;text-align:right;">${escapeHtml(booking.customer_email)}${booking.customer_phone ? ` &middot; ${escapeHtml(booking.customer_phone)}` : ''}</td></tr>
        <tr><td style="padding:6px 14px;color:#a1a1aa;font-size:13px;">Umsatz (vor Ort)</td><td style="padding:6px 14px;color:#ffffff;font-weight:700;text-align:right;">${escapeHtml(formatEur(booking.price_eur))}</td></tr>
        <tr><td style="padding:6px 14px;color:#a1a1aa;font-size:13px;">Provision (${escapeHtml(typeLabel)})</td><td style="padding:6px 14px;color:#bf48ff;font-weight:600;text-align:right;">${escapeHtml(formatEur(booking.commission_eur))}</td></tr>
      </table>
      <p style="margin:0;font-size:13px;color:#a1a1aa;">Im Studio-Portal kannst du den Termin nach dem Besuch als erledigt oder nicht erschienen markieren.</p>
    `,
  });

  return sendEmail({
    to,
    subject,
    templateType: 'booking_notification_studio',
    html,
    text: previewText,
    previewText,
  });
}

async function sendBookingCancellationEmails({ booking, deal, studio, studioEmail, cancelledBy }) {
  const when = formatDateTimeDE(deal.appointment_time);
  const byLabel = cancelledBy === 'studio' ? 'vom Studio' : cancelledBy === 'admin' ? 'vom Support' : 'von dir';

  const customerPreview = `Stornierung ${booking.booking_code}: Dein Termin "${deal.title}" bei ${studio.studio_name} am ${when} wurde storniert.`;
  const customerHtml = wrapBordeauxHtml({
    preheader: customerPreview,
    badge: 'STORNIERUNG',
    headline: 'Dein Termin wurde storniert',
    bodyHtml: `
      <p style="margin:0 0 16px 0;">Hallo <strong style="color:#ffffff;">${escapeHtml(booking.customer_name)}</strong>,</p>
      <p style="margin:0 0 16px 0;">deine Buchung <strong style="color:#ff375f;font-family:monospace;">${escapeHtml(booking.booking_code)}</strong> (${escapeHtml(deal.title)} bei ${escapeHtml(studio.studio_name)} am ${escapeHtml(when)}) wurde ${escapeHtml(byLabel)} storniert.</p>
      <p style="margin:0;font-size:13px;color:#a1a1aa;">Da die Bezahlung erst vor Ort erfolgt wäre, entstehen dir keine Kosten.</p>
    `,
  });

  const studioPreview = `Stornierung ${booking.booking_code}: "${deal.title}" am ${when} (${booking.customer_name}) wurde storniert. Der Slot wurde wieder freigegeben.`;
  const studioHtml = wrapBordeauxHtml({
    preheader: studioPreview,
    badge: 'STORNIERUNG & SLOT FREI',
    headline: 'Termin storniert – Slot wieder frei',
    bodyHtml: `
      <p style="margin:0 0 16px 0;">Hallo <strong style="color:#ffffff;">${escapeHtml(studio.studio_name)}</strong>,</p>
      <p style="margin:0 0 16px 0;">die Buchung <strong style="color:#ff375f;font-family:monospace;">${escapeHtml(booking.booking_code)}</strong> von ${escapeHtml(booking.customer_name)} für <strong>${escapeHtml(deal.title)}</strong> (${escapeHtml(when)}) wurde storniert.</p>
      <p style="margin:0;font-size:13px;color:#a1a1aa;">Sofern der Termin noch in der Zukunft liegt, ist der Slot automatisch wieder auf LAST CALL sichtbar und buchbar. Es fällt keine Provision an.</p>
    `,
  });

  const tasks = [
    sendEmail({
      to: booking.customer_email,
      subject: `Termin storniert (${booking.booking_code}) – ${deal.title}`,
      templateType: 'booking_cancelled_customer',
      html: customerHtml,
      text: customerPreview,
      previewText: customerPreview,
    }),
  ];

  if (studioEmail) {
    tasks.push(
      sendEmail({
        to: studioEmail,
        subject: `Buchung storniert (${booking.booking_code}) – Slot wieder frei`,
        templateType: 'booking_cancelled_studio',
        html: studioHtml,
        text: studioPreview,
        previewText: studioPreview,
      })
    );
  }

  return Promise.all(tasks);
}

async function sendAdminTestEmail({ to, triggeredBy }) {
  const subject = 'LAST CALL – Admin Test-E-Mail erfolgreich';
  const previewText = `Test-E-Mail ausgelöst durch ${triggeredBy} um ${new Date().toISOString()}. SMTP aktiv: ${isSmtpConfigured() ? 'Ja' : 'Nein (dev_console)'}.`;
  const html = wrapBordeauxHtml({
    preheader: previewText,
    badge: 'SYSTEM-TEST',
    headline: 'E-Mail-Service funktioniert!',
    bodyHtml: `
      <p style="margin:0 0 16px 0;">Diese Test-E-Mail wurde aus der <strong>LAST CALL Admin-Zentrale</strong> versendet.</p>
      <p style="margin:0 0 8px 0;"><strong>Ausgelöst von:</strong> ${escapeHtml(triggeredBy)}</p>
      <p style="margin:0 0 8px 0;"><strong>Zeitpunkt:</strong> ${escapeHtml(formatDateTimeDE(new Date().toISOString()))}</p>
      <p style="margin:0;"><strong>Modus:</strong> ${isSmtpConfigured() ? 'Produktiver SMTP-Server' : 'dev_console Fallback'}</p>
    `,
  });

  return sendEmail({ to, subject, templateType: 'admin_test', html, text: previewText, previewText });
}

module.exports = {
  isSmtpConfigured,
  sendEmail,
  sendVerificationCodeEmail,
  sendPasswordResetEmail,
  sendBookingConfirmationCustomer,
  sendBookingNotificationStudio,
  sendBookingCancellationEmails,
  sendAdminTestEmail,
};
