import pc from 'picocolors';

export interface PrinterOptions {
  json?: boolean;
  quiet?: boolean;
  verbose?: boolean;
}

export class Printer {
  private readonly jsonMode: boolean;
  private readonly quietMode: boolean;
  private readonly verboseMode: boolean;
  private readonly colors: ReturnType<typeof pc.createColors>;

  constructor(options: PrinterOptions = {}) {
    this.jsonMode = Boolean(options.json);
    this.quietMode = Boolean(options.quiet);
    this.verboseMode = Boolean(options.verbose);

    const noColor =
      process.env.NO_COLOR === '1' ||
      process.env.NO_COLOR === 'true' ||
      (process.env.NO_COLOR !== undefined && process.env.NO_COLOR !== '');
    this.colors = pc.createColors(!noColor && process.stdout.isTTY !== false);
  }

  info(message: string): void {
    if (this.jsonMode || this.quietMode) return;
    process.stdout.write(`${message}\n`);
  }

  success(message: string): void {
    if (this.jsonMode || this.quietMode) return;
    process.stdout.write(`${this.colors.green('✔')} ${message}\n`);
  }

  warn(message: string): void {
    if (this.quietMode) return;
    process.stderr.write(`${this.colors.yellow('warn:')} ${message}\n`);
  }

  error(message: string): void {
    process.stderr.write(`${this.colors.red('error:')} ${message}\n`);
  }

  debug(message: string): void {
    if (!this.verboseMode) return;
    process.stderr.write(`${this.colors.dim(`[debug] ${message}`)}\n`);
  }

  data(text: string): void {
    process.stdout.write(`${text}\n`);
  }

  json(payload: unknown): void {
    process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
  }
}

export function createPrinter(options: PrinterOptions = {}): Printer {
  return new Printer(options);
}
