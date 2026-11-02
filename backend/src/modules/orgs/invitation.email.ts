import { escapeHtml } from "../../lib/html";

export function invitationEmail(p: {
  organizationName: string;
  link: string;
  roles: string[];
  days: number;
}) {
  const roleText = p.roles.join(", ");
  const subject = `${p.organizationName} has invited you to Accessible Learning`;

  const text = [
    "Hello,",
    "",
    `${p.organizationName} has invited you to join Accessible Learning as: ${roleText}.`,
    "",
    "To create your account, open this link:",
    p.link,
    "",
    `The link works once and expires in ${p.days} days.`,
    "If you were not expecting this invitation, you can ignore this email.",
  ].join("\n");

  const org = escapeHtml(p.organizationName);
  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>${escapeHtml(subject)}</title></head>
<body>
  <p>Hello,</p>
  <p>${org} has invited you to join Accessible Learning as: ${escapeHtml(roleText)}.</p>
  <p><a href="${escapeHtml(p.link)}">Create your account for ${org}</a></p>
  <p>The link works once and expires in ${p.days} days.
  If you were not expecting this invitation, you can ignore this email.</p>
</body>
</html>`;

  return { subject, text, html };
}