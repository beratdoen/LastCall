/**
 * E-Mail-Benachrichtigungsservice für LAST CALL
 * Unterstützt:
 * 1. Brevo API (BREVO_API_KEY) – 300 E-Mails/Tag kostenlos, auch OHNE eigene Domain (mit verifizierter Gmail/Outlook-Adresse)
 * 2. Resend API (RESEND_API_KEY) – ideal mit eigener Domain oder zum Testen mit onboarding@resend.dev
 * 3. Eigener Webhook (EMAIL_WEBHOOK_URL)
 * Ohne Provider-Key werden E-Mails strukturiert ins Server-Log geschrieben.
 */

function getAppBaseUrl(fallbackOrigin = "") {
  return (process.env.APP_URL || fallbackOrigin || "https://lastcall.netlify.app").replace(/\/+$/, "");
}

function parseFromAddress(rawFrom) {
  const value = String(rawFrom || "").trim();
  const match = value.match(/^(.*)<([^>]+)>$/);
  if (match) {
    return { name: match[1].trim().replace(/^"|"$/g, "") || "LAST CALL", email: match[2].trim() };
  }
  return { name: "LAST CALL", email: value };
}

export function isEmailConfigured() {
  return Boolean(process.env.BREVO_API_KEY || process.env.RESEND_API_KEY || process.env.EMAIL_WEBHOOK_URL);
}

export function getEmailProviderName() {
  if (process.env.BREVO_API_KEY) return "brevo";
  if (process.env.RESEND_API_KEY) return "resend";
  if (process.env.EMAIL_WEBHOOK_URL) return "webhook";
  return "console";
}

export async function sendEmail({ to, subject, html, text }) {
  if (!to) return { sent: false, mode: "skipped" };

  if (process.env.BREVO_API_KEY) {
    const sender = parseFromAddress(process.env.EMAIL_FROM || process.env.ADMIN_EMAIL || "no-reply@lastcall.app");
    try {
      const response = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "api-key": process.env.BREVO_API_KEY,
        },
        body: JSON.stringify({
          sender: { name: sender.name, email: sender.email },
          to: [{ email: to }],
          subject,
          htmlContent: html,
          textContent: text,
        }),
      });
      if (!response.ok) {
        const errText = await response.text().catch(() => "");
        console.error("[Mailer Brevo Error]", response.status, errText);
        return { sent: false, mode: "brevo", error: errText };
      }
      return { sent: true, mode: "brevo" };
    } catch (error) {
      console.error("[Mailer Brevo Exception]", error.message);
      return { sent: false, mode: "brevo", error: error.message };
    }
  }

  if (process.env.RESEND_API_KEY) {
    const from = process.env.EMAIL_FROM || "LAST CALL <onboarding@resend.dev>";
    try {
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        },
        body: JSON.stringify({
          from,
          to: [to],
          subject,
          html,
          text,
        }),
      });
      if (!response.ok) {
        const errText = await response.text().catch(() => "");
        console.error("[Mailer Resend Error]", response.status, errText);
        return { sent: false, mode: "resend", error: errText };
      }
      return { sent: true, mode: "resend" };
    } catch (error) {
      console.error("[Mailer Resend Exception]", error.message);
      return { sent: false, mode: "resend", error: error.message };
    }
  }

  if (process.env.EMAIL_WEBHOOK_URL) {
    try {
      const response = await fetch(process.env.EMAIL_WEBHOOK_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          from: process.env.EMAIL_FROM || "LAST CALL <onboarding@resend.dev>",
          to,
          subject,
          html,
          text,
        }),
      });
      return { sent: response.ok, mode: "webhook" };
    } catch (error) {
      console.error("[Mailer Webhook Exception]", error.message);
      return { sent: false, mode: "webhook", error: error.message };
    }
  }

  console.info(`[LAST CALL Mail Preview] To: ${to} | Subject: ${subject}\n${text}`);
  return { sent: false, mode: "console" };
}

export function sendVerificationEmail(user, rawToken, origin) {
  const verifyUrl = `${getAppBaseUrl(origin)}/?verify_token=${encodeURIComponent(rawToken)}`;
  return sendEmail({
    to: user.email,
    subject: "LAST CALL – Bestätige deine E-Mail-Adresse",
    text: `Hallo ${user.full_name || ""},\n\nwillkommen bei LAST CALL! Bitte bestätige deine E-Mail-Adresse über diesen Link:\n${verifyUrl}\n\nDer Link ist 24 Stunden gültig.`,
    html: `
      <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#111;color:#f5f5f7;border-radius:16px;">
        <h2 style="margin:0 0 12px;color:#ff375f;">Willkommen bei LAST CALL</h2>
        <p>Hallo ${escapeEmailHtml(user.full_name || "Beauty-Fan")},</p>
        <p>danke für deine Registrierung! Klicke auf den Button, um deine E-Mail-Adresse zu bestätigen:</p>
        <p style="margin:24px 0;">
          <a href="${verifyUrl}" style="background:#ff375f;color:#fff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:600;">E-Mail bestätigen</a>
        </p>
        <p style="font-size:12px;color:#86868b;">Falls der Button nicht funktioniert, kopiere diesen Link: ${verifyUrl}</p>
      </div>
    `,
  });
}

export function sendPasswordResetEmail(user, rawToken, origin) {
  const resetUrl = `${getAppBaseUrl(origin)}/?reset_token=${encodeURIComponent(rawToken)}`;
  return sendEmail({
    to: user.email,
    subject: "LAST CALL – Passwort zurücksetzen",
    text: `Hallo ${user.full_name || ""},\n\nüber diesen Link kannst du ein neues Passwort setzen (60 Minuten gültig):\n${resetUrl}`,
    html: `
      <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#111;color:#f5f5f7;border-radius:16px;">
        <h2 style="margin:0 0 12px;color:#ff375f;">Passwort zurücksetzen</h2>
        <p>Hallo ${escapeEmailHtml(user.full_name || "")},</p>
        <p>du hast ein neues Passwort für dein LAST CALL Konto angefordert. Der Link ist 60 Minuten gültig:</p>
        <p style="margin:24px 0;">
          <a href="${resetUrl}" style="background:#ff375f;color:#fff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:600;">Neues Passwort setzen</a>
        </p>
      </div>
    `,
  });
}

export function sendBookingEmails({ booking, deal, studio, studioOwnerEmail }) {
  const when = new Date(deal.appointment_time).toLocaleString("de-AT", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  const priceText = `${Number(booking.price_eur).toFixed(2).replace(".", ",")} €`;

  const customerMail = sendEmail({
    to: booking.customer_email,
    subject: `LAST CALL Buchungsbestätigung – ${booking.booking_code}`,
    text: `Dein Termin ist reserviert!\n\nBuchungscode: ${booking.booking_code}\nBehandlung: ${deal.title}\nStudio: ${studio.studio_name}, ${studio.address}, ${studio.city}\nTermin: ${when} Uhr\nPreis vor Ort: ${priceText}`,
    html: `
      <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#111;color:#f5f5f7;border-radius:16px;">
        <h2 style="margin:0 0 12px;color:#30d158;">Termin verbindlich reserviert</h2>
        <p><strong>Buchungscode:</strong> ${escapeEmailHtml(booking.booking_code)}</p>
        <p><strong>Behandlung:</strong> ${escapeEmailHtml(deal.title)}</p>
        <p><strong>Studio:</strong> ${escapeEmailHtml(studio.studio_name)} · ${escapeEmailHtml(studio.address)}, ${escapeEmailHtml(studio.city)}</p>
        <p><strong>Zeitpunkt:</strong> ${escapeEmailHtml(when)} Uhr</p>
        <p><strong>Bezahlung vor Ort:</strong> ${escapeEmailHtml(priceText)}</p>
      </div>
    `,
  });

  const studioMail = studioOwnerEmail
    ? sendEmail({
        to: studioOwnerEmail,
        subject: `Neue LAST CALL Buchung (${booking.booking_code}) – ${deal.title}`,
        text: `Neue Buchung eingegangen!\n\nCode: ${booking.booking_code}\nKunde: ${booking.customer_name} (${booking.customer_phone}, ${booking.customer_email})\nBehandlung: ${deal.title}\nTermin: ${when} Uhr\nPreis: ${priceText}\nProvision: ${booking.commission_rate}% (${booking.booking_type})`,
        html: `
          <div style="font-family:Inter,Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#111;color:#f5f5f7;border-radius:16px;">
            <h2 style="margin:0 0 12px;color:#ff375f;">Neue Buchung über LAST CALL</h2>
            <p><strong>Code:</strong> ${escapeEmailHtml(booking.booking_code)}</p>
            <p><strong>Kunde:</strong> ${escapeEmailHtml(booking.customer_name)} · ${escapeEmailHtml(booking.customer_phone)}</p>
            <p><strong>Behandlung:</strong> ${escapeEmailHtml(deal.title)} am ${escapeEmailHtml(when)} Uhr</p>
            <p><strong>Preis:</strong> ${escapeEmailHtml(priceText)} · <strong>Typ:</strong> ${escapeEmailHtml(booking.booking_type)} (${booking.commission_rate}%)</p>
          </div>
        `,
      })
    : Promise.resolve();

  return Promise.allSettled([customerMail, studioMail]);
}

function escapeEmailHtml(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
