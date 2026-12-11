import { z } from 'zod';

export const completionShellSchema = z.enum(['bash', 'zsh', 'fish', 'powershell']);

export type CompletionShell = z.infer<typeof completionShellSchema>;
