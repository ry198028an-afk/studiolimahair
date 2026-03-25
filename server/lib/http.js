const { createHash } = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');

const MIME_TYPES = new Map([
  ['.css', 'text/css; charset=utf-8'],
  ['.html', 'text/html; charset=utf-8'],
  ['.ico', 'image/x-icon'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.png', 'image/png'],
  ['.svg', 'image/svg+xml'],
  ['.txt', 'text/plain; charset=utf-8'],
  ['.webp', 'image/webp'],
  ['.xml', 'application/xml; charset=utf-8'],
]);

const TEXT_EXTENSIONS = new Set(['.css', '.html', '.js']);
const SOURCE_NORMALIZATIONS = new Map([
  ['comeÃ§a', 'comeca'],
  ['avanÃ§ado', 'avancado'],
  ['Â©', '©'],
  ['â€¢', '|'],
  ['â˜…', '★'],
]);

function sendJson(response, statusCode, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(statusCode, {
    'cache-control': 'no-store',
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
  });
  response.end(body);
}

function parseCookies(request) {
  const header = request.headers.cookie;
  if (!header) {
    return {};
  }

  return header.split(';').reduce((cookies, item) => {
    const [rawName, ...rawValueParts] = item.trim().split('=');
    if (!rawName) {
      return cookies;
    }

    cookies[rawName] = decodeURIComponent(rawValueParts.join('=') ?? '');
    return cookies;
  }, {});
}

function setCookie(response, name, value, options = {}) {
  const segments = [`${name}=${encodeURIComponent(value)}`];

  if (options.maxAge) {
    segments.push(`Max-Age=${options.maxAge}`);
  }

  if (options.domain) {
    segments.push(`Domain=${options.domain}`);
  }

  segments.push(`Path=${options.path ?? '/'}`);

  if (options.httpOnly !== false) {
    segments.push('HttpOnly');
  }

  if (options.sameSite) {
    segments.push(`SameSite=${options.sameSite}`);
  }

  if (options.secure) {
    segments.push('Secure');
  }

  if (options.expires) {
    segments.push(`Expires=${options.expires.toUTCString()}`);
  }

  const existing = response.getHeader('Set-Cookie');
  if (!existing) {
    response.setHeader('Set-Cookie', segments.join('; '));
    return;
  }

  const values = Array.isArray(existing) ? existing : [existing];
  response.setHeader('Set-Cookie', [...values, segments.join('; ')]);
}

function clearCookie(response, name, options = {}) {
  setCookie(response, name, '', {
    ...options,
    expires: new Date(0),
    maxAge: 0,
  });
}

async function readJsonBody(request, maxBytes = 1_000_000) {
  const chunks = [];
  let size = 0;

  for await (const chunk of request) {
    size += chunk.length;
    if (size > maxBytes) {
      const error = new Error('Payload muito grande.');
      error.statusCode = 413;
      throw error;
    }

    chunks.push(chunk);
  }

  if (chunks.length === 0) {
    return {};
  }

  const rawBody = Buffer.concat(chunks).toString('utf8');

  try {
    return JSON.parse(rawBody);
  } catch {
    const error = new Error('JSON invalido.');
    error.statusCode = 400;
    throw error;
  }
}

async function serveStaticFile(requestPath, response, publicDir) {
  const safePath = path.normalize(requestPath).replace(/^(\.\.(\/|\\|$))+/, '');
  const targetPath = path.join(publicDir, safePath);
  const relative = path.relative(publicDir, targetPath);

  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    return false;
  }

  try {
    const stat = await fs.stat(targetPath);
    if (!stat.isFile()) {
      return false;
    }

    const extension = path.extname(targetPath);
    const contentType = MIME_TYPES.get(extension) ?? 'application/octet-stream';
    const rawBuffer = await fs.readFile(targetPath);
    const buffer = normalizeStaticBuffer(rawBuffer, extension);
    const etag = createHash('sha1').update(buffer).digest('hex');

    if (requestPath.endsWith('.html')) {
      response.setHeader('cache-control', 'no-store');
    } else {
      response.setHeader('cache-control', 'public, max-age=604800, immutable');
    }

    response.writeHead(200, {
      'content-type': contentType,
      etag,
      'content-length': buffer.byteLength,
    });
    response.end(buffer);
    return true;
  } catch {
    return false;
  }
}

function normalizeStaticBuffer(buffer, extension) {
  if (!TEXT_EXTENSIONS.has(extension)) {
    return buffer;
  }

  let content = buffer.toString('utf8');

  for (const [searchValue, replacement] of SOURCE_NORMALIZATIONS.entries()) {
    content = content.replaceAll(searchValue, replacement);
  }

  return Buffer.from(content, 'utf8');
}

module.exports = {
  clearCookie,
  parseCookies,
  readJsonBody,
  sendJson,
  serveStaticFile,
  setCookie,
};
