const path = require('node:path');

const rootDir = process.env.STUDIO_RUNTIME_ROOT || path.resolve(__dirname, '..');
const sourceRoot = process.env.STUDIO_SOURCE_ROOT || rootDir;
const publicDir = path.join(rootDir, 'public');
const dataDir = process.env.STUDIO_DATA_DIR || path.join(sourceRoot, 'data');

const defaultPassword = 'TroqueEssaSenhaAgora_2026!';
const nodeEnv = process.env.NODE_ENV ?? 'development';
const isProduction = nodeEnv === 'production';

const serviceCatalog = [
  {
    slug: 'corte-premium',
    name: 'Corte premium',
    durationMinutes: 60,
    priceFrom: 80,
    category: 'corte',
    shortLabel: 'Corte',
    description: 'Modelagem com caimento elegante e leitura do estilo da cliente.',
  },
  {
    slug: 'escova-premium',
    name: 'Escova premium',
    durationMinutes: 60,
    priceFrom: 90,
    category: 'finalizacao',
    shortLabel: 'Escova',
    description: 'Finalizacao com brilho, alinhamento e movimento sofisticado.',
  },
  {
    slug: 'coloracao-luminosa',
    name: 'Coloracao luminosa',
    durationMinutes: 150,
    priceFrom: 290,
    category: 'loiro',
    shortLabel: 'Loiro',
    description: 'Tons iluminados, profundidade e acabamento de alto impacto visual.',
  },
  {
    slug: 'morena-iluminada',
    name: 'Morena iluminada',
    durationMinutes: 150,
    priceFrom: 320,
    category: 'morena',
    shortLabel: 'Morena',
    description: 'Nuances sofisticadas para realcar brilho, contraste e presenca.',
  },
  {
    slug: 'tratamento-luxo',
    name: 'Tratamento capilar luxo',
    durationMinutes: 90,
    priceFrom: 170,
    category: 'tratamento',
    shortLabel: 'Tratamento',
    description: 'Protocolos para nutricao, reparacao e toque sedoso.',
  },
  {
    slug: 'consultoria-visual',
    name: 'Consultoria de visual',
    durationMinutes: 45,
    priceFrom: 70,
    category: 'consultoria',
    shortLabel: 'Consultoria',
    description: 'Definicao estrategica entre corte, cor e rotina de manutencao.',
  },
];

const bookingSchedule = {
  0: [],
  1: [],
  2: [{ start: '09:00', end: '18:00' }],
  3: [{ start: '09:00', end: '18:00' }],
  4: [{ start: '09:00', end: '18:00' }],
  5: [{ start: '09:00', end: '18:00' }],
  6: [{ start: '08:30', end: '15:30' }],
};

const config = {
  appName: 'Studio Lima Hair',
  ownerName: 'Girlene',
  city: 'Narandiba - SP',
  phoneDisplay: '(18) 99672-2448',
  phoneDigits: '5518996722448',
  whatsappMessage: 'Ol\u00e1! Gostaria de agendar um hor\u00e1rio no Studio Lima Hair',
  facebookUrl: 'https://www.facebook.com/share/1DXGZEPC4B/?mibextid=wwXIfr',
  mapQueryUrl: 'https://www.google.com/maps/search/?api=1&query=Studio+Lima+Hair+Narandiba+SP',
  mapEmbedUrl: 'https://www.google.com/maps?q=Narandiba%20SP&output=embed',
  port: Number(process.env.PORT ?? 3000),
  nodeEnv,
  isProduction,
  rootDir,
  publicDir,
  dataDir,
  dbPath: path.join(dataDir, 'studio-lima-hair.db'),
  adminUsername: process.env.ADMIN_USERNAME ?? 'girlene',
  adminPassword: process.env.ADMIN_PASSWORD ?? defaultPassword,
  sessionTtlHours: Number(process.env.SESSION_TTL_HOURS ?? 12),
  baseUrl: process.env.BASE_URL ?? '',
  serviceCatalog,
  bookingSchedule,
  slotIntervalMinutes: 30,
  loyaltyGoalDefault: 5,
  reminderLeadTimeHours: 24,
  timeZone: 'America/Sao_Paulo',
};

function warnIfUsingDefaultPassword() {
  if (!config.isProduction && config.adminPassword === defaultPassword) {
    console.warn(
      '[security] ADMIN_PASSWORD esta usando o valor padrao de desenvolvimento. Troque antes de publicar.'
    );
  }
}

function getServiceByName(serviceName) {
  if (!serviceName) {
    return null;
  }

  const normalizedInput = String(serviceName).trim().toLowerCase();
  return (
    serviceCatalog.find((service) => service.name.toLowerCase() === normalizedInput) ||
    serviceCatalog.find((service) => service.slug.toLowerCase() === normalizedInput) ||
    null
  );
}

module.exports = {
  bookingSchedule,
  config,
  getServiceByName,
  serviceCatalog,
  warnIfUsingDefaultPassword,
};
