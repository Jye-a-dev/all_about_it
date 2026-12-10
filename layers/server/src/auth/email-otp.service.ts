import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import {
  BadGatewayException,
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer from 'nodemailer';
import type { EnvConfig } from '../config/env.validation.js';
import { RedisService } from '../redis/redis.service.js';
import {
  AUTH_OTP_ALPHABET,
  AUTH_OTP_CODE_PREFIX,
  AUTH_OTP_COOLDOWN_PREFIX,
  AUTH_OTP_COOLDOWN_SECONDS,
  AUTH_OTP_LENGTH,
  AUTH_OTP_MAX_ATTEMPTS,
  AUTH_OTP_RATE_EMAIL_PREFIX,
  AUTH_OTP_RATE_IP_PREFIX,
  AUTH_OTP_RATE_MAX_REQUESTS,
  AUTH_OTP_RATE_WINDOW_SECONDS,
  AUTH_OTP_TTL_SECONDS,
} from './auth.constants.js';

interface StoredOtpRecord {
  hash: string;
  attempts: number;
}

export interface EmailOtpRequestResult {
  sent: boolean;
  expiresInSeconds: number;
  cooldownSeconds: number;
  delivery: 'smtp' | 'dev_console';
}

@Injectable()
export class EmailOtpService {
  private readonly logger = new Logger(EmailOtpService.name);

  constructor(
    private readonly redisService: RedisService,
    private readonly configService: ConfigService<EnvConfig, true>,
  ) {}

  generateCode(): string {
    let code = '';
    for (let i = 0; i < AUTH_OTP_LENGTH; i += 1) {
      const idx = randomInt(0, AUTH_OTP_ALPHABET.length);
      code += AUTH_OTP_ALPHABET[idx];
    }
    return code;
  }

  hashCode(email: string, code: string): string {
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedCode = code.trim().toUpperCase();
    return createHash('sha256')
      .update(`${normalizedEmail}:${normalizedCode}`, 'utf8')
      .digest('hex');
  }

  private normalizeAndValidateEmail(rawEmail: string): string {
    const email = (rawEmail ?? '').trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new BadRequestException('Địa chỉ email không hợp lệ');
    }
    return email;
  }

  async requestCode(rawEmail: string, clientIp = 'unknown'): Promise<EmailOtpRequestResult> {
    const email = this.normalizeAndValidateEmail(rawEmail);
    const ip = clientIp.trim() || 'unknown';

    const cooldownKey = `${AUTH_OTP_COOLDOWN_PREFIX}${email}`;
    const existingCooldown = await this.redisService.getValue(cooldownKey);
    if (existingCooldown) {
      const ttl = await this.redisService.ttl(cooldownKey);
      const waitSeconds = ttl > 0 ? ttl : AUTH_OTP_COOLDOWN_SECONDS;
      throw new HttpException(
        `Vui lòng chờ ${waitSeconds} giây trước khi yêu cầu mã mới`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    await this.enforceRateLimit(`${AUTH_OTP_RATE_EMAIL_PREFIX}${email}`);
    await this.enforceRateLimit(`${AUTH_OTP_RATE_IP_PREFIX}${ip}`);

    const code = this.generateCode();
    const hash = this.hashCode(email, code);
    const codeKey = `${AUTH_OTP_CODE_PREFIX}${email}`;

    await this.redisService.setJson(
      codeKey,
      { hash, attempts: 0 } satisfies StoredOtpRecord,
      AUTH_OTP_TTL_SECONDS,
    );
    await this.redisService.setValue(cooldownKey, '1', AUTH_OTP_COOLDOWN_SECONDS);

    let delivery: 'smtp' | 'dev_console';
    try {
      delivery = await this.deliverOtpEmail(email, code);
    } catch (error) {
      await this.redisService.del(cooldownKey, codeKey);
      throw error;
    }

    return {
      sent: true,
      expiresInSeconds: AUTH_OTP_TTL_SECONDS,
      cooldownSeconds: AUTH_OTP_COOLDOWN_SECONDS,
      delivery,
    };
  }

  async verifyCode(rawEmail: string, rawCode: string): Promise<string> {
    const email = this.normalizeAndValidateEmail(rawEmail);
    const code = rawCode.trim().toUpperCase();
    const codeKey = `${AUTH_OTP_CODE_PREFIX}${email}`;

    const stored = await this.redisService.getJson<StoredOtpRecord>(codeKey);
    if (!stored || !stored.hash) {
      throw new UnauthorizedException('Mã xác nhận đã hết hạn hoặc không hợp lệ');
    }

    if (stored.attempts >= AUTH_OTP_MAX_ATTEMPTS) {
      await this.redisService.del(codeKey);
      throw new HttpException(
        'Nhập sai quá 5 lần, vui lòng yêu cầu mã mới',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const expectedHash = this.hashCode(email, code);
    const providedBuf = Buffer.from(expectedHash, 'hex');
    const storedBuf = Buffer.from(stored.hash, 'hex');
    const isMatch =
      providedBuf.length === storedBuf.length && timingSafeEqual(providedBuf, storedBuf);

    if (!isMatch) {
      const nextAttempts = stored.attempts + 1;
      if (nextAttempts >= AUTH_OTP_MAX_ATTEMPTS) {
        await this.redisService.del(codeKey);
        throw new HttpException(
          'Nhập sai quá 5 lần, vui lòng yêu cầu mã mới',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      const remainingTtl = await this.redisService.ttl(codeKey);
      await this.redisService.setJson(
        codeKey,
        { hash: stored.hash, attempts: nextAttempts } satisfies StoredOtpRecord,
        remainingTtl > 0 ? remainingTtl : AUTH_OTP_TTL_SECONDS,
      );

      const remainingAttempts = AUTH_OTP_MAX_ATTEMPTS - nextAttempts;
      throw new UnauthorizedException(
        `Mã xác nhận không đúng. Còn ${remainingAttempts} lần thử`,
      );
    }

    await this.redisService.del(codeKey);
    return email;
  }

  private async enforceRateLimit(key: string): Promise<void> {
    const count = await this.redisService.incrWithExpire(key, AUTH_OTP_RATE_WINDOW_SECONDS);
    if (count > AUTH_OTP_RATE_MAX_REQUESTS) {
      throw new HttpException(
        'Bạn đã yêu cầu mã quá nhiều lần. Vui lòng thử lại sau 15 phút',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private async deliverOtpEmail(email: string, code: string): Promise<'smtp' | 'dev_console'> {
    const nodeEnv = this.configService.get('NODE_ENV', { infer: true });
    const smtpUser = (this.configService.get('SMTP_USER', { infer: true }) ?? '').trim();
    const smtpPass = (this.configService.get('SMTP_PASS', { infer: true }) ?? '')
      .replace(/\s+/g, '')
      .trim();
    const smtpHost =
      (this.configService.get('SMTP_HOST', { infer: true }) ?? '').trim() || 'smtp.gmail.com';
    const smtpPort = Number(this.configService.get('SMTP_PORT', { infer: true }) || 587);
    const smtpFrom = (this.configService.get('SMTP_FROM', { infer: true }) ?? '').trim() || smtpUser;

    if (!smtpUser || !smtpPass) {
      if (nodeEnv === 'production') {
        throw new ServiceUnavailableException(
          'Không thể gửi mã xác thực tới email lúc này. Vui lòng kiểm tra cấu hình SMTP hoặc thử lại sau.',
        );
      }
      this.logger.warn(`[DEV-OTP] Email: ${email} | Code: ${code}`);
      return 'dev_console';
    }

    const transporter = nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass,
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });

    const textBody = [
      'AllAboutIT — Mã xác nhận đăng nhập',
      '',
      `Mã xác nhận của bạn: ${code}`,
      'Mã có hiệu lực trong 5 phút và chỉ dùng được một lần.',
      '',
      'Nếu bạn không yêu cầu đăng nhập, hãy bỏ qua email này.',
    ].join('\n');

    const htmlBody = `
      <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e4e4e7;border-radius:8px;color:#18181b;background:#ffffff;">
        <p style="margin:0 0 8px;font-size:12px;font-weight:600;color:#71717a;letter-spacing:0.04em;">ALLABOUTIT AUTHENTICATION</p>
        <h1 style="margin:0 0 16px;font-size:18px;font-weight:600;color:#09090b;">Mã xác nhận đăng nhập</h1>
        <p style="margin:0 0 16px;font-size:14px;line-height:1.5;color:#3f3f46;">
          Nhập mã 6 ký tự bên dưới để hoàn tất đăng nhập vào AllAboutIT:
        </p>
        <div style="margin:0 0 16px;padding:14px 16px;border:1px solid #d4d4d8;border-radius:6px;background:#f4f4f5;text-align:center;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:24px;font-weight:700;letter-spacing:0.24em;color:#09090b;">
          ${code}
        </div>
        <p style="margin:0 0 8px;font-size:13px;color:#52525b;">
          Mã có hiệu lực trong <strong>5 phút</strong> và chỉ sử dụng được một lần.
        </p>
        <p style="margin:0;font-size:12px;color:#71717a;">
          Bảo mật: Không chia sẻ mã này cho bất kỳ ai. Nếu bạn không yêu cầu đăng nhập, vui lòng bỏ qua email này.
        </p>
      </div>
    `;

    try {
      await transporter.sendMail({
        from: smtpFrom,
        to: email,
        subject: `[AllAboutIT] Mã xác nhận đăng nhập: ${code}`,
        text: textBody,
        html: htmlBody,
      });
      return 'smtp';
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      const errCode =
        error && typeof error === 'object' && 'code' in error
          ? String((error as { code?: unknown }).code)
          : undefined;
      const responseCode =
        error && typeof error === 'object' && 'responseCode' in error
          ? String((error as { responseCode?: unknown }).responseCode)
          : undefined;
      const detailParts = [errCode, responseCode ? `responseCode=${responseCode}` : undefined].filter(
        Boolean,
      );
      this.logger.error(
        `Failed to send OTP email to ${email} via ${smtpHost}:${smtpPort}${
          detailParts.length > 0 ? ` (${detailParts.join(', ')})` : ''
        }: ${reason}`,
      );
      const shortReason = [errCode, responseCode ? `SMTP ${responseCode}` : undefined, reason]
        .filter(Boolean)
        .join(' - ');
      throw new BadGatewayException(
        `Gửi email thất bại qua SMTP: ${shortReason}. Vui lòng kiểm tra lại SMTP_USER / Gmail App Password.`,
      );
    }
  }
}
