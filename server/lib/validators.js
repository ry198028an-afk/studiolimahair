const CLIENT_STATUSES = new Set(['vip', 'ativo', 'lead']);
const APPOINTMENT_STATUSES = new Set(['agendado', 'concluido', 'cancelado']);
const LEAD_STATUSES = new Set(['novo', 'contatado', 'convertido']);

function collapseWhitespace(value) {
  return value.replace(/\s+/g, ' ').trim();
}

function sanitizeText(value, maxLength = 160) {
  if (typeof value !== 'string') {
    return '';
  }

  return collapseWhitespace(value.replace(/<[^>]*>/g, '').replace(/[<>]/g, '').slice(0, maxLength));
}

function sanitizeMultilineText(value, maxLength = 600) {
  if (typeof value !== 'string') {
    return '';
  }

  return value
    .replace(/<[^>]*>/g, '')
    .replace(/[<>]/g, '')
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => collapseWhitespace(line))
    .filter(Boolean)
    .join('\n')
    .slice(0, maxLength);
}

function normalizePhone(value) {
  if (typeof value !== 'string') {
    return '';
  }

  return value.replace(/\D/g, '').slice(0, 13);
}

function normalizeEmail(value) {
  if (typeof value !== 'string') {
    return '';
  }

  return value.trim().toLowerCase().slice(0, 120);
}

function validateDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function validateTime(value) {
  return /^\d{2}:\d{2}$/.test(value);
}

function validateStatus(value, allowedValues, fallback) {
  return allowedValues.has(value) ? value : fallback;
}

function validateLeadPayload(payload) {
  const sanitized = {
    name: sanitizeText(payload.name, 80),
    phone: normalizePhone(payload.phone),
    serviceInterest: sanitizeText(payload.serviceInterest, 60),
    message: sanitizeMultilineText(payload.message, 360),
    website: sanitizeText(payload.website, 60),
    requestedDate: sanitizeText(payload.requestedDate, 10),
    requestedTime: sanitizeText(payload.requestedTime, 5),
    source: sanitizeText(payload.source, 40) || 'landing-page',
  };
  const errors = [];

  if (!sanitized.name || sanitized.name.length < 3) {
    errors.push('Informe um nome valido.');
  }

  if (sanitized.phone.length < 10) {
    errors.push('Informe um telefone ou WhatsApp valido.');
  }

  if (!sanitized.serviceInterest) {
    errors.push('Escolha o servico desejado.');
  }

  if (sanitized.website) {
    errors.push('Envio invalido.');
  }

  if (sanitized.requestedDate && !validateDate(sanitized.requestedDate)) {
    errors.push('Data informada no assistente e invalida.');
  }

  if (sanitized.requestedTime && !validateTime(sanitized.requestedTime)) {
    errors.push('Horario informado no assistente e invalido.');
  }

  return { sanitized, errors };
}

function validateLoginPayload(payload) {
  const sanitized = {
    username: sanitizeText(payload.username, 60),
    password: typeof payload.password === 'string' ? payload.password.slice(0, 120) : '',
  };
  const errors = [];

  if (!sanitized.username) {
    errors.push('Informe o usuario.');
  }

  if (!sanitized.password) {
    errors.push('Informe a senha.');
  }

  return { sanitized, errors };
}

function validateClientPayload(payload) {
  const loyaltyGoal = Number(payload.loyaltyGoal ?? 5);
  const sanitized = {
    name: sanitizeText(payload.name, 80),
    phone: normalizePhone(payload.phone),
    email: normalizeEmail(payload.email),
    profile: sanitizeText(payload.profile, 60),
    hairType: sanitizeText(payload.hairType, 40),
    preferredCut: sanitizeText(payload.preferredCut, 60),
    preferredColor: sanitizeText(payload.preferredColor, 60),
    preferences: sanitizeMultilineText(payload.preferences, 280),
    notes: sanitizeMultilineText(payload.notes, 280),
    clientStatus: validateStatus(sanitizeText(payload.clientStatus, 16), CLIENT_STATUSES, 'ativo'),
    loyaltyGoal: Number.isFinite(loyaltyGoal) ? loyaltyGoal : 5,
  };
  const errors = [];

  if (!sanitized.name || sanitized.name.length < 3) {
    errors.push('Nome do cliente invalido.');
  }

  if (sanitized.phone.length < 10) {
    errors.push('Telefone invalido.');
  }

  if (sanitized.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sanitized.email)) {
    errors.push('E-mail invalido.');
  }

  if (!Number.isInteger(sanitized.loyaltyGoal) || sanitized.loyaltyGoal < 3 || sanitized.loyaltyGoal > 12) {
    errors.push('Meta de fidelidade invalida.');
  }

  return { sanitized, errors };
}

function validateAppointmentPayload(payload) {
  const durationMinutes = Number(payload.durationMinutes ?? 0);
  const price = Number(payload.price ?? 0);
  const sanitized = {
    clientId: Number(payload.clientId),
    serviceName: sanitizeText(payload.serviceName, 80),
    appointmentDate: sanitizeText(payload.appointmentDate, 10),
    appointmentTime: sanitizeText(payload.appointmentTime, 5),
    durationMinutes: Number.isFinite(durationMinutes) ? durationMinutes : 0,
    status: validateStatus(sanitizeText(payload.status, 16), APPOINTMENT_STATUSES, 'agendado'),
    price: Number.isFinite(price) ? price : 0,
    notes: sanitizeMultilineText(payload.notes, 280),
    source: sanitizeText(payload.source, 24) || 'crm',
  };
  const errors = [];

  if (!Number.isInteger(sanitized.clientId) || sanitized.clientId <= 0) {
    errors.push('Selecione um cliente valido.');
  }

  if (!sanitized.serviceName) {
    errors.push('Informe o servico.');
  }

  if (!validateDate(sanitized.appointmentDate)) {
    errors.push('Data do agendamento invalida.');
  }

  if (!validateTime(sanitized.appointmentTime)) {
    errors.push('Horario invalido.');
  }

  if (sanitized.durationMinutes && (sanitized.durationMinutes < 30 || sanitized.durationMinutes > 360)) {
    errors.push('Duracao invalida.');
  }

  if (sanitized.price < 0 || sanitized.price > 10000) {
    errors.push('Valor invalido.');
  }

  return { sanitized, errors };
}

function validateAppointmentStatusPayload(payload) {
  return {
    sanitized: {
      status: validateStatus(sanitizeText(payload.status, 16), APPOINTMENT_STATUSES, 'agendado'),
      notes: sanitizeMultilineText(payload.notes, 280),
    },
    errors: [],
  };
}

function validateNotePayload(payload) {
  const sanitized = {
    content: sanitizeMultilineText(payload.content, 400),
  };
  const errors = [];

  if (!sanitized.content || sanitized.content.length < 6) {
    errors.push('Escreva uma observacao mais completa.');
  }

  return { sanitized, errors };
}

function validateLeadStatus(value) {
  return validateStatus(sanitizeText(value, 16), LEAD_STATUSES, 'novo');
}

module.exports = {
  normalizeEmail,
  normalizePhone,
  sanitizeMultilineText,
  sanitizeText,
  validateAppointmentPayload,
  validateAppointmentStatusPayload,
  validateClientPayload,
  validateDate,
  validateLeadPayload,
  validateLeadStatus,
  validateLoginPayload,
  validateNotePayload,
  validateTime,
};
