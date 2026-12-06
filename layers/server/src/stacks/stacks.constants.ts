import { LAYER_DEFAULT_PORTS } from '../cms/cms.constants.js';

export const VALID_STACK_LAYERS = [
  'client',
  'server',
  'ai',
  'mobile',
  'desktop',
  'blockchain',
  'game',
  'cli',
  'extension',
  'iot',
  'devops',
] as const;

export type StackLayer = (typeof VALID_STACK_LAYERS)[number];

export const FORBIDDEN_STACK_PORTS = new Set<number>([5432, 6379]);

export const GITHUB_REPO_URL_REGEX =
  /^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)(?:\.git)?\/?$/;

export const STACK_LAYER_PORTS: Readonly<Record<StackLayer, number | null>> = {
  client: LAYER_DEFAULT_PORTS.client ?? 5000,
  server: LAYER_DEFAULT_PORTS.server ?? 3000,
  ai: LAYER_DEFAULT_PORTS.ai ?? 3100,
  desktop: LAYER_DEFAULT_PORTS.desktop ?? 7000,
  mobile: LAYER_DEFAULT_PORTS.mobile ?? 8000,
  blockchain: LAYER_DEFAULT_PORTS.blockchain ?? 9000,
  game: null,
  cli: null,
  extension: null,
  iot: null,
  devops: null,
};
