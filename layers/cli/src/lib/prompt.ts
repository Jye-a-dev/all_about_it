import { stdin as input, stdout as output } from 'node:process';
import { createInterface } from 'node:readline/promises';

export interface PromptOptions {
  yes?: boolean;
  noInput?: boolean;
}

export async function confirmAction(
  message: string,
  options: PromptOptions = {},
): Promise<boolean> {
  if (options.yes) {
    return true;
  }
  if (options.noInput || !input.isTTY) {
    return false;
  }

  const rl = createInterface({ input, output });
  try {
    const answer = await rl.question(`${message} (y/N): `);
    const normalized = answer.trim().toLowerCase();
    return normalized === 'y' || normalized === 'yes';
  } finally {
    rl.close();
  }
}

export async function promptText(
  message: string,
  defaultValue = '',
  options: PromptOptions = {},
): Promise<string> {
  if (options.noInput || !input.isTTY) {
    return defaultValue;
  }

  const rl = createInterface({ input, output });
  try {
    const suffix = defaultValue ? ` (${defaultValue})` : '';
    const answer = await rl.question(`${message}${suffix}: `);
    const trimmed = answer.trim();
    return trimmed.length > 0 ? trimmed : defaultValue;
  } finally {
    rl.close();
  }
}
