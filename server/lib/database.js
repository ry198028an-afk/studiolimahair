const fs = require('node:fs');
const { DatabaseSync } = require('node:sqlite');
const { config, getServiceByName, serviceCatalog } = require('../config.js');
const { generateToken, sha256 } = require('./security.js');
const { validateLeadStatus } = require('./validators.js');

let database;

function nowIso() {
  return new Date().toISOString();
}

function getBusinessNow() {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: config.timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });

  const parts = formatter.formatToParts(new Date());
  const values = Object.fromEntries(parts.filter((part) => part.type !== 'literal').map((part) => [part.type, part.value]));

  return {
    date: `${values.year}-${values.month}-${values.day}`,
    time: `${values.hour}:${values.minute}`,
  };
}

function toMinutes(time) {
  const [hours, minutes] = String(time).split(':').map(Number);
  return hours * 60 + minutes;
}

function minutesToTime(totalMinutes) {
  const hours = Math.floor(totalMinutes / 60)
    .toString()
    .padStart(2, '0');
  const minutes = (totalMinutes % 60).toString().padStart(2, '0');
  return `${hours}:${minutes}`;
}

function getWeekday(dateString) {
  const [year, month, day] = dateString.split('-').map(Number);
  return new Date(year, month - 1, day).getDay();
}

function initializeSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS clients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT DEFAULT '',
      profile TEXT DEFAULT '',
      preferences TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      client_status TEXT NOT NULL DEFAULT 'ativo',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS appointments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_id INTEGER NOT NULL,
      service_name TEXT NOT NULL,
      appointment_date TEXT NOT NULL,
      appointment_time TEXT NOT NULL,
      duration_minutes INTEGER NOT NULL DEFAULT 90,
      status TEXT NOT NULL DEFAULT 'agendado',
      price REAL NOT NULL DEFAULT 0,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS client_notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      service_interest TEXT NOT NULL,
      message TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'novo',
      source TEXT NOT NULL DEFAULT 'landing-page',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      csrf_token TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_clients_phone ON clients(phone);
    CREATE INDEX IF NOT EXISTS idx_appointments_date ON appointments(appointment_date, appointment_time);
    CREATE INDEX IF NOT EXISTS idx_notes_client ON client_notes(client_id, created_at);
    CREATE INDEX IF NOT EXISTS idx_leads_created ON leads(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
  `);

  ensureColumn(db, 'clients', 'hair_type', "TEXT DEFAULT ''");
  ensureColumn(db, 'clients', 'preferred_cut', "TEXT DEFAULT ''");
  ensureColumn(db, 'clients', 'preferred_color', "TEXT DEFAULT ''");
  ensureColumn(db, 'clients', 'loyalty_goal', `INTEGER NOT NULL DEFAULT ${config.loyaltyGoalDefault}`);
  ensureColumn(db, 'appointments', 'reminder_status', "TEXT NOT NULL DEFAULT 'pendente'");
  ensureColumn(db, 'appointments', 'reminder_scheduled_at', "TEXT DEFAULT ''");
  ensureColumn(db, 'appointments', 'source', "TEXT NOT NULL DEFAULT 'crm'");
  ensureColumn(db, 'leads', 'requested_date', "TEXT DEFAULT ''");
  ensureColumn(db, 'leads', 'requested_time', "TEXT DEFAULT ''");
}

function ensureColumn(db, tableName, columnName, sqlDefinition) {
  const columns = db.prepare(`PRAGMA table_info(${tableName})`).all();
  const hasColumn = columns.some((column) => column.name === columnName);

  if (!hasColumn) {
    db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${sqlDefinition}`);
  }
}

function seedData(db) {
  const totalClients = db.prepare('SELECT COUNT(*) AS total FROM clients').get().total;
  if (totalClients > 0) {
    return;
  }

  const createdAt = nowIso();
  const insertClient = db.prepare(`
    INSERT INTO clients (
      name, phone, email, profile, hair_type, preferred_cut, preferred_color, preferences, notes, client_status, loyalty_goal, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insertClient.run(
    'Marina Costa',
    '18998112233',
    'marina.costa@example.com',
    'Loiro iluminado',
    'ondulado',
    'long bob',
    'loiro amanteigado',
    'Prefere finalizacao com brilho e escova modelada.',
    'Cliente valoriza atendimento pontual.',
    'vip',
    5,
    createdAt,
    createdAt
  );

  insertClient.run(
    'Camila Souza',
    '18997776655',
    'camila.souza@example.com',
    'Corte e tratamento',
    'liso',
    'medio em camadas',
    'castanho natural',
    'Gosta de cronograma capilar e acabamento natural.',
    'Pedir retorno em 30 dias para manutencao.',
    'ativo',
    5,
    createdAt,
    createdAt
  );

  insertClient.run(
    'Renata Lima',
    '18996554433',
    '',
    'Escova premium',
    'cacheado',
    'pontas alinhadas',
    'morena iluminada',
    'Atendimento rapido antes de eventos.',
    'Indica o salao para amigas.',
    'ativo',
    5,
    createdAt,
    createdAt
  );

  const insertAppointment = db.prepare(`
    INSERT INTO appointments (
      client_id, service_name, appointment_date, appointment_time, duration_minutes, status, price, notes, reminder_status, reminder_scheduled_at, source, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const businessNow = getBusinessNow();
  const todayDate = businessNow.date;
  const [year, month, day] = todayDate.split('-').map(Number);
  const tomorrowDate = new Date(year, month - 1, day + 1).toISOString().slice(0, 10);

  insertAppointment.run(
    1,
    'Coloracao luminosa',
    todayDate,
    '09:00',
    150,
    'agendado',
    290,
    'Mechas com acabamento luminoso.',
    'pendente',
    '',
    'crm',
    createdAt,
    createdAt
  );

  insertAppointment.run(
    2,
    'Tratamento capilar luxo',
    todayDate,
    '14:30',
    90,
    'concluido',
    170,
    'Aplicado protocolo de recuperacao.',
    'concluido',
    '',
    'crm',
    createdAt,
    createdAt
  );

  insertAppointment.run(
    3,
    'Escova premium',
    tomorrowDate,
    '10:00',
    60,
    'agendado',
    90,
    'Cliente vai para evento social.',
    'pendente',
    '',
    'crm',
    createdAt,
    createdAt
  );

  db.prepare(`
    INSERT INTO client_notes (client_id, content, created_at)
    VALUES (?, ?, ?)
  `).run(1, 'Manter tom dourado suave e reforcar home care.', createdAt);

  db.prepare(`
    INSERT INTO leads (name, phone, service_interest, message, status, source, requested_date, requested_time, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'Juliana Prado',
    '18991234567',
    'Coloracao luminosa',
    'Gostaria de agendar avaliacao para renovar as mechas.',
    'novo',
    'landing-page',
    tomorrowDate,
    '11:30',
    createdAt
  );
}

function ensureDatabase() {
  if (database) {
    return database;
  }

  fs.mkdirSync(config.dataDir, { recursive: true });
  database = new DatabaseSync(config.dbPath);
  database.exec('PRAGMA journal_mode = WAL;');
  database.exec('PRAGMA foreign_keys = ON;');
  database.exec('PRAGMA synchronous = NORMAL;');
  initializeSchema(database);
  seedData(database);
  cleanupExpiredSessions(database);
  return database;
}

function cleanupExpiredSessions(db = ensureDatabase()) {
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(nowIso());
}

function getClientById(clientId) {
  return ensureDatabase()
    .prepare('SELECT * FROM clients WHERE id = ?')
    .get(clientId);
}

function getAppointmentsForDate(appointmentDate) {
  return ensureDatabase()
    .prepare(`
      SELECT appointment_time, duration_minutes
      FROM appointments
      WHERE appointment_date = ? AND status = 'agendado'
    `)
    .all(appointmentDate);
}

function hasAppointmentConflict({ appointmentDate, appointmentTime, durationMinutes, ignoreId = 0 }) {
  const appointments = ensureDatabase()
    .prepare(`
      SELECT id, appointment_time, duration_minutes
      FROM appointments
      WHERE appointment_date = ? AND status = 'agendado' AND id != ?
    `)
    .all(appointmentDate, ignoreId);

  const requestedStart = toMinutes(appointmentTime);
  const requestedEnd = requestedStart + durationMinutes;

  return appointments.some((appointment) => {
    const existingStart = toMinutes(appointment.appointment_time);
    const existingEnd = existingStart + appointment.duration_minutes;
    return requestedStart < existingEnd && requestedEnd > existingStart;
  });
}

function isWithinBookingWindow({ appointmentDate, appointmentTime, durationMinutes }) {
  const weekday = getWeekday(appointmentDate);
  const windows = config.bookingSchedule[weekday] || [];
  const start = toMinutes(appointmentTime);
  const end = start + durationMinutes;

  return windows.some((window) => {
    const windowStart = toMinutes(window.start);
    const windowEnd = toMinutes(window.end);
    return start >= windowStart && end <= windowEnd;
  });
}

function isPastBusinessSlot({ appointmentDate, appointmentTime }) {
  const businessNow = getBusinessNow();
  return (
    appointmentDate < businessNow.date ||
    (appointmentDate === businessNow.date && toMinutes(appointmentTime) <= toMinutes(businessNow.time))
  );
}

function buildLoyaltySnapshot(clientRecord) {
  const completedVisits = Number(clientRecord.completed_visits || 0);
  const goal = Number(clientRecord.loyalty_goal || config.loyaltyGoalDefault);
  const visitsInCycle = completedVisits > 0 && completedVisits % goal === 0 ? goal : completedVisits % goal;
  const remaining = visitsInCycle === goal ? 0 : goal - visitsInCycle;

  return {
    goal,
    completedVisits,
    visitsInCycle,
    remaining,
    progressPercent: Math.round((visitsInCycle / goal) * 100),
    unlocked: completedVisits > 0 && completedVisits % goal === 0,
    rewardLabel: 'Benefit premium no proximo ciclo',
  };
}

function decorateClientRecord(record) {
  return {
    ...record,
    loyalty: buildLoyaltySnapshot(record),
  };
}

function getServiceCatalog() {
  return serviceCatalog;
}

function getAvailability({ date, serviceName }) {
  const selectedService = getServiceByName(serviceName) || serviceCatalog[0];

  if (!date) {
    return {
      date: '',
      service: selectedService,
      slots: [],
      windows: [],
      closed: true,
      reason: 'Selecione uma data para ver os horarios disponiveis.',
    };
  }

  const weekday = getWeekday(date);
  const windows = config.bookingSchedule[weekday] || [];

  if (!windows.length) {
    return {
      date,
      service: selectedService,
      slots: [],
      windows: [],
      closed: true,
      reason: 'O salao nao atende nesta data. Escolha um dia util.',
    };
  }

  const businessNow = getBusinessNow();
  const occupied = getAppointmentsForDate(date);
  const slots = [];

  for (const window of windows) {
    const start = toMinutes(window.start);
    const end = toMinutes(window.end);

    for (let current = start; current + selectedService.durationMinutes <= end; current += config.slotIntervalMinutes) {
      const candidateTime = minutesToTime(current);
      const candidateEnd = current + selectedService.durationMinutes;
      const isTaken = occupied.some((appointment) => {
        const occupiedStart = toMinutes(appointment.appointment_time);
        const occupiedEnd = occupiedStart + appointment.duration_minutes;
        return current < occupiedEnd && candidateEnd > occupiedStart;
      });

      const isPast =
        date < businessNow.date || (date === businessNow.date && current <= toMinutes(businessNow.time));

      if (!isTaken && !isPast) {
        slots.push(candidateTime);
      }
    }
  }

  return {
    date,
    service: selectedService,
    slots,
    windows,
    closed: false,
    reason: slots.length ? '' : 'Nao ha horarios livres neste dia para o servico selecionado.',
  };
}

function getSummary() {
  const db = ensureDatabase();
  const businessNow = getBusinessNow();
  const monthStart = `${businessNow.date.slice(0, 7)}-01`;
  const loyaltyHighlights = db
    .prepare(`
      SELECT
        clients.*,
        COUNT(CASE WHEN appointments.status = 'concluido' THEN 1 END) AS completed_visits
      FROM clients
      LEFT JOIN appointments ON appointments.client_id = clients.id
      GROUP BY clients.id
      HAVING completed_visits > 0
      ORDER BY completed_visits DESC, clients.updated_at DESC
      LIMIT 4
    `)
    .all()
    .map(decorateClientRecord);

  return {
    totals: {
      clients: db.prepare('SELECT COUNT(*) AS total FROM clients').get().total,
      leads: db.prepare("SELECT COUNT(*) AS total FROM leads WHERE status != 'convertido'").get().total,
      todayAppointments: db.prepare('SELECT COUNT(*) AS total FROM appointments WHERE appointment_date = ?').get(businessNow.date)
        .total,
      completedThisMonth: db
        .prepare("SELECT COUNT(*) AS total FROM appointments WHERE status = 'concluido' AND appointment_date >= ?")
        .get(monthStart).total,
      activeLoyaltyMembers: loyaltyHighlights.length,
    },
    nextAppointments: db
      .prepare(`
        SELECT
          appointments.id,
          appointments.service_name,
          appointments.appointment_date,
          appointments.appointment_time,
          appointments.status,
          appointments.price,
          appointments.reminder_status,
          clients.name AS client_name,
          clients.phone AS client_phone
        FROM appointments
        INNER JOIN clients ON clients.id = appointments.client_id
        WHERE appointments.appointment_date >= ?
        ORDER BY appointments.appointment_date ASC, appointments.appointment_time ASC
        LIMIT 6
      `)
      .all(businessNow.date),
    recentLeads: db
      .prepare(`
        SELECT id, name, phone, service_interest, message, status, requested_date, requested_time, created_at
        FROM leads
        ORDER BY created_at DESC
        LIMIT 5
      `)
      .all(),
    loyaltyHighlights,
  };
}

function listClients() {
  return ensureDatabase()
    .prepare(`
      SELECT
        clients.*,
        MAX(CASE WHEN appointments.status = 'concluido' THEN appointments.appointment_date END) AS last_completed_date,
        COUNT(CASE WHEN appointments.status = 'concluido' THEN 1 END) AS completed_visits
      FROM clients
      LEFT JOIN appointments ON appointments.client_id = clients.id
      GROUP BY clients.id
      ORDER BY clients.created_at DESC
    `)
    .all()
    .map(decorateClientRecord);
}

function createClient(payload) {
  const db = ensureDatabase();
  const timestamp = nowIso();
  const result = db
    .prepare(`
      INSERT INTO clients (
        name, phone, email, profile, hair_type, preferred_cut, preferred_color, preferences, notes, client_status, loyalty_goal, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      payload.name,
      payload.phone,
      payload.email,
      payload.profile,
      payload.hairType,
      payload.preferredCut,
      payload.preferredColor,
      payload.preferences,
      payload.notes,
      payload.clientStatus,
      payload.loyaltyGoal,
      timestamp,
      timestamp
    );

  return listClients().find((client) => client.id === Number(result.lastInsertRowid));
}

function listAppointments() {
  return ensureDatabase()
    .prepare(`
      SELECT
        appointments.*,
        clients.name AS client_name,
        clients.phone AS client_phone
      FROM appointments
      INNER JOIN clients ON clients.id = appointments.client_id
      ORDER BY appointments.appointment_date DESC, appointments.appointment_time DESC
    `)
    .all();
}

function createAppointment(payload) {
  const db = ensureDatabase();
  const client = getClientById(payload.clientId);
  const service = getServiceByName(payload.serviceName);
  const durationMinutes = payload.durationMinutes || service?.durationMinutes || 90;
  const price = payload.price || service?.priceFrom || 0;

  if (!client) {
    const error = new Error('Cliente nao encontrado.');
    error.statusCode = 404;
    throw error;
  }

  if (payload.status === 'agendado' && !isWithinBookingWindow({ ...payload, durationMinutes })) {
    const error = new Error('Escolha um horario dentro da agenda de atendimento do salao.');
    error.statusCode = 422;
    throw error;
  }

  if (payload.status === 'agendado' && isPastBusinessSlot(payload)) {
    const error = new Error('Escolha um horario futuro para concluir o agendamento.');
    error.statusCode = 422;
    throw error;
  }

  if (hasAppointmentConflict({ ...payload, durationMinutes })) {
    const error = new Error('Ja existe um agendamento neste intervalo.');
    error.statusCode = 409;
    throw error;
  }

  const timestamp = nowIso();
  const result = db
    .prepare(`
      INSERT INTO appointments (
        client_id, service_name, appointment_date, appointment_time, duration_minutes, status, price, notes, reminder_status, reminder_scheduled_at, source, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      payload.clientId,
      service?.name || payload.serviceName,
      payload.appointmentDate,
      payload.appointmentTime,
      durationMinutes,
      payload.status,
      price,
      payload.notes,
      payload.status === 'agendado' ? 'pendente' : payload.status,
      '',
      payload.source || 'crm',
      timestamp,
      timestamp
    );

  return db
    .prepare(`
      SELECT appointments.*, clients.name AS client_name, clients.phone AS client_phone
      FROM appointments
      INNER JOIN clients ON clients.id = appointments.client_id
      WHERE appointments.id = ?
    `)
    .get(Number(result.lastInsertRowid));
}

function updateAppointmentStatus(appointmentId, payload) {
  const db = ensureDatabase();
  const current = db.prepare('SELECT * FROM appointments WHERE id = ?').get(appointmentId);

  if (!current) {
    const error = new Error('Agendamento nao encontrado.');
    error.statusCode = 404;
    throw error;
  }

  const mergedNotes = [current.notes, payload.notes].filter(Boolean).join('\n').slice(0, 280);
  const reminderStatus = payload.status === 'agendado' ? 'pendente' : payload.status;

  db.prepare(`
    UPDATE appointments
    SET status = ?, notes = ?, reminder_status = ?, updated_at = ?
    WHERE id = ?
  `).run(payload.status, mergedNotes, reminderStatus, nowIso(), appointmentId);

  return db
    .prepare(`
      SELECT appointments.*, clients.name AS client_name, clients.phone AS client_phone
      FROM appointments
      INNER JOIN clients ON clients.id = appointments.client_id
      WHERE appointments.id = ?
    `)
    .get(appointmentId);
}

function getClientHistory(clientId) {
  const client = getClientById(clientId);

  if (!client) {
    const error = new Error('Cliente nao encontrado.');
    error.statusCode = 404;
    throw error;
  }

  const db = ensureDatabase();
  const completedVisits = db
    .prepare("SELECT COUNT(*) AS total FROM appointments WHERE client_id = ? AND status = 'concluido'")
    .get(clientId).total;

  return {
    client: decorateClientRecord({
      ...client,
      completed_visits: completedVisits,
    }),
    appointments: db
      .prepare(`
        SELECT id, service_name, appointment_date, appointment_time, status, price, notes, reminder_status, source, created_at
        FROM appointments
        WHERE client_id = ?
        ORDER BY appointment_date DESC, appointment_time DESC
      `)
      .all(clientId),
    notes: db
      .prepare(`
        SELECT id, content, created_at
        FROM client_notes
        WHERE client_id = ?
        ORDER BY created_at DESC
      `)
      .all(clientId),
  };
}

function addClientNote(clientId, content) {
  const client = getClientById(clientId);

  if (!client) {
    const error = new Error('Cliente nao encontrado.');
    error.statusCode = 404;
    throw error;
  }

  const db = ensureDatabase();
  const timestamp = nowIso();
  const result = db
    .prepare(`
      INSERT INTO client_notes (client_id, content, created_at)
      VALUES (?, ?, ?)
    `)
    .run(clientId, content, timestamp);

  return db.prepare('SELECT * FROM client_notes WHERE id = ?').get(Number(result.lastInsertRowid));
}

function createLead(payload) {
  const db = ensureDatabase();
  const timestamp = nowIso();
  const result = db
    .prepare(`
      INSERT INTO leads (name, phone, service_interest, message, status, source, requested_date, requested_time, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      payload.name,
      payload.phone,
      payload.serviceInterest,
      payload.message,
      'novo',
      payload.source || 'landing-page',
      payload.requestedDate || '',
      payload.requestedTime || '',
      timestamp
    );

  return db.prepare('SELECT * FROM leads WHERE id = ?').get(Number(result.lastInsertRowid));
}

function updateLeadStatus(leadId, status) {
  const db = ensureDatabase();
  db.prepare('UPDATE leads SET status = ? WHERE id = ?').run(validateLeadStatus(status), leadId);
  return db.prepare('SELECT * FROM leads WHERE id = ?').get(leadId);
}

function createSession(username, ttlHours) {
  cleanupExpiredSessions();

  const db = ensureDatabase();
  const token = generateToken(32);
  const csrfToken = generateToken(24);
  const expiresAt = new Date(Date.now() + ttlHours * 60 * 60 * 1000).toISOString();

  db.prepare(`
    INSERT INTO sessions (username, token_hash, csrf_token, expires_at, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(username, sha256(token), csrfToken, expiresAt, nowIso());

  return { token, csrfToken, expiresAt };
}

function getSession(sessionToken) {
  cleanupExpiredSessions();

  if (!sessionToken) {
    return null;
  }

  return ensureDatabase()
    .prepare(`
      SELECT username, csrf_token, expires_at
      FROM sessions
      WHERE token_hash = ?
    `)
    .get(sha256(sessionToken));
}

function deleteSession(sessionToken) {
  if (!sessionToken) {
    return;
  }

  ensureDatabase().prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(sessionToken));
}

function initializeDatabase() {
  ensureDatabase();
}

module.exports = {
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
  updateLeadStatus,
};
