import "server-only";
import nodemailer, { type Transporter } from "nodemailer";

// Account emails go out over SMTP through Zoho. SMTP_USER is the Zoho
// mailbox that sends (e.g. joseph@taisi.ca) and SMTP_PASS its app password;
// EMAIL_FROM must be that mailbox or one of its aliases.
const HOST = process.env.SMTP_HOST || "smtp.zoho.com";
const PORT = Number(process.env.SMTP_PORT || 465);
const USER = process.env.SMTP_USER || "";
const FROM = process.env.EMAIL_FROM || `TAISI Fellowship <${USER}>`;
const REPLY_TO = process.env.EMAIL_REPLY_TO || "";

// Thrown when a live site has no email set up, so the person is told the
// link wasn't sent rather than told to check their inbox.
export class EmailNotConfigured extends Error {}

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

let transport: Transporter | null = null;
function mailer() {
  transport ??= nodemailer.createTransport({
    host: HOST,
    port: PORT,
    secure: PORT === 465,
    auth: { user: USER, pass: process.env.SMTP_PASS },
  });
  return transport;
}

export async function sendSetupEmail({
  to,
  name,
  link,
  reset,
}: {
  to: string;
  name: string;
  link: string;
  reset: boolean;
}) {
  const subject = reset ? "Reset your TAISI portal password" : "Confirm your email for the TAISI fellowship portal";
  const intro = reset
    ? "Use the button below to choose a new password for the fellowship portal."
    : "Confirm this is your email and choose a password for the fellowship portal.";
  const first = name.trim().split(/\s+/)[0];

  if (!USER || !process.env.SMTP_PASS) {
    if (process.env.NODE_ENV === "production") throw new EmailNotConfigured("SMTP_USER or SMTP_PASS is not set");
    // Local development without email set up: the link goes to the log.
    console.log(`[email to ${to}] ${subject}\n${link}`);
    return;
  }

  await mailer().sendMail({
    from: FROM,
    to,
    ...(REPLY_TO && { replyTo: REPLY_TO }),
    subject,
    text: `Hi ${first},\n\n${intro}\n\n${link}\n\nThe link works for two hours. If you didn't ask for this, you can ignore this email.\n\nTAISI`,
    html: `
<div style="font-family: system-ui, -apple-system, sans-serif; max-width: 520px; margin: 0 auto; padding: 24px; color: #1a1a1a;">
  <p style="margin: 0 0 16px;">Hi ${escapeHtml(first)},</p>
  <p style="margin: 0 0 24px;">${intro}</p>
  <p style="margin: 0 0 24px;"><a href="${escapeHtml(link)}" style="display: inline-block; background: #501684; color: #ffffff; padding: 12px 20px; text-decoration: none; font-weight: 600;">${reset ? "Choose a new password" : "Confirm and set password"}</a></p>
  <p style="margin: 0 0 16px; color: #4a4a4a; font-size: 14px;">The link works for two hours. If you didn't ask for this, you can ignore this email.</p>
  <p style="margin: 24px 0 0; color: #666; font-size: 14px;">TAISI</p>
</div>`,
  });
}
