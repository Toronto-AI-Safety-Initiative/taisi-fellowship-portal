import "server-only";
import { Resend } from "resend";

const FROM = process.env.EMAIL_FROM || "TAISI Fellowship <fellowship@taisi.ca>";
const REPLY_TO = process.env.EMAIL_REPLY_TO || "julian@taisi.ca";

// Thrown when a live site has no email set up, so the person is told the
// link wasn't sent rather than told to check their inbox.
export class EmailNotConfigured extends Error {}

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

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

  if (!process.env.RESEND_API_KEY) {
    if (process.env.NODE_ENV === "production") throw new EmailNotConfigured("RESEND_API_KEY is not set");
    // Local development without email set up: the link goes to the log.
    console.log(`[email to ${to}] ${subject}\n${link}`);
    return;
  }

  const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
    from: FROM,
    to,
    replyTo: REPLY_TO,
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
  if (error) throw new Error(`Email failed: ${error.message}`);
}
