let csrfToken = '';
let publicContext = {
  whatsappUrl: '',
};

export async function ensureCsrfToken(force = false) {
  if (csrfToken && !force) {
    return { csrfToken, ...publicContext };
  }

  const response = await fetch('/api/csrf-token', {
    credentials: 'same-origin',
    headers: {
      accept: 'application/json',
    },
  });
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message ?? 'Nao foi possivel iniciar a sessao segura.');
  }

  csrfToken = data.csrfToken ?? csrfToken;
  publicContext = {
    ...publicContext,
    whatsappUrl: data.whatsappUrl ?? publicContext.whatsappUrl,
  };

  return { csrfToken, ...publicContext };
}

export async function api(path, options = {}) {
  const method = (options.method ?? 'GET').toUpperCase();
  const isWriteMethod = !['GET', 'HEAD'].includes(method);

  if (isWriteMethod) {
    await ensureCsrfToken();
  }

  const headers = {
    accept: 'application/json',
    ...(options.headers ?? {}),
  };

  if (isWriteMethod) {
    headers['x-csrf-token'] = csrfToken;
  }

  if (options.body !== undefined) {
    headers['content-type'] = 'application/json';
  }

  const response = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  let data = {};
  try {
    data = await response.json();
  } catch {
    data = {};
  }

  if (data.csrfToken) {
    csrfToken = data.csrfToken;
  }

  if (data.whatsappUrl) {
    publicContext = {
      ...publicContext,
      whatsappUrl: data.whatsappUrl,
    };
  }

  if (!response.ok) {
    const error = new Error(data.message ?? 'Nao foi possivel concluir a acao.');
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

export function getPublicContext() {
  return {
    ...publicContext,
    csrfToken,
  };
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatPhone(value) {
  const digits = String(value ?? '').replace(/\D/g, '');

  if (digits.length === 11) {
    return digits.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3');
  }

  if (digits.length === 13) {
    return digits.replace(/(\d{2})(\d{2})(\d{5})(\d{4})/, '+$1 ($2) $3-$4');
  }

  return value ?? '';
}

export function normalizePhoneInput(value) {
  return String(value ?? '')
    .replace(/\D/g, '')
    .slice(0, 11)
    .replace(/(\d{2})(\d)/, '($1) $2')
    .replace(/(\d{5})(\d)/, '$1-$2')
    .slice(0, 15);
}

export function formatCurrency(value) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number(value) || 0);
}

export function formatDate(dateString) {
  if (!dateString) {
    return '';
  }

  const [year, month, day] = dateString.split('-').map(Number);
  const date = new Date(year, month - 1, day);

  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatLongDate(dateString) {
  if (!dateString) {
    return '';
  }

  const [year, month, day] = dateString.split('-').map(Number);
  const date = new Date(year, month - 1, day);

  return new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
  }).format(date);
}

function formatDateForMessage(dateString) {
  if (!dateString) {
    return '';
  }

  const [year, month, day] = dateString.split('-');
  return `${day}/${month}/${year}`;
}

export function formatDateTime(dateString, timeString) {
  return `${formatDate(dateString)} as ${timeString}`;
}

export function getTodayIsoDate() {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(new Date());
}

export function buildWhatsappBookingUrl({ serviceName, requestedDate, requestedTime }) {
  const baseMessage =
    serviceName && requestedDate && requestedTime
      ? `Ola! Quero agendar ${serviceName} para ${formatDateForMessage(requestedDate)} as ${requestedTime}`
      : 'Ola! Gostaria de agendar um horario no Studio Lima Hair';

  return `https://wa.me/5518996722448?text=${encodeURIComponent(baseMessage)}`;
}

export function whatsappLinkForPhone(value) {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (!digits) {
    return '#';
  }

  if (digits.length === 11) {
    return `https://wa.me/55${digits}`;
  }

  return `https://wa.me/${digits}`;
}

export function showToast(message, tone = 'success') {
  const container = document.querySelector('[data-toast-container]');
  if (!container) {
    return;
  }

  const toast = document.createElement('div');
  toast.className = `toast toast--${tone}`;
  toast.textContent = message;
  container.append(toast);

  requestAnimationFrame(() => {
    toast.classList.add('toast--visible');
  });

  window.setTimeout(() => {
    toast.classList.remove('toast--visible');
    window.setTimeout(() => toast.remove(), 250);
  }, 3200);
}

export function setCurrentYear() {
  document.querySelectorAll('[data-current-year]').forEach((element) => {
    element.textContent = String(new Date().getFullYear());
  });
}
