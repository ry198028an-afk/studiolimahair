import {
  api,
  ensureCsrfToken,
  escapeHtml,
  formatCurrency,
  formatDate,
  formatDateTime,
  formatPhone,
  getTodayIsoDate,
  normalizePhoneInput,
  setCurrentYear,
  showToast,
  whatsappLinkForPhone,
} from './shared.js';

const state = {
  user: null,
  summary: null,
  clients: [],
  appointments: [],
  services: [],
  history: null,
};

const elements = {
  authCard: document.querySelector('#auth-card'),
  crmApp: document.querySelector('#crm-dashboard'),
  loginForm: document.querySelector('#login-form'),
  logoutButton: document.querySelector('#logout-button'),
  clientForm: document.querySelector('#client-form'),
  appointmentForm: document.querySelector('#appointment-form'),
  noteForm: document.querySelector('#note-form'),
  historyClientSelect: document.querySelector('#history-client'),
  historyClientCard: document.querySelector('#history-client-card'),
  appointmentClientSelect: document.querySelector('#appointment-client'),
  appointmentServiceSelect: document.querySelector('#appointment-service'),
  appointmentDate: document.querySelector('#appointment-date'),
  appointmentTime: document.querySelector('#appointment-time'),
  appointmentDuration: document.querySelector('#appointment-duration'),
  appointmentPrice: document.querySelector('#appointment-price'),
  availabilityStatus: document.querySelector('#crm-availability-status'),
  availabilitySlots: document.querySelector('#crm-availability-slots'),
  clientList: document.querySelector('#client-list'),
  appointmentList: document.querySelector('#appointment-list'),
  leadsList: document.querySelector('#lead-list'),
  loyaltyHighlights: document.querySelector('#loyalty-highlights'),
  historyList: document.querySelector('#history-list'),
  clientSearch: document.querySelector('#client-search'),
  appointmentFilter: document.querySelector('#appointment-filter'),
  statsClients: document.querySelector('#stat-clients'),
  statsLeads: document.querySelector('#stat-leads'),
  statsToday: document.querySelector('#stat-today'),
  statsCompleted: document.querySelector('#stat-completed'),
  statsLoyalty: document.querySelector('#stat-loyalty'),
  nextAppointments: document.querySelector('#next-appointments'),
  crmUser: document.querySelector('#crm-user'),
  crmMeta: document.querySelector('#crm-meta'),
  sidebarFooterCopy: document.querySelector('.sidebar-footer p'),
  clientPanelHeading: document.querySelector('#client-form')?.closest('.panel')?.querySelector('.panel__header h3'),
};

setCurrentYear();
initializeCrm();

async function initializeCrm() {
  initializePhoneMasks();
  elements.appointmentDate.min = getTodayIsoDate();
  normalizeCrmCopy();

  try {
    await ensureCsrfToken();
    const servicesResponse = await api('/api/services');
    state.services = servicesResponse.services ?? [];
    hydrateServiceSelect();

    const me = await api('/api/auth/me');
    state.user = me.user;
    showDashboard(me.business);
    normalizeCrmCopy(me.business);
    await refreshDashboard();
  } catch (error) {
    showAuth();
  }

  bindEvents();
}

function bindEvents() {
  elements.loginForm?.addEventListener('submit', handleLogin);
  elements.logoutButton?.addEventListener('click', handleLogout);
  elements.clientForm?.addEventListener('submit', handleCreateClient);
  elements.appointmentForm?.addEventListener('submit', handleCreateAppointment);
  elements.noteForm?.addEventListener('submit', handleCreateNote);
  elements.historyClientSelect?.addEventListener('change', () => {
    void loadHistory(Number(elements.historyClientSelect.value));
  });
  elements.clientSearch?.addEventListener('input', renderClients);
  elements.appointmentFilter?.addEventListener('change', renderAppointments);
  elements.appointmentServiceSelect?.addEventListener('change', () => {
    syncAppointmentDefaults();
    void loadAvailability();
  });
  elements.appointmentDate?.addEventListener('change', () => {
    void loadAvailability();
  });

  elements.clientList?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-history-id]');
    if (!button) {
      return;
    }

    const clientId = Number(button.dataset.historyId);
    elements.historyClientSelect.value = String(clientId);
    void loadHistory(clientId);
  });

  elements.appointmentList?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-status-update]');
    if (!button) {
      return;
    }

    void updateAppointmentStatus(Number(button.dataset.appointmentId), button.dataset.statusUpdate);
  });

  elements.availabilitySlots?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-slot-time]');
    if (!button) {
      return;
    }

    elements.availabilitySlots.querySelectorAll('.slot-button').forEach((item) => {
      item.classList.toggle('is-active', item.dataset.slotTime === button.dataset.slotTime);
    });
    elements.appointmentTime.value = button.dataset.slotTime;
  });
}

function initializePhoneMasks() {
  document.querySelectorAll('input[type="tel"]').forEach((input) => {
    input.addEventListener('input', () => {
      input.value = normalizePhoneInput(input.value);
    });
  });
}

function normalizeCrmCopy(business = null) {
  const bullet = String.fromCharCode(8226);
  const brokenBullet = String.fromCharCode(226) + String.fromCharCode(8364) + String.fromCharCode(162);
  const normalize = (value) => String(value ?? '').replaceAll(brokenBullet, '|').replaceAll(bullet, '|');

  if (business && elements.crmMeta) {
    elements.crmMeta.textContent = `${business.name} | ${business.city} | ${business.phone}`;
  }

  if (elements.sidebarFooterCopy) {
    elements.sidebarFooterCopy.innerHTML = `&copy; ${new Date().getFullYear()} Studio Lima Hair`;
  }

  if (elements.clientPanelHeading) {
    elements.clientPanelHeading.textContent = 'Cadastro avancado';
  }

  document.querySelectorAll('#crm-dashboard option, #crm-dashboard .entity-card__note, #crm-dashboard .history-client-card__meta span').forEach((node) => {
    node.textContent = normalize(node.textContent);
  });
}

function showAuth() {
  elements.authCard.hidden = false;
  elements.crmApp.hidden = true;
}

function showDashboard(business = null) {
  elements.authCard.hidden = true;
  elements.crmApp.hidden = false;
  elements.crmUser.textContent = state.user?.name ?? 'Girlene';

  if (business) {
    elements.crmMeta.textContent = `${business.name} • ${business.city} • ${business.phone}`;
  }
}

async function refreshDashboard() {
  const [summaryData, clientsData, appointmentsData] = await Promise.all([
    api('/api/dashboard/summary'),
    api('/api/clients'),
    api('/api/appointments'),
  ]);

  state.summary = summaryData.summary;
  state.clients = clientsData.clients;
  state.appointments = appointmentsData.appointments;

  renderStats();
  renderNextAppointments();
  renderClients();
  renderAppointments();
  renderLeads();
  renderLoyaltyHighlights();
  hydrateClientSelects();
  normalizeCrmCopy();

  const selectedClient = Number(elements.historyClientSelect.value || state.clients[0]?.id || 0);
  if (selectedClient) {
    await loadHistory(selectedClient);
  } else {
    elements.historyList.innerHTML = '<p class="empty-state">Cadastre o primeiro cliente para visualizar historico.</p>';
    elements.historyClientCard.innerHTML = '<p class="empty-state">Nenhuma cliente selecionada.</p>';
  }
}

function hydrateServiceSelect() {
  if (!elements.appointmentServiceSelect) {
    return;
  }

  const options = state.services
    .map((service) => `<option value="${escapeHtml(service.name)}">${escapeHtml(service.name)}</option>`)
    .join('');
  elements.appointmentServiceSelect.innerHTML = '<option value="">Selecione</option>' + options;
}

function hydrateClientSelects() {
  const options = state.clients
    .map(
      (client) =>
        `<option value="${client.id}">${escapeHtml(client.name)} • ${escapeHtml(formatPhone(client.phone))}</option>`
    )
    .join('');

  const placeholder = '<option value="">Selecione uma cliente</option>';
  elements.appointmentClientSelect.innerHTML = placeholder + options;
  elements.historyClientSelect.innerHTML = options;

  if (state.clients[0] && !elements.historyClientSelect.value) {
    elements.historyClientSelect.value = String(state.clients[0].id);
  }
}

function syncAppointmentDefaults() {
  const service = state.services.find((item) => item.name === elements.appointmentServiceSelect.value);
  if (!service) {
    return;
  }

  elements.appointmentDuration.value = String(service.durationMinutes);
  elements.appointmentPrice.value = String(service.priceFrom);
}

async function loadAvailability() {
  const selectedService = elements.appointmentServiceSelect.value;
  const selectedDate = elements.appointmentDate.value;

  if (!selectedService || !selectedDate) {
    elements.availabilityStatus.textContent = 'Escolha servico e data para consultar a agenda.';
    elements.availabilitySlots.innerHTML = '';
    return;
  }

  elements.availabilityStatus.textContent = 'Consultando agenda...';
  elements.availabilitySlots.innerHTML = '';

  try {
    const response = await api(
      `/api/availability?date=${encodeURIComponent(selectedDate)}&service=${encodeURIComponent(selectedService)}`
    );
    const availability = response.availability;

    if (!availability.slots.length) {
      elements.availabilityStatus.textContent = availability.reason || 'Nao ha horarios livres.';
      elements.availabilitySlots.innerHTML =
        '<p class="empty-state">Sem horarios livres para esse servico nesta data.</p>';
      return;
    }

    elements.availabilityStatus.textContent = `Agenda livre para ${availability.service.name} em ${formatDate(
      availability.date
    )}.`;
    elements.availabilitySlots.innerHTML = availability.slots
      .map((slot) => `<button class="slot-button" type="button" data-slot-time="${slot}">${slot}</button>`)
      .join('');
  } catch (error) {
    elements.availabilityStatus.textContent = 'Nao foi possivel consultar a agenda.';
    showToast(error.message, 'error');
  }
}

function renderStats() {
  elements.statsClients.textContent = state.summary?.totals.clients ?? '0';
  elements.statsLeads.textContent = state.summary?.totals.leads ?? '0';
  elements.statsToday.textContent = state.summary?.totals.todayAppointments ?? '0';
  elements.statsCompleted.textContent = state.summary?.totals.completedThisMonth ?? '0';
  elements.statsLoyalty.textContent = state.summary?.totals.activeLoyaltyMembers ?? '0';
}

function renderNextAppointments() {
  const nextAppointments = state.summary?.nextAppointments ?? [];
  if (!nextAppointments.length) {
    elements.nextAppointments.innerHTML = '<p class="empty-state">Nenhum agendamento futuro no momento.</p>';
    return;
  }

  elements.nextAppointments.innerHTML = nextAppointments
    .map(
      (appointment) => `
        <article class="mini-card">
          <div>
            <strong>${escapeHtml(appointment.client_name)}</strong>
            <p>${escapeHtml(appointment.service_name)}</p>
          </div>
          <span>${escapeHtml(formatDateTime(appointment.appointment_date, appointment.appointment_time))}</span>
        </article>
      `
    )
    .join('');
}

function renderClients() {
  const query = elements.clientSearch.value.trim().toLowerCase();
  const filteredClients = state.clients.filter((client) => {
    const content = [
      client.name,
      client.profile,
      client.phone,
      client.preferred_color,
      client.preferred_cut,
      client.hair_type,
    ]
      .join(' ')
      .toLowerCase();
    return content.includes(query);
  });

  if (!filteredClients.length) {
    elements.clientList.innerHTML = '<p class="empty-state">Nenhum cliente encontrado com esse filtro.</p>';
    return;
  }

  elements.clientList.innerHTML = filteredClients
    .map(
      (client) => `
        <article class="entity-card">
          <div class="entity-card__header">
            <div>
              <h3>${escapeHtml(client.name)}</h3>
              <p>${escapeHtml(client.profile || 'Atendimento personalizado')}</p>
            </div>
            <span class="pill pill--soft">${escapeHtml(client.client_status)}</span>
          </div>
          <div class="entity-card__meta">
            <span>${escapeHtml(formatPhone(client.phone))}</span>
            <span>${escapeHtml(client.email || 'Sem e-mail cadastrado')}</span>
          </div>
          <p class="entity-card__note">
            ${escapeHtml(
              client.preferences ||
                [client.hair_type, client.preferred_cut, client.preferred_color].filter(Boolean).join(' • ') ||
                'Sem preferencias registradas.'
            )}
          </p>
          <div class="loyalty-block">
            <div class="loyalty-copy">
              <span>Fidelidade</span>
              <strong>${client.loyalty.completedVisits}/${client.loyalty.goal}</strong>
            </div>
            <div class="loyalty-progress"><b style="width: ${client.loyalty.progressPercent}%"></b></div>
            <div class="loyalty-copy">
              <span>${client.loyalty.unlocked ? 'Beneficio liberado' : 'Faltam atendimentos para o beneficio'}</span>
              <strong>${client.loyalty.unlocked ? 'Pronto' : client.loyalty.remaining}</strong>
            </div>
          </div>
          <div class="entity-card__actions">
            <button class="button button--ghost" type="button" data-history-id="${client.id}">Ver historico</button>
            <a class="button button--text" href="${whatsappLinkForPhone(client.phone)}" target="_blank" rel="noreferrer">WhatsApp</a>
          </div>
        </article>
      `
    )
    .join('');
}

function renderAppointments() {
  const filter = elements.appointmentFilter.value;
  const appointments = state.appointments.filter((appointment) => {
    if (filter === 'todos') {
      return true;
    }
    return appointment.status === filter;
  });

  if (!appointments.length) {
    elements.appointmentList.innerHTML = '<p class="empty-state">Nenhum agendamento com esse status.</p>';
    return;
  }

  elements.appointmentList.innerHTML = appointments
    .map(
      (appointment) => `
        <article class="timeline-card timeline-card--${escapeHtml(appointment.status)}">
          <div class="timeline-card__header">
            <div>
              <h3>${escapeHtml(appointment.client_name)}</h3>
              <p>${escapeHtml(appointment.service_name)}</p>
            </div>
            <span class="pill">${escapeHtml(appointment.status)}</span>
          </div>
          <div class="timeline-card__meta">
            <span>${escapeHtml(formatDateTime(appointment.appointment_date, appointment.appointment_time))}</span>
            <span>${escapeHtml(formatCurrency(appointment.price))}</span>
            <span>${escapeHtml(`${appointment.duration_minutes} min`)}</span>
            <span>${escapeHtml(`Lembrete: ${appointment.reminder_status}`)}</span>
          </div>
          <p class="timeline-card__note">${escapeHtml(appointment.notes || 'Sem observacoes.')}</p>
          <div class="timeline-card__actions">
            <button class="button button--ghost" type="button" data-status-update="concluido" data-appointment-id="${appointment.id}">Concluir</button>
            <button class="button button--ghost" type="button" data-status-update="cancelado" data-appointment-id="${appointment.id}">Cancelar</button>
          </div>
        </article>
      `
    )
    .join('');
}

function renderLeads() {
  const leads = state.summary?.recentLeads ?? [];
  if (!leads.length) {
    elements.leadsList.innerHTML = '<p class="empty-state">Nenhum lead novo vindo da landing page.</p>';
    return;
  }

  elements.leadsList.innerHTML = leads
    .map(
      (lead) => `
        <article class="lead-card">
          <div>
            <strong>${escapeHtml(lead.name)}</strong>
            <p>${escapeHtml(lead.service_interest)}</p>
          </div>
          <p>${escapeHtml(lead.message || 'Sem mensagem adicional.')}</p>
          <div class="entity-card__meta">
            <span>${escapeHtml(lead.requested_date ? formatDateTime(lead.requested_date, lead.requested_time || '--:--') : 'Sem horario sugerido')}</span>
          </div>
          <div class="lead-card__footer">
            <span>${escapeHtml(formatPhone(lead.phone))}</span>
            <a href="${whatsappLinkForPhone(lead.phone)}" target="_blank" rel="noreferrer">Chamar</a>
          </div>
        </article>
      `
    )
    .join('');
}

function renderLoyaltyHighlights() {
  const clients = state.summary?.loyaltyHighlights ?? [];
  if (!clients.length) {
    elements.loyaltyHighlights.innerHTML = '<p class="empty-state">Nenhuma cliente em ciclo ativo de fidelidade ainda.</p>';
    return;
  }

  elements.loyaltyHighlights.innerHTML = clients
    .map(
      (client) => `
        <article class="lead-card">
          <div>
            <strong>${escapeHtml(client.name)}</strong>
            <p>${escapeHtml(client.profile || 'Cliente fidelidade')}</p>
          </div>
          <div class="loyalty-block">
            <div class="loyalty-copy">
              <span>Ciclo atual</span>
              <strong>${client.loyalty.completedVisits}/${client.loyalty.goal}</strong>
            </div>
            <div class="loyalty-progress"><b style="width: ${client.loyalty.progressPercent}%"></b></div>
            <div class="loyalty-copy">
              <span>${client.loyalty.unlocked ? 'Beneficio liberado' : 'Faltam atendimentos'}</span>
              <strong>${client.loyalty.unlocked ? 'Pronto' : client.loyalty.remaining}</strong>
            </div>
          </div>
        </article>
      `
    )
    .join('');
}

async function loadHistory(clientId) {
  if (!clientId) {
    return;
  }

  const response = await api(`/api/clients/${clientId}/history`);
  state.history = response.history;
  renderHistory();
}

function renderHistory() {
  if (!state.history) {
    return;
  }

  const client = state.history.client;
  elements.historyClientCard.innerHTML = `
    <div class="history-client-card__top">
      <div>
        <h4>${escapeHtml(client.name)}</h4>
        <p>${escapeHtml(client.profile || 'Cliente Studio Lima Hair')}</p>
      </div>
      <span class="pill">${escapeHtml(client.client_status)}</span>
    </div>
    <div class="history-client-card__meta">
      <span>${escapeHtml(formatPhone(client.phone))}</span>
      <span>${escapeHtml(client.hair_type || 'Tipo nao informado')}</span>
      <span>${escapeHtml(client.preferred_cut || 'Corte livre')}</span>
      <span>${escapeHtml(client.preferred_color || 'Cor livre')}</span>
    </div>
    <div class="loyalty-block">
      <div class="loyalty-copy">
        <span>Fidelidade</span>
        <strong>${client.loyalty.completedVisits}/${client.loyalty.goal}</strong>
      </div>
      <div class="loyalty-progress"><b style="width: ${client.loyalty.progressPercent}%"></b></div>
      <div class="loyalty-copy">
        <span>${client.loyalty.unlocked ? 'Beneficio liberado' : 'Faltam atendimentos para o premio'}</span>
        <strong>${client.loyalty.unlocked ? 'Pronto' : client.loyalty.remaining}</strong>
      </div>
    </div>
  `;

  const appointments = state.history.appointments
    .map(
      (appointment) => `
        <article class="history-card">
          <div class="history-card__header">
            <strong>${escapeHtml(appointment.service_name)}</strong>
            <span>${escapeHtml(appointment.status)}</span>
          </div>
          <p>${escapeHtml(formatDateTime(appointment.appointment_date, appointment.appointment_time))}</p>
          <p>${escapeHtml(appointment.notes || 'Sem observacoes nesse atendimento.')}</p>
        </article>
      `
    )
    .join('');

  const notes = state.history.notes
    .map(
      (note) => `
        <article class="history-card history-card--note">
          <div class="history-card__header">
            <strong>Observacao interna</strong>
            <span>${escapeHtml(formatDate(note.created_at.slice(0, 10)))}</span>
          </div>
          <p>${escapeHtml(note.content)}</p>
        </article>
      `
    )
    .join('');

  elements.historyList.innerHTML = `
    <div class="history-stack">
      ${appointments || '<p class="empty-state">Nenhum atendimento registrado ainda.</p>'}
    </div>
    <div class="history-stack">
      ${notes || '<p class="empty-state">Nenhuma observacao interna ainda.</p>'}
    </div>
  `;
}

async function handleLogin(event) {
  event.preventDefault();

  const formData = new FormData(elements.loginForm);
  const payload = {
    username: formData.get('username'),
    password: formData.get('password'),
  };

  const submitButton = elements.loginForm.querySelector('button[type="submit"]');
  const originalLabel = submitButton.textContent;
  submitButton.disabled = true;
  submitButton.textContent = 'Entrando...';

  try {
    const response = await api('/api/auth/login', {
      method: 'POST',
      body: payload,
    });

    state.user = response.user;
    showDashboard(response.business);
    normalizeCrmCopy(response.business);
    await refreshDashboard();
    showToast('CRM liberado com sucesso.', 'success');
    elements.loginForm.reset();
  } catch (error) {
    showToast(error.message, 'error');
    showAuth();
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = originalLabel;
  }
}

async function handleLogout() {
  try {
    await api('/api/auth/logout', {
      method: 'POST',
      body: {},
    });
    state.user = null;
    showAuth();
    showToast('Sessao encerrada com seguranca.', 'success');
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function handleCreateClient(event) {
  event.preventDefault();
  const formData = new FormData(elements.clientForm);

  try {
    await api('/api/clients', {
      method: 'POST',
      body: {
        name: formData.get('name'),
        phone: formData.get('phone'),
        email: formData.get('email'),
        profile: formData.get('profile'),
        hairType: formData.get('hairType'),
        preferredCut: formData.get('preferredCut'),
        preferredColor: formData.get('preferredColor'),
        preferences: formData.get('preferences'),
        notes: formData.get('notes'),
        clientStatus: formData.get('clientStatus'),
        loyaltyGoal: formData.get('loyaltyGoal'),
      },
    });
    elements.clientForm.reset();
    await refreshDashboard();
    showToast('Cliente cadastrada no CRM.', 'success');
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function handleCreateAppointment(event) {
  event.preventDefault();
  const formData = new FormData(elements.appointmentForm);

  try {
    await api('/api/appointments', {
      method: 'POST',
      body: {
        clientId: formData.get('clientId'),
        serviceName: formData.get('serviceName'),
        appointmentDate: formData.get('appointmentDate'),
        appointmentTime: formData.get('appointmentTime'),
        durationMinutes: formData.get('durationMinutes'),
        price: formData.get('price'),
        status: formData.get('status'),
        notes: formData.get('notes'),
        source: 'crm',
      },
    });
    elements.appointmentForm.reset();
    elements.availabilitySlots.innerHTML = '';
    elements.availabilityStatus.textContent = 'Escolha servico e data para consultar a agenda.';
    await refreshDashboard();
    showToast('Horario reservado com sucesso.', 'success');
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function updateAppointmentStatus(appointmentId, status) {
  try {
    await api(`/api/appointments/${appointmentId}`, {
      method: 'PATCH',
      body: {
        status,
        notes: status === 'concluido' ? 'Atendimento finalizado no CRM.' : 'Horario atualizado pelo painel.',
      },
    });
    await refreshDashboard();
    showToast('Status do atendimento atualizado.', 'success');
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function handleCreateNote(event) {
  event.preventDefault();

  const clientId = Number(elements.historyClientSelect.value);
  const formData = new FormData(elements.noteForm);

  try {
    await api(`/api/clients/${clientId}/notes`, {
      method: 'POST',
      body: {
        content: formData.get('content'),
      },
    });
    elements.noteForm.reset();
    await loadHistory(clientId);
    showToast('Observacao salva com sucesso.', 'success');
  } catch (error) {
    showToast(error.message, 'error');
  }
}
