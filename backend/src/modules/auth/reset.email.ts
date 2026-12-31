import { escapeHtml } from "../../lib/html";

type ResetEmail = {
  displayName: string;
  webOrigin: string;
  code: string | null; // null: the account signs in with Google and has no password
  minutes: number;
};

const IGNORE =
  "If you did not ask for this, you can ignore this email. Your account has not changed.";

// Plain wording and a plain layout, so it reads well in every mail program and screen reader.
export function resetEmail(p: ResetEmail) {
  const name = escapeHtml(p.displayName);
  const origin = p.webOrigin.replace(/\/+$/, "");

  if (!p.code) {
    const link = `${origin}/login`;
    const subject = "How to sign in to RATA Academy";
    const lines = [
      "You asked for help with your password for RATA Academy.",
      "Your account has no password. You sign in with Google.",
    ];
    return {
      subject,
      text: [
        `Hello ${p.displayName},`,
        "",
        ...lines,
        "",
        "Open this link and choose Google to sign in:",
        link,
        "",
        IGNORE,
      ].join("\n"),
      html: page(subject, [
        `<p>Hello ${name},</p>`,
        `<p>${lines.join(" ")}</p>`,
        `<p><a href="${escapeHtml(link)}">Sign in to RATA Academy with Google</a></p>`,
        `<p>${IGNORE}</p>`,
      ]),
    };
  }

  const link = `${origin}/reset-password?code=${encodeURIComponent(p.code)}`;
  const subject = "Choose a new password for RATA Academy";
  const once = `The link and the code work once and expire after ${p.minutes} minutes.`;
  return {
    subject,
    text: [
      `Hello ${p.displayName},`,
      "",
      "You asked to choose a new password for RATA Academy. Open this link:",
      link,
      "",
      `If the page asks for a code, enter: ${p.code}`,
      "",
      once,
      IGNORE,
    ].join("\n"),
    html: page(subject, [
      `<p>Hello ${name},</p>`,
      "<p>You asked to choose a new password for RATA Academy.</p>",
      `<p><a href="${escapeHtml(link)}">Choose a new password</a></p>`,
      `<p>If the page asks for a code, enter: <strong>${escapeHtml(p.code)}</strong></p>`,
      `<p>${once} ${IGNORE}</p>`,
    ]),
  };
}

function page(title: string, body: string[]) {
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head>
<body>
  ${body.join("\n  ")}
</body>
</html>`;
}
