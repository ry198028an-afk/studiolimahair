const http = require('node:http');
const { config, warnIfUsingDefaultPassword } = require('./config.js');
const {
  addClientNote,
  createAppointment,
  createClient,
  createLead,
  createSession,
  deleteSession,
  getAvailability,
  getClientHistory,
  getServiceCatalog,
  getSession,
  getSummary,
  initializeDatabase,
  listAppointments,
  listClients,
  updateAppointmentStatus,
} = require('./lib/database.js');
const { clearCookie, parseCookies, readJsonBody, sendJson, serveStaticFile, setCookie } = require('./lib/http.js');
const {
  applySecurityHeaders,
  createRateLimiter,
  generateToken,
  safeEqual,
  shouldUseSecureCookies,
} = require('./lib/security.js');
const {
  validateAppointmentPayload,
  validateAppointmentStatusPayload,
  validateClientPayload,
  validateDate,
  validateLeadPayload,
  validateLoginPayload,
  validateNotePayload,
} = require('./lib/validators.js');

const loginRateLimiter = createRateLimiter({ maxRequests: 8, windowMs: 10 * 60 * 1000 });
const leadRateLimiter = createRateLimiter({ maxRequests: 10, windowMs: 15 * 60 * 1000 });

initializeDatabase();
warnIfUsingDefaultPassword();

const server = http.createServer((request, response) => {
  void handleRequest(request, response).catch((error) => {
    console.error('[server]', error);

    if (response.writableEnded) {
      return;
    }

    sendJson(response, error.statusCode ?? 500, {
      ok: false,
      message: error.publicMessage ?? error.message ?? 'Erro interno no servidor.',
    });
  });
});

server.listen(config.port, () => {
  console.log(`${config.appName} ativo em http://localhost:${config.port}`);
});

async function handleRequest(request, response) {
  applySecurityHeaders(request, response, config.isProduction);

  const url = new URL(request.url ?? '/', `http://${request.headers.host ?? 'localhost'}`);
  const pathname = decodeURIComponent(url.pathname);

  if (pathname === '/crm' || pathname.startsWith('/api/')) {
    response.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  }

  if (request.method === 'GET' && pathname === '/robots.txt') {
    handleRobots(request, response);
    return;
  }

  if (request.method === 'GET' && pathname === '/sitemap.xml') {
    handleSitemap(request, response);
    return;
  }

  if (request.method === 'GET' && pathname === '/api/csrf-token') {
    handleCsrfToken(request, response);
    return;
  }

  if (request.method === 'GET' && pathname === '/api/services') {
    handleServices(response);
    return;
  }

  if (request.method === 'GET' && pathname === '/api/availability') {
    handleAvailability(url, response);
    return;
  }

  if (request.method === 'POST' && pathname === '/api/leads') {
    await handleCreateLead(request, response);
    return;
  }

  if (request.method === 'POST' && pathname === '/api/auth/login') {
    await handleLogin(request, response);
    return;
  }

  if (request.method === 'POST' && pathname === '/api/auth/logout') {
    await handleLogout(request, response);
    return;
  }

  if (request.method === 'GET' && pathname === '/api/auth/me') {
    await handleAuthMe(request, response);
    return;
  }

  if (request.method === 'GET' && pathname === '/api/dashboard/summary') {
    await handleSummary(request, response);
    return;
  }

  if (request.method === 'GET' && pathname === '/api/clients') {
    await handleListClients(request, response);
    return;
  }

  if (request.method === 'POST' && pathname === '/api/clients') {
    await handleCreateClient(request, response);
    return;
  }

  if (request.method === 'GET' && pathname === '/api/appointments') {
    await handleListAppointments(request, response);
    return;
  }

  if (request.method === 'POST' && pathname === '/api/appointments') {
    await handleCreateAppointment(request, response);
    return;
  }

  const clientHistoryMatch = matchRoute(pathname, '/api/clients/:id/history');
  if (request.method === 'GET' && clientHistoryMatch) {
    await handleClientHistory(request, response, Number(clientHistoryMatch.id));
    return;
  }

  const clientNotesMatch = matchRoute(pathname, '/api/clients/:id/notes');
  if (request.method === 'POST' && clientNotesMatch) {
    await handleClientNote(request, response, Number(clientNotesMatch.id));
    return;
  }

  const appointmentStatusMatch = matchRoute(pathname, '/api/appointments/:id');
  if (request.method === 'PATCH' && appointmentStatusMatch) {
    await handleAppointmentStatus(request, response, Number(appointmentStatusMatch.id));
    return;
  }

  if (request.method === 'GET' && pathname === '/') {
    const served = await serveStaticFile('index.html', response, config.publicDir);
    if (served) {
      return;
    }
  }

  if (request.method === 'GET' && pathname === '/crm') {
    const served = await serveStaticFile('crm.html', response, config.publicDir);
    if (served) {
      return;
    }
  }

  if (request.method === 'GET') {
    const relativePath = pathname.startsWith('/') ? pathname.slice(1) : pathname;
    const served = await serveStaticFile(relativePath, response, config.publicDir);
    if (served) {
      return;
    }
  }

  sendJson(response, 404, {
    ok: false,
    message: 'Recurso nao encontrado.',
  });
}

function buildWhatsappUrl(message) {
  return `https://wa.me/${config.phoneDigits}?text=${encodeURIComponent(message)}`;
}

function getRequestOrigin(request) {
  if (config.baseUrl) {
    return config.baseUrl.replace(/\/+$/, '');
  }

  const forwardedProto = request.headers['x-forwarded-proto'];
  const forwardedHost = request.headers['x-forwarded-host'];
  const proto =
    typeof forwardedProto === 'string' && forwardedProto.trim()
      ? forwardedProto.split(',')[0].trim()
      : 'http';
  const hostHeader =
    (typeof forwardedHost === 'string' && forwardedHost.trim()) ||
    request.headers.host ||
    `localhost:${config.port}`;

  return `${proto}://${hostHeader}`;
}

function handleRobots(request, response) {
  const origin = getRequestOrigin(request);
  const body = `User-agent: *\nAllow: /\nDisallow: /crm\nDisallow: /api/\n\nSitemap: ${origin}/sitemap.xml\n`;

  response.writeHead(200, {
    'cache-control': 'public, max-age=3600',
    'content-type': 'text/plain; charset=utf-8',
    'content-length': Buffer.byteLength(body),
  });
  response.end(body);
}

function handleSitemap(request, response) {
  const origin = getRequestOrigin(request);
  const lastModified = new Date().toISOString().slice(0, 10);
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url>\n    <loc>${origin}/</loc>\n    <lastmod>${lastModified}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>1.0</priority>\n  </url>\n</urlset>\n`;

  response.writeHead(200, {
    'cache-control': 'public, max-age=3600',
    'content-type': 'application/xml; charset=utf-8',
    'content-length': Buffer.byteLength(body),
  });
  response.end(body);
}

function buildBookingMessage({ serviceName, requestedDate, requestedTime }) {
  if (serviceName && requestedDate && requestedTime) {
    const [year, month, day] = requestedDate.split('-');
    return `Ola! Quero agendar ${serviceName} para ${day}/${month}/${year} as ${requestedTime}`;
  }

  return config.whatsappMessage;
}

function matchRoute(pathname, template) {
  const pathParts = pathname.split('/').filter(Boolean);
  const templateParts = template.split('/').filter(Boolean);

  if (pathParts.length !== templateParts.length) {
    return null;
  }

  const params = {};

  for (let index = 0; index < templateParts.length; index += 1) {
    const templatePart = templateParts[index];
    const pathPart = pathParts[index];

    if (templatePart.startsWith(':')) {
      params[templatePart.slice(1)] = pathPart;
      continue;
    }

    if (templatePart !== pathPart) {
      return null;
    }
  }

  return params;
}

function getRequestKey(request) {
  const forwardedFor = request.headers['x-forwarded-for'];
  if (typeof forwardedFor === 'string' && forwardedFor) {
    return forwardedFor.split(',')[0].trim();
  }

  return request.socket.remoteAddress ?? 'unknown';
}

async function requireSession(request) {
  const cookies = parseCookies(request);
  const session = getSession(cookies.studio_session);

  if (!session) {
    const error = new Error('Sessao expirada. Faca login novamente.');
    error.statusCode = 401;
    throw error;
  }

  return {
    cookies,
    session,
  };
}

function verifyCsrf(request, cookies, session) {
  const headerToken = request.headers['x-csrf-token'];
  const cookieToken = cookies.csrf_token;
  const sessionToken = session?.csrf_token;

  if (!headerToken || !cookieToken || !sessionToken) {
    const error = new Error('Falha na validacao de seguranca.');
    error.statusCode = 403;
    throw error;
  }

  if (!safeEqual(String(headerToken), String(cookieToken)) || !safeEqual(String(headerToken), String(sessionToken))) {
    const error = new Error('Token CSRF invalido.');
    error.statusCode = 403;
    throw error;
  }
}

function verifyAnonymousCsrf(request) {
  const cookies = parseCookies(request);
  const headerToken = request.headers['x-csrf-token'];

  if (!headerToken || !cookies.csrf_token || !safeEqual(String(headerToken), String(cookies.csrf_token))) {
    const error = new Error('Token CSRF invalido.');
    error.statusCode = 403;
    throw error;
  }
}

function setAuthCookies(request, response, sessionData) {
  const secure = shouldUseSecureCookies(request, config.isProduction);
  const maxAge = config.sessionTtlHours * 60 * 60;

  setCookie(response, 'studio_session', sessionData.token, {
    httpOnly: true,
    path: '/',
    sameSite: 'Strict',
    secure,
    maxAge,
  });

  setCookie(response, 'csrf_token', sessionData.csrfToken, {
    httpOnly: true,
    path: '/',
    sameSite: 'Strict',
    secure,
    maxAge,
  });
}

function clearAuthCookies(request, response) {
  const secure = shouldUseSecureCookies(request, config.isProduction);
  clearCookie(response, 'studio_session', {
    path: '/',
    sameSite: 'Strict',
    secure,
  });
  clearCookie(response, 'csrf_token', {
    path: '/',
    sameSite: 'Strict',
    secure,
  });
}

function handleCsrfToken(request, response) {
  const cookies = parseCookies(request);
  const session = getSession(cookies.studio_session);
  const token = session?.csrf_token ?? cookies.csrf_token ?? generateToken(24);
  const secure = shouldUseSecureCookies(request, config.isProduction);

  setCookie(response, 'csrf_token', token, {
    httpOnly: true,
    path: '/',
    sameSite: 'Strict',
    secure,
    maxAge: 60 * 60,
  });

  sendJson(response, 200, {
    ok: true,
    csrfToken: token,
    whatsappUrl: buildWhatsappUrl(config.whatsappMessage),
  });
}

function handleServices(response) {
  sendJson(response, 200, {
    ok: true,
    services: getServiceCatalog(),
    business: {
      name: config.appName,
      city: config.city,
      phone: config.phoneDisplay,
      whatsappUrl: buildWhatsappUrl(config.whatsappMessage),
      mapEmbedUrl: config.mapEmbedUrl,
      mapQueryUrl: config.mapQueryUrl,
    },
  });
}

function handleAvailability(url, response) {
  const requestedDate = url.searchParams.get('date') ?? '';
  const requestedService = url.searchParams.get('service') ?? '';

  if (!requestedDate || !validateDate(requestedDate)) {
    sendJson(response, 422, {
      ok: false,
      message: 'Informe uma data valida para consultar horarios.',
    });
    return;
  }

  const availability = getAvailability({
    date: requestedDate,
    serviceName: requestedService,
  });

  sendJson(response, 200, {
    ok: true,
    availability,
  });
}

async function handleCreateLead(request, response) {
  verifyAnonymousCsrf(request);

  const limiter = leadRateLimiter(getRequestKey(request));
  if (!limiter.allowed) {
    sendJson(response, 429, {
      ok: false,
      message: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.',
    });
    return;
  }

  const body = await readJsonBody(request);
  const { sanitized, errors } = validateLeadPayload(body);

  if (errors.length > 0) {
    sendJson(response, 422, {
      ok: false,
      message: errors[0],
      errors,
    });
    return;
  }

  const lead = createLead(sanitized);
  const whatsappMessage = buildBookingMessage({
    serviceName: sanitized.serviceInterest,
    requestedDate: sanitized.requestedDate,
    requestedTime: sanitized.requestedTime,
  });

  sendJson(response, 201, {
    ok: true,
    message: 'Recebemos seus dados. Vamos entrar em contato em breve.',
    lead,
    whatsappUrl: buildWhatsappUrl(whatsappMessage),
  });
}

async function handleLogin(request, response) {
  verifyAnonymousCsrf(request);

  const limiter = loginRateLimiter(getRequestKey(request));
  if (!limiter.allowed) {
    sendJson(response, 429, {
      ok: false,
      message: 'Muitas tentativas de login. Aguarde alguns minutos.',
    });
    return;
  }

  const body = await readJsonBody(request);
  const { sanitized, errors } = validateLoginPayload(body);

  if (errors.length > 0) {
    sendJson(response, 422, {
      ok: false,
      message: errors[0],
      errors,
    });
    return;
  }

  const userMatches = safeEqual(sanitized.username, config.adminUsername);
  const passwordMatches = safeEqual(sanitized.password, config.adminPassword);

  if (!userMatches || !passwordMatches) {
    sendJson(response, 401, {
      ok: false,
      message: 'Usuario ou senha invalidos.',
    });
    return;
  }

  const sessionData = createSession(sanitized.username, config.sessionTtlHours);
  setAuthCookies(request, response, sessionData);

  sendJson(response, 200, {
    ok: true,
    user: {
      username: sanitized.username,
      name: config.ownerName,
    },
    business: {
      name: config.appName,
      city: config.city,
      phone: config.phoneDisplay,
      mapQueryUrl: config.mapQueryUrl,
    },
    csrfToken: sessionData.csrfToken,
  });
}

async function handleLogout(request, response) {
  const { cookies, session } = await requireSession(request);
  verifyCsrf(request, cookies, session);
  deleteSession(cookies.studio_session);
  clearAuthCookies(request, response);
  sendJson(response, 200, { ok: true });
}

async function handleAuthMe(request, response) {
  const { session } = await requireSession(request);

  sendJson(response, 200, {
    ok: true,
    user: {
      username: session.username,
      name: config.ownerName,
    },
    business: {
      name: config.appName,
      city: config.city,
      phone: config.phoneDisplay,
      mapQueryUrl: config.mapQueryUrl,
    },
  });
}

async function handleSummary(request, response) {
  await requireSession(request);
  sendJson(response, 200, {
    ok: true,
    summary: getSummary(),
  });
}

async function handleListClients(request, response) {
  await requireSession(request);
  sendJson(response, 200, {
    ok: true,
    clients: listClients(),
  });
}

async function handleCreateClient(request, response) {
  const { cookies, session } = await requireSession(request);
  verifyCsrf(request, cookies, session);

  const body = await readJsonBody(request);
  const { sanitized, errors } = validateClientPayload(body);

  if (errors.length > 0) {
    sendJson(response, 422, {
      ok: false,
      message: errors[0],
      errors,
    });
    return;
  }

  const client = createClient(sanitized);
  sendJson(response, 201, {
    ok: true,
    client,
  });
}

async function handleListAppointments(request, response) {
  await requireSession(request);
  sendJson(response, 200, {
    ok: true,
    appointments: listAppointments(),
  });
}

async function handleCreateAppointment(request, response) {
  const { cookies, session } = await requireSession(request);
  verifyCsrf(request, cookies, session);

  const body = await readJsonBody(request);
  const { sanitized, errors } = validateAppointmentPayload(body);

  if (errors.length > 0) {
    sendJson(response, 422, {
      ok: false,
      message: errors[0],
      errors,
    });
    return;
  }

  const appointment = createAppointment(sanitized);
  sendJson(response, 201, {
    ok: true,
    appointment,
  });
}

async function handleAppointmentStatus(request, response, appointmentId) {
  const { cookies, session } = await requireSession(request);
  verifyCsrf(request, cookies, session);

  const body = await readJsonBody(request);
  const { sanitized } = validateAppointmentStatusPayload(body);
  const appointment = updateAppointmentStatus(appointmentId, sanitized);

  sendJson(response, 200, {
    ok: true,
    appointment,
  });
}

async function handleClientHistory(request, response, clientId) {
  await requireSession(request);
  sendJson(response, 200, {
    ok: true,
    history: getClientHistory(clientId),
  });
}

async function handleClientNote(request, response, clientId) {
  const { cookies, session } = await requireSession(request);
  verifyCsrf(request, cookies, session);

  const body = await readJsonBody(request);
  const { sanitized, errors } = validateNotePayload(body);

  if (errors.length > 0) {
    sendJson(response, 422, {
      ok: false,
      message: errors[0],
      errors,
    });
    return;
  }

  const note = addClientNote(clientId, sanitized.content);
  sendJson(response, 201, {
    ok: true,
    note,
  });
}
