import {
  api,
  buildWhatsappBookingUrl,
  ensureCsrfToken,
  escapeHtml,
  formatCurrency,
  formatLongDate,
  getTodayIsoDate,
  normalizePhoneInput,
  setCurrentYear,
  showToast,
} from './shared.js';

const state = {
  services: [],
  business: null,
  selectedService: null,
  selectedDate: '',
  selectedTime: '',
};

let revealObserver;

const elements = {
  dynamicWhatsappLinks: document.querySelectorAll('[data-whatsapp-dynamic]'),
  navToggle: document.querySelector('#nav-toggle'),
  siteNav: document.querySelector('#site-nav'),
  heroTitle: document.querySelector('.hero h1'),
  contactMeta: document.querySelector('.cta-panel p'),
  footerCopy: document.querySelector('.site-footer__copy'),
  reviewStars: document.querySelectorAll('.stars, .review-card__head div span'),
  serviceShowcase: document.querySelector('#service-showcase'),
  leadService: document.querySelector('#lead-service'),
  leadForm: document.querySelector('#lead-form'),
  leadSuccess: document.querySelector('#lead-success'),
  assistantServices: document.querySelector('#assistant-services'),
  assistantDate: document.querySelector('#assistant-date'),
  assistantSlots: document.querySelector('#assistant-slots'),
  assistantStatus: document.querySelector('#assistant-status'),
  assistantWhatsapp: document.querySelector('#assistant-whatsapp'),
  assistantSummaryService: document.querySelector('#assistant-summary-service'),
  assistantSummaryDate: document.querySelector('#assistant-summary-date'),
  assistantSummaryTime: document.querySelector('#assistant-summary-time'),
  assistantSummaryDuration: document.querySelector('#assistant-summary-duration'),
  galleryFilterButtons: document.querySelectorAll('[data-gallery-filter]'),
  compareRanges: document.querySelectorAll('[data-compare-range]'),
  promoDays: document.querySelector('#promo-days'),
  promoHours: document.querySelector('#promo-hours'),
  promoMinutes: document.querySelector('#promo-minutes'),
  promoDynamic: document.querySelector('#promo-dynamic'),
  simulatorHairType: document.querySelector('#simulator-hair-type'),
  simulatorGoal: document.querySelector('#simulator-goal'),
  simulatorImage: document.querySelector('#simulator-image'),
  simulatorKicker: document.querySelector('#simulator-kicker'),
  simulatorTitle: document.querySelector('#simulator-title'),
  simulatorDescription: document.querySelector('#simulator-description'),
};

const simulatorMap = {
  loiro: {
    image: '/assets/images/gallery-color.svg',
    kicker: 'Loiro premium',
    title: 'Iluminacao elegante com brilho de alto impacto',
    description:
      'Ideal para quem busca presenca visual, sofisticacao e um resultado luminoso que conversa com a rotina.',
  },
  morena: {
    image: '/assets/images/gallery-brush.svg',
    kicker: 'Morena iluminada',
    title: 'Profundidade, contraste e acabamento de luxo',
    description:
      'Direcao de visual para valorizar brilho, movimento e uma leitura mais refinada da cor.',
  },
  corte: {
    image: '/assets/images/gallery-cut.svg',
    kicker: 'Corte elegante',
    title: 'Caimento mais leve com desenho contemporaneo',
    description:
      'Excelente para atualizar a silhueta do cabelo e destacar textura, forma e naturalidade.',
  },
  tratamento: {
    image: '/assets/images/gallery-treatment.svg',
    kicker: 'Tratamento glow',
    title: 'Recuperacao com aparencia de brilho imediato',
    description:
      'Pensado para cabelos fragilizados ou opacos que precisam recuperar toque, nutricao e aparencia premium.',
  },
};

setCurrentYear();
initializeExperience();
void bootstrap();

async function bootstrap() {
  try {
    const [context, servicesResponse] = await Promise.all([ensureCsrfToken(), api('/api/services')]);
    state.services = servicesResponse.services ?? [];
    state.business = servicesResponse.business;

    applyDynamicWhatsappLinks(context.whatsappUrl);
    renderServiceShowcase();
    renderLeadServiceOptions();
    renderAssistantServices();
    prepareAssistantDate();
    updateAssistantSummary();
    syncSimulator();
  } catch (error) {
    console.error(error);
    showToast('Nao foi possivel carregar os recursos do site.', 'error');
  }
}

function initializeExperience() {
  normalizeStaticCopy();
  initializeNavigation();
  initializeReveal();
  initializeParallax();
  initializePhoneMasks();
  initializeLeadForm();
  initializeCompareSliders();
  initializeGalleryFilters();
  initializePromoCountdown();
  initializeSimulator();
  initializeMagneticCards();
  initializeAssistant();
}

function normalizeStaticCopy() {
  const stars = String.fromCharCode(9733).repeat(5);

  if (elements.heroTitle) {
    elements.heroTitle.textContent = 'Seu novo visual comeca com uma experiencia premium e sem atrito.';
  }

  if (elements.contactMeta) {
    elements.contactMeta.textContent = 'Studio Lima Hair | Girlene | Narandiba - SP | (18) 99672-2448';
  }

  if (elements.footerCopy) {
    elements.footerCopy.innerHTML = `&copy; ${new Date().getFullYear()} Studio Lima Hair. Todos os direitos reservados.`;
  }

  elements.reviewStars.forEach((element) => {
    element.textContent = stars;
  });
}

function normalizeDynamicSeparators(root) {
  if (!root) {
    return;
  }

  const bullet = String.fromCharCode(8226);
  const brokenBullet = String.fromCharCode(226) + String.fromCharCode(8364) + String.fromCharCode(162);

  root.querySelectorAll?.('*').forEach((node) => {
    if (node.children.length) {
      return;
    }

    if (node.textContent) {
      node.textContent = node.textContent.replaceAll(brokenBullet, '|').replaceAll(bullet, '|');
    }
  });

  if (root.textContent && !root.children?.length) {
    root.textContent = root.textContent.replaceAll(brokenBullet, '|').replaceAll(bullet, '|');
  }
}

function initializeNavigation() {
  if (!elements.navToggle || !elements.siteNav) {
    return;
  }

  const closeNavigation = () => {
    elements.siteNav.classList.remove('is-open');
    elements.navToggle.classList.remove('is-active');
    elements.navToggle.setAttribute('aria-expanded', 'false');
    elements.navToggle.setAttribute('aria-label', 'Abrir menu de navegacao');
    document.body.classList.remove('nav-open');
  };

  elements.navToggle.addEventListener('click', () => {
    const isOpen = elements.siteNav.classList.toggle('is-open');
    elements.navToggle.classList.toggle('is-active', isOpen);
    elements.navToggle.setAttribute('aria-expanded', String(isOpen));
    elements.navToggle.setAttribute('aria-label', isOpen ? 'Fechar menu de navegacao' : 'Abrir menu de navegacao');
    document.body.classList.toggle('nav-open', isOpen);
  });

  elements.siteNav.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', closeNavigation);
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth >= 769) {
      closeNavigation();
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeNavigation();
    }
  });
}

function initializeReveal() {
  const mobileReveal = window.matchMedia('(max-width: 768px)').matches;

  if (!revealObserver) {
    revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            revealObserver.unobserve(entry.target);
          }
        });
      },
      {
        threshold: mobileReveal ? 0.06 : 0.18,
        rootMargin: mobileReveal ? '0px 0px -8% 0px' : '0px 0px -40px 0px',
      }
    );
  }

  registerRevealTargets();
  scheduleRevealFallback();
}

function registerRevealTargets(root = document) {
  root.querySelectorAll('[data-reveal]').forEach((element, index) => {
    if (element.dataset.revealBound === 'true') {
      return;
    }

    element.dataset.revealBound = 'true';
    element.style.setProperty('--reveal-delay', `${index * 60}ms`);
    revealObserver.observe(element);
  });
}

function scheduleRevealFallback() {
  if (!window.matchMedia('(max-width: 768px)').matches) {
    return;
  }

  window.setTimeout(forceRevealVisible, 1200);
}

function forceRevealVisible() {
  document.querySelectorAll('[data-reveal]:not(.is-visible)').forEach((element) => {
    element.classList.add('is-visible');
  });
}

function initializeParallax() {
  const layers = document.querySelectorAll('[data-parallax]');
  if (!layers.length) {
    return;
  }

  const update = () => {
    const offset = window.scrollY;
    layers.forEach((layer) => {
      const speed = Number(layer.getAttribute('data-parallax')) || 0.08;
      layer.style.transform = `translate3d(0, ${offset * speed}px, 0)`;
    });
  };

  update();
  window.addEventListener('scroll', () => {
    window.requestAnimationFrame(update);
  });
}

function initializePhoneMasks() {
  document.querySelectorAll('input[type="tel"]').forEach((input) => {
    input.addEventListener('input', () => {
      input.value = normalizePhoneInput(input.value);
    });
  });
}

function initializeLeadForm() {
  if (!elements.leadForm) {
    return;
  }

  elements.leadForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const formData = new FormData(elements.leadForm);
    const payload = {
      name: formData.get('name'),
      phone: formData.get('phone'),
      serviceInterest: formData.get('serviceInterest'),
      message: formData.get('message'),
      website: formData.get('website'),
      source: 'landing-page',
    };

    const submitButton = elements.leadForm.querySelector('button[type="submit"]');
    const originalLabel = submitButton.textContent;
    submitButton.disabled = true;
    submitButton.textContent = 'Enviando...';

    try {
      const response = await api('/api/leads', {
        method: 'POST',
        body: payload,
      });

      elements.leadForm.reset();
      elements.leadSuccess.hidden = false;
      const link = elements.leadSuccess.querySelector('a');
      if (link && response.whatsappUrl) {
        link.href = response.whatsappUrl;
      }
      showToast(response.message, 'success');
    } catch (error) {
      showToast(error.message, 'error');
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = originalLabel;
    }
  });
}

function initializeAssistant() {
  elements.assistantDate?.addEventListener('change', async () => {
    state.selectedDate = elements.assistantDate.value;
    state.selectedTime = '';
    updateAssistantSummary();
    await loadAvailability();
  });

  elements.assistantServices?.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-service-slug]');
    if (!button) {
      return;
    }

    const service = state.services.find((item) => item.slug === button.dataset.serviceSlug);
    if (!service) {
      return;
    }

    state.selectedService = service;
    state.selectedTime = '';
    elements.assistantServices.querySelectorAll('.choice-card').forEach((item) => {
      item.classList.toggle('is-active', item.dataset.serviceSlug === service.slug);
    });
    updateAssistantSummary();

    if (state.selectedDate) {
      await loadAvailability();
    } else {
      elements.assistantStatus.textContent = 'Agora escolha a data para liberar os horarios disponiveis.';
    }
  });

  elements.assistantSlots?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-slot-time]');
    if (!button) {
      return;
    }

    state.selectedTime = button.dataset.slotTime;
    elements.assistantSlots.querySelectorAll('.slot-button').forEach((item) => {
      item.classList.toggle('is-active', item.dataset.slotTime === state.selectedTime);
    });
    updateAssistantSummary();
  });
}

async function loadAvailability() {
  if (!state.selectedService || !state.selectedDate) {
    return;
  }

  elements.assistantStatus.textContent = 'Consultando horarios livres em tempo real...';
  elements.assistantSlots.innerHTML = '';

  try {
    const response = await api(
      `/api/availability?date=${encodeURIComponent(state.selectedDate)}&service=${encodeURIComponent(state.selectedService.name)}`
    );
    const availability = response.availability;

    if (!availability.slots.length) {
      elements.assistantStatus.textContent = availability.reason || 'Nao ha horarios livres nessa data.';
      elements.assistantSlots.innerHTML =
        '<p class="slot-empty">Escolha outro dia ou mude o servico para encontrar uma janela livre.</p>';
      return;
    }

    elements.assistantStatus.textContent = `Horarios disponiveis para ${availability.service.name} em ${formatLongDate(
      availability.date
    )}.`;
    elements.assistantSlots.innerHTML = availability.slots
      .map(
        (slot) => `
          <button class="slot-button" type="button" data-slot-time="${slot}">
            ${slot}
          </button>
        `
      )
      .join('');
  } catch (error) {
    elements.assistantStatus.textContent = 'Nao foi possivel consultar a agenda agora.';
    showToast(error.message, 'error');
  }
}

function prepareAssistantDate() {
  if (!elements.assistantDate) {
    return;
  }

  elements.assistantDate.min = getTodayIsoDate();
}

function renderServiceShowcase() {
  if (!elements.serviceShowcase) {
    return;
  }

  elements.serviceShowcase.innerHTML = state.services
    .map(
      (service) => `
        <article class="service-card" data-reveal>
          <span class="service-card__tag">${escapeHtml(service.shortLabel)}</span>
          <h3>${escapeHtml(service.name)}</h3>
          <p>${escapeHtml(service.description)}</p>
          <div class="service-meta">
            <span>${service.durationMinutes} min</span>
            <strong>${formatCurrency(service.priceFrom)}</strong>
          </div>
        </article>
      `
    )
    .join('');

  registerRevealTargets(elements.serviceShowcase);
  initializeMagneticCards();
}

function renderLeadServiceOptions() {
  if (!elements.leadService) {
    return;
  }

  const options = state.services
    .map((service) => `<option value="${escapeHtml(service.name)}">${escapeHtml(service.name)}</option>`)
    .join('');
  elements.leadService.innerHTML = '<option value="">Selecione</option>' + options;
}

function renderAssistantServices() {
  if (!elements.assistantServices) {
    return;
  }

  elements.assistantServices.innerHTML = state.services
    .map(
      (service) => `
        <button class="choice-card" type="button" data-service-slug="${service.slug}">
          <strong>${escapeHtml(service.name)}</strong>
          <span>${service.durationMinutes} min • ${formatCurrency(service.priceFrom)}</span>
        </button>
      `
    )
    .join('');

  normalizeDynamicSeparators(elements.assistantServices);
}

function updateAssistantSummary() {
  const hasFullSelection = Boolean(state.selectedService && state.selectedDate && state.selectedTime);

  elements.assistantSummaryService.textContent = state.selectedService?.name ?? 'Nao selecionado';
  elements.assistantSummaryDate.textContent = state.selectedDate ? formatLongDate(state.selectedDate) : 'Nao selecionado';
  elements.assistantSummaryTime.textContent = state.selectedTime || 'Nao selecionado';
  elements.assistantSummaryDuration.textContent = state.selectedService
    ? `${state.selectedService.durationMinutes} min`
    : '--';

  if (!hasFullSelection) {
    elements.assistantWhatsapp.href = '#';
    elements.assistantWhatsapp.classList.add('is-disabled');
    return;
  }

  elements.assistantWhatsapp.href = buildWhatsappBookingUrl({
    serviceName: state.selectedService.name,
    requestedDate: state.selectedDate,
    requestedTime: state.selectedTime,
  });
  elements.assistantWhatsapp.classList.remove('is-disabled');
}

function initializeCompareSliders() {
  elements.compareRanges.forEach((input) => {
    const wrapper = input.closest('[data-compare-wrapper]');
    const overlay = wrapper?.querySelector('[data-compare-after]');
    const divider = wrapper?.querySelector('[data-compare-divider]');

    const update = () => {
      const value = Number(input.value);
      if (overlay) {
        overlay.style.width = `${value}%`;
      }
      if (divider) {
        divider.style.left = `${value}%`;
      }
    };

    update();
    input.addEventListener('input', update);
  });
}

function initializeGalleryFilters() {
  elements.galleryFilterButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const selectedFilter = button.dataset.galleryFilter;
      elements.galleryFilterButtons.forEach((item) => item.classList.toggle('is-active', item === button));

      document.querySelectorAll('[data-gallery-category]').forEach((card) => {
        const match = selectedFilter === 'all' || card.dataset.galleryCategory === selectedFilter;
        card.classList.toggle('is-hidden', !match);
      });
    });
  });
}

function initializePromoCountdown() {
  const updateCountdown = () => {
    const now = new Date();
    const target = new Date(now);
    const weekday = target.getDay();
    const daysUntilSaturday = weekday <= 6 ? (6 - weekday + 7) % 7 : 0;
    target.setDate(target.getDate() + daysUntilSaturday);
    target.setHours(18, 0, 0, 0);

    if (target <= now) {
      target.setDate(target.getDate() + 7);
    }

    const difference = target.getTime() - now.getTime();
    const totalMinutes = Math.max(Math.floor(difference / 60000), 0);
    const days = Math.floor(totalMinutes / (60 * 24));
    const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
    const minutes = totalMinutes % 60;

    elements.promoDays.textContent = String(days).padStart(2, '0');
    elements.promoHours.textContent = String(hours).padStart(2, '0');
    elements.promoMinutes.textContent = String(minutes).padStart(2, '0');
    elements.promoDynamic.textContent =
      'Promocao da semana: consultoria premium + 10% OFF na primeira visita ativa ate sabado, as 18h.';
  };

  updateCountdown();
  window.setInterval(updateCountdown, 60 * 1000);
}

function initializeSimulator() {
  elements.simulatorHairType?.addEventListener('change', syncSimulator);
  elements.simulatorGoal?.addEventListener('change', syncSimulator);
}

function syncSimulator() {
  const selectedGoal = elements.simulatorGoal?.value ?? 'loiro';
  const selectedHairType = elements.simulatorHairType?.value ?? 'liso';
  const preset = simulatorMap[selectedGoal];

  if (!preset) {
    return;
  }

  elements.simulatorImage.src = preset.image;
  elements.simulatorKicker.textContent = `${preset.kicker} • ${selectedHairType}`;
  elements.simulatorTitle.textContent = preset.title;
  elements.simulatorDescription.textContent = `${preset.description} Tipo de cabelo simulado: ${selectedHairType}.`;
  normalizeDynamicSeparators(elements.simulatorKicker);
}

function initializeMagneticCards() {
  const cards = document.querySelectorAll(
    '.service-card, .compare-card, .review-card, .video-card, .panel-card, .metric-card, .promo-banner'
  );

  cards.forEach((card) => {
    if (card.dataset.magneticBound === 'true') {
      return;
    }

    card.dataset.magneticBound = 'true';
    card.addEventListener('pointermove', (event) => {
      const bounds = card.getBoundingClientRect();
      const x = event.clientX - bounds.left;
      const y = event.clientY - bounds.top;
      const rotateX = ((y / bounds.height) - 0.5) * -4;
      const rotateY = ((x / bounds.width) - 0.5) * 4;
      card.style.transform = `perspective(1200px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-4px)`;
    });

    card.addEventListener('pointerleave', () => {
      card.style.transform = '';
    });
  });
}

function applyDynamicWhatsappLinks(whatsappUrl) {
  elements.dynamicWhatsappLinks.forEach((link) => {
    link.href = whatsappUrl;
  });
}
