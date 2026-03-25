const { createHash, randomBytes, timingSafeEqual } = require('node:crypto');

function applySecurityHeaders(request, response, isProduction) {
  const proto = request.headers['x-forwarded-proto'];
  const isHttps = proto === 'https';
  const cspParts = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "script-src 'self'",
    "connect-src 'self'",
    "img-src 'self' data: https:",
    "style-src 'self' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "frame-src 'self' https://www.google.com https://maps.google.com",
  ];

  if (isProduction || isHttps) {
    cspParts.push('upgrade-insecure-requests');
  }

  response.setHeader('Content-Security-Policy', cspParts.join('; '));
  response.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  response.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  response.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  response.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Frame-Options', 'DENY');

  if (isProduction || isHttps) {
    response.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  }
}

function generateToken(size = 32) {
  return randomBytes(size).toString('hex');
}

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

function safeEqual(a, b) {
  const left = Buffer.from(a ?? '');
  const right = Buffer.from(b ?? '');

  if (left.length !== right.length) {
    return false;
  }

  return timingSafeEqual(left, right);
}

function shouldUseSecureCookies(request, isProduction) {
  const proto = request.headers['x-forwarded-proto'];
  return isProduction || proto === 'https';
}

function createRateLimiter({ maxRequests, windowMs }) {
  const hits = new Map();

  return (key) => {
    const now = Date.now();
    const entry = hits.get(key);

    if (!entry || now > entry.resetAt) {
      const newEntry = {
        count: 1,
        resetAt: now + windowMs,
      };
      hits.set(key, newEntry);
      return { allowed: true, remaining: maxRequests - 1, resetAt: newEntry.resetAt };
    }

    entry.count += 1;
    hits.set(key, entry);
    return {
      allowed: entry.count <= maxRequests,
      remaining: Math.max(maxRequests - entry.count, 0),
      resetAt: entry.resetAt,
    };
  };
}

module.exports = {
  applySecurityHeaders,
  createRateLimiter,
  generateToken,
  safeEqual,
  sha256,
  shouldUseSecureCookies,
};
