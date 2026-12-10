export const AUTH_OAUTH_STATE_PREFIX = 'auth:oauth:state:';
export const AUTH_OAUTH_STATE_TTL_SECONDS = 300;
export const AUTH_BLACKLIST_PREFIX = 'auth:blacklist:';
export const GITHUB_OAUTH_SCOPE = 'read:user user:email';
export const GOOGLE_OAUTH_SCOPE = 'openid email profile';

export const AUTH_OTP_CODE_PREFIX = 'auth:otp:code:';
export const AUTH_OTP_COOLDOWN_PREFIX = 'auth:otp:cooldown:';
export const AUTH_OTP_RATE_EMAIL_PREFIX = 'auth:otp:rate:email:';
export const AUTH_OTP_RATE_IP_PREFIX = 'auth:otp:rate:ip:';
export const AUTH_OTP_TTL_SECONDS = 300;
export const AUTH_OTP_COOLDOWN_SECONDS = 60;
export const AUTH_OTP_RATE_WINDOW_SECONDS = 900;
export const AUTH_OTP_RATE_MAX_REQUESTS = 5;
export const AUTH_OTP_MAX_ATTEMPTS = 5;
export const AUTH_OTP_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const AUTH_OTP_LENGTH = 6;
