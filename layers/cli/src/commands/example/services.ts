import type { AppConfig } from '../../config/env.js';
import type { Printer } from '../../lib/printer.js';
import type { ExampleOptions, ExampleResult } from './schemas.js';

export async function runExampleService(
  options: ExampleOptions,
  config: AppConfig,
  printer: Printer,
): Promise<ExampleResult> {
  printer.debug(
    `Executing example service (target=${options.target}, count=${options.count}, dryRun=${options.dryRun})`,
  );

  const items = Array.from(
    { length: options.count },
    (_, index) => `${options.target}#${index + 1}`,
  );

  return {
    target: options.target,
    count: options.count,
    dryRun: options.dryRun,
    appEnv: config.appEnv,
    apiBaseUrl: config.apiBaseUrl,
    items,
  };
}
