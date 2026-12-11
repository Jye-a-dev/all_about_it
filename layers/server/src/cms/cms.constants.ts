export const GOOGLE_READONLY_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets.readonly',
  'https://www.googleapis.com/auth/drive.readonly',
] as const;

export const TECH_STACK_TABS = [
  'Client',
  'Server',
  'CLI',
  'Extension',
  'AI',
  'Desktop',
  'Mobile',
  'Blockchain',
  'Game',
  'IoT',
  'DevOps',
] as const;

export const COMBINATION_TAB = 'Combination';
export const NOTE_TAB = 'Note';
export const TUTORIAL_TAB = 'Tutorial';
export const CALCULATOR_TAB = 'Calculator';

export const LAYER_DEFAULT_PORTS: Readonly<Record<string, number | null>> = {
  client: 5000,
  server: 3000,
  ai: 3100,
  desktop: 7000,
  mobile: 8000,
  blockchain: 9000,
  cli: null,
  extension: null,
  game: null,
  iot: null,
  devops: null,
};

export const VALID_LAYER_PORTS = new Set<number>([5000, 3000, 3100, 7000, 8000, 9000]);
export const RESERVED_PORTS = new Set<number>([7000, 8000, 9000]);
export const CORE_WEB_API_LAYERS = new Set<string>(['client', 'server', 'ai']);

export const DRIVE_PILLARS = ['Knowledge', 'Programming_Language'] as const;

export const PROGRAMMING_LANGUAGE_LEVELS = [
  'Starter',
  'Better',
  'Intermediate',
  'Welldone',
  'Master',
] as const;

export const PROGRAMMING_LANGUAGE_SKIP_TABS = new Set<string>(['introduction', 'path']);
