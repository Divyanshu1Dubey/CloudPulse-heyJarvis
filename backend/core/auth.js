import crypto from 'node:crypto';

export const SESSION_COOKIE = 'cloudpulse_session';
export const SESSION_MAX_AGE_SEC = 60 * 60 * 12;

export const PUBLIC_API_PATHS = new Set([
  '/api/health',
  '/api/login',
  '/api/logout',
  '/api/session',
]);

export function getConfiguredPassword() {
  const value = process.env.CLOUDPULSE_PASSWORD;
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function signingKey(password) {
  return crypto.createHmac('sha256', 'cloudpulse-login-v1').update(password).digest();
}

export function createSessionToken(password) {
  const exp = String(Date.now() + SESSION_MAX_AGE_SEC * 1000);
  const nonce = crypto.randomBytes(16).toString('hex');
  const payload = `${exp}.${nonce}`;
  const sig = crypto.createHmac('sha256', signingKey(password)).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token, password) {
  if (!token || !password) return false;
  const parts = String(token).split('.');
  if (parts.length !== 3) return false;
  const [exp, nonce, sig] = parts;
  if (!exp || !nonce || !sig) return false;
  const payload = `${exp}.${nonce}`;
  const expected = crypto.createHmac('sha256', signingKey(password)).update(payload).digest('base64url');
  const actualBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expected);
  if (actualBuf.length !== expectedBuf.length) return false;
  if (!crypto.timingSafeEqual(actualBuf, expectedBuf)) return false;
  const expMs = Number(exp);
  return Number.isFinite(expMs) && expMs > Date.now();
}

export function readCookie(req, name) {
  const header = req.headers?.cookie;
  if (!header || typeof header !== 'string') return '';
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key !== name) continue;
    try {
      return decodeURIComponent(part.slice(idx + 1).trim());
    } catch {
      return part.slice(idx + 1).trim();
    }
  }
  return '';
}

export function passwordsMatch(provided, expected) {
  const left = crypto.createHash('sha256').update(String(provided ?? ''), 'utf8').digest();
  const right = crypto.createHash('sha256').update(String(expected ?? ''), 'utf8').digest();
  return crypto.timingSafeEqual(left, right);
}

export function isSecureRequest(req) {
  if (req.secure) return true;
  const forwarded = String(req.headers?.['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  return forwarded === 'https';
}

export function sessionCookieHeader(token, { secure = false, maxAge = SESSION_MAX_AGE_SEC } = {}) {
  const parts = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

export function clearSessionCookieHeader({ secure = false } = {}) {
  return sessionCookieHeader('', { secure, maxAge: 0 });
}

export function isAuthenticated(req) {
  const password = getConfiguredPassword();
  if (!password) return false;
  return verifySessionToken(readCookie(req, SESSION_COOKIE), password);
}

export function requireSession(req, res, next) {
  if (!req.path.startsWith('/api/')) return next();
  if (PUBLIC_API_PATHS.has(req.path)) return next();
  if (!isAuthenticated(req)) {
    return res.status(401).json({
      error: 'Authentication required',
      authenticated: false,
    });
  }
  return next();
}
