import { z } from 'zod';

export const exampleOptionsSchema = z.object({
  target: z.string().trim().min(1, 'Target must not be empty').default('world'),
  count: z.coerce.number().int().min(1).max(100).default(1),
  dryRun: z.boolean().default(false),
});

export type ExampleOptions = z.infer<typeof exampleOptionsSchema>;

export interface ExampleResult {
  target: string;
  count: number;
  dryRun: boolean;
  appEnv: string;
  apiBaseUrl: string;
  items: string[];
}
