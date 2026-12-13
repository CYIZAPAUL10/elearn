// Secrets must never reach the logs. Invitation tokens travel in the path and
// query strings can hold one-time codes, so both are hidden.
const SECRET_PATHS = [/^(\/api\/invitations\/)[^/?#]+/, /^(\/api\/verify\/)[^/?#]+/];

export function redactUrl(url: string): string {
  const q = url.indexOf("?");
  let path = q === -1 ? url : url.slice(0, q);
  for (const re of SECRET_PATHS) path = path.replace(re, "$1[redacted]");
  return q === -1 ? path : `${path}?[redacted]`;
}

type LoggedRequest = { method: string; url: string; host?: string; ip?: string };

export function serializeRequest(req: LoggedRequest) {
  return {
    method: req.method,
    url: redactUrl(req.url),
    host: req.host,
    remoteAddress: req.ip,
  };
}