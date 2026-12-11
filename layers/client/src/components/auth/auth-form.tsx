"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2, Mail, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AUTH_MODAL_COPY } from "@/constants/copy";
import {
  ApiError,
  getRememberedEmail,
  setRememberedEmail,
} from "@/lib/api-client";
import { sanitizeRedirectPath } from "@/lib/redirect";
import { useAuth } from "@/providers/auth-provider";

function GitHubIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
    </svg>
  );
}

function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

export interface AuthFormProps {
  mode: "login" | "register";
  redirectPath?: string;
}

export function AuthForm({ mode, redirectPath = "/" }: AuthFormProps) {
  const router = useRouter();
  const {
    isAuthenticated,
    isLoading,
    loginWithGitHub,
    loginWithGoogle,
    requestEmailOtp,
    verifyEmailOtp,
  } = useAuth();

  const effectiveRedirect = sanitizeRedirectPath(redirectPath, "/");
  const isRegister = mode === "register";

  const [step, setStep] = useState<"email" | "otp">("email");
  const [email, setEmail] = useState(() => getRememberedEmail());
  const [displayName, setDisplayName] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [deliveryMode, setDeliveryMode] = useState<"smtp" | "dev_console" | null>(
    null
  );
  const [otpChars, setOtpChars] = useState<string[]>(["", "", "", "", "", ""]);
  const [cooldown, setCooldown] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const otpInputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.replace(effectiveRedirect);
    }
  }, [effectiveRedirect, isAuthenticated, isLoading, router]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const handleRequestCode = async (event?: FormEvent) => {
    event?.preventDefault();
    const normalized = email.trim().toLowerCase();
    if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      setErrorMessage(AUTH_MODAL_COPY.invalidEmailError);
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      const res = await requestEmailOtp(normalized);
      setEmail(normalized);
      setDeliveryMode(res.delivery ?? "smtp");
      setStep("otp");
      setOtpChars(["", "", "", "", "", ""]);
      setCooldown(res.cooldownSeconds || 60);
      window.setTimeout(() => {
        otpInputRefs.current[0]?.focus();
      }, 40);
    } catch (error) {
      if (error instanceof ApiError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage(AUTH_MODAL_COPY.sendOtpError);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const submitOtpCode = useCallback(
    async (fullCode: string) => {
      if (fullCode.length !== 6) {
        setErrorMessage(AUTH_MODAL_COPY.otpIncompleteError);
        return;
      }

      setSubmitting(true);
      setErrorMessage(null);
      try {
        await verifyEmailOtp(email, fullCode, {
          rememberMe,
          displayName: isRegister ? displayName.trim() || undefined : undefined,
        });
        if (rememberMe) {
          setRememberedEmail(email);
        } else {
          setRememberedEmail(null);
        }
        router.replace(effectiveRedirect);
      } catch (error) {
        if (error instanceof ApiError) {
          setErrorMessage(error.message);
        } else {
          setErrorMessage(AUTH_MODAL_COPY.otpInvalidError);
        }
      } finally {
        setSubmitting(false);
      }
    },
    [
      displayName,
      effectiveRedirect,
      email,
      isRegister,
      rememberMe,
      router,
      verifyEmailOtp,
    ]
  );

  const handleOtpChange = (index: number, rawValue: string) => {
    const cleaned = rawValue
      .replace(/[^a-zA-Z0-9]/g, "")
      .toUpperCase()
      .slice(-1);

    const next = [...otpChars];
    next[index] = cleaned;
    setOtpChars(next);
    setErrorMessage(null);

    if (cleaned && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (
    index: number,
    event: KeyboardEvent<HTMLInputElement>
  ) => {
    if (typeof event.key !== "string" || !event.key) return;
    if (event.key === "Backspace" && !otpChars[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    } else if (event.key === "ArrowLeft" && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    } else if (event.key === "ArrowRight" && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData
      .getData("text")
      .replace(/[^a-zA-Z0-9]/g, "")
      .toUpperCase()
      .slice(0, 6);

    if (!pasted) return;
    event.preventDefault();

    const next = ["", "", "", "", "", ""];
    for (let i = 0; i < pasted.length; i += 1) {
      next[i] = pasted[i] ?? "";
    }
    setOtpChars(next);
    setErrorMessage(null);

    const focusIdx = Math.min(pasted.length, 5);
    otpInputRefs.current[focusIdx]?.focus();
  };

  const joinedCode = otpChars.join("");
  const switchQuery =
    effectiveRedirect !== "/"
      ? `?redirect=${encodeURIComponent(effectiveRedirect)}`
      : "";

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => loginWithGitHub(effectiveRedirect, rememberMe)}
          className="min-h-11 w-full justify-center gap-2 border-zinc-300 bg-white text-zinc-900 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
        >
          <GitHubIcon className="h-4 w-4 shrink-0" />
          <span>
            {isRegister ? "Đăng ký với GitHub" : AUTH_MODAL_COPY.githubButton}
          </span>
        </Button>

        <Button
          type="button"
          variant="outline"
          onClick={() => loginWithGoogle(effectiveRedirect, rememberMe)}
          className="min-h-11 w-full justify-center gap-2 border-zinc-300 bg-white text-zinc-900 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
        >
          <GoogleIcon className="h-4 w-4 shrink-0" />
          <span>
            {isRegister ? "Đăng ký với Google" : AUTH_MODAL_COPY.googleButton}
          </span>
        </Button>
      </div>

      <div className="relative flex items-center py-1">
        <div className="grow border-t border-zinc-200 dark:border-zinc-800" />
        <span className="mx-3 shrink-0 text-xs text-zinc-500 dark:text-zinc-400">
          {isRegister ? "Hoặc đăng ký bằng Email" : AUTH_MODAL_COPY.emailDivider}
        </span>
        <div className="grow border-t border-zinc-200 dark:border-zinc-800" />
      </div>

      {step === "email" ? (
        <form onSubmit={(e) => void handleRequestCode(e)} className="space-y-3.5">
          {isRegister ? (
            <div className="space-y-1.5">
              <label
                htmlFor="auth-display-name-input"
                className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
              >
                Tên hiển thị / Username (tùy chọn)
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  id="auth-display-name-input"
                  type="text"
                  autoComplete="username"
                  maxLength={64}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="nguyen_dev"
                  className="min-h-11 w-full rounded-lg border border-zinc-300 bg-white py-2 pr-3 pl-9 text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus-visible:ring-zinc-100"
                />
              </div>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label
              htmlFor="auth-email-input"
              className="block text-xs font-medium text-zinc-700 dark:text-zinc-300"
            >
              {AUTH_MODAL_COPY.emailLabel}
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <input
                id="auth-email-input"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                placeholder="ban@example.com"
                className="min-h-11 w-full rounded-lg border border-zinc-300 bg-white py-2 pr-3 pl-9 text-sm text-zinc-900 placeholder:text-zinc-400 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus-visible:ring-zinc-100"
              />
            </div>
          </div>

          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-xs text-zinc-700 dark:text-zinc-300">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-4 w-4 rounded border-zinc-300 text-zinc-900 focus:ring-2 focus:ring-zinc-900 dark:border-zinc-700 dark:bg-zinc-900"
            />
            <span>Ghi nhớ tài khoản</span>
          </label>

          {errorMessage ? (
            <p
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              {errorMessage}
            </p>
          ) : null}

          <Button
            type="submit"
            disabled={submitting}
            className="min-h-11 w-full gap-2"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            <span>{AUTH_MODAL_COPY.sendOtpButton}</span>
          </Button>
        </form>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitOtpCode(joinedCode);
          }}
          className="space-y-4"
        >
          <div className="flex items-center justify-between gap-2 text-xs text-zinc-600 dark:text-zinc-400">
            <span className="truncate">
              Mã đã gửi tới{" "}
              <strong className="font-medium text-zinc-900 dark:text-zinc-100">
                {email}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => {
                setStep("email");
                setErrorMessage(null);
              }}
              className="inline-flex min-h-8 shrink-0 items-center gap-1 font-medium text-zinc-700 underline-offset-2 hover:underline dark:text-zinc-300"
            >
              <ArrowLeft className="h-3 w-3" />
              <span>Đổi email</span>
            </button>
          </div>

          <div>
            <p className="mb-2 rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
              {deliveryMode === "dev_console"
                ? "Chế độ Dev (chưa cấu hình SMTP): vui lòng lấy mã 6 ký tự trên terminal Server."
                : "Đã gửi mã xác nhận 6 ký tự tới hộp thư của bạn (kiểm tra cả mục Spam/Quảng cáo)."}
            </p>
            <span className="mb-2 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Mã xác nhận 6 ký tự
            </span>
            <div
              className="grid grid-cols-6 gap-2"
              role="group"
              aria-label="Mã xác nhận 6 ký tự"
            >
              {otpChars.map((char, idx) => (
                <input
                  key={idx}
                  ref={(el) => {
                    otpInputRefs.current[idx] = el;
                  }}
                  type="text"
                  inputMode="text"
                  autoComplete={idx === 0 ? "one-time-code" : "off"}
                  maxLength={1}
                  value={char}
                  aria-label={`Ký tự thứ ${idx + 1}`}
                  onChange={(e) => handleOtpChange(idx, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                  onPaste={handleOtpPaste}
                  className="min-h-12 w-full rounded-lg border border-zinc-300 bg-white text-center font-mono text-lg font-semibold uppercase tabular-nums text-zinc-900 focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:focus-visible:ring-zinc-100"
                />
              ))}
            </div>
          </div>

          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-xs text-zinc-700 dark:text-zinc-300">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-4 w-4 rounded border-zinc-300 text-zinc-900 focus:ring-2 focus:ring-zinc-900 dark:border-zinc-700 dark:bg-zinc-900"
            />
            <span>Ghi nhớ tài khoản</span>
          </label>

          {errorMessage ? (
            <p
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300"
            >
              {errorMessage}
            </p>
          ) : null}

          <div className="space-y-2">
            <Button
              type="submit"
              disabled={submitting || joinedCode.length !== 6}
              className="min-h-11 w-full gap-2"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : null}
              <span>{AUTH_MODAL_COPY.verifyOtpButton}</span>
            </Button>

            <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
              <span className="font-mono tabular-nums">
                {AUTH_MODAL_COPY.otpValidity}
              </span>
              <button
                type="button"
                disabled={cooldown > 0 || submitting}
                onClick={() => void handleRequestCode()}
                className="min-h-8 font-mono tabular-nums text-zinc-700 underline-offset-2 hover:underline disabled:cursor-not-allowed disabled:opacity-50 dark:text-zinc-300"
              >
                {cooldown > 0 ? `Gửi lại sau ${cooldown}s` : "Gửi lại mã"}
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="border-t border-zinc-200 pt-4 text-center text-xs text-zinc-600 dark:border-zinc-800 dark:text-zinc-400">
        {isRegister ? (
          <>
            Đã có tài khoản?{" "}
            <Link
              href={`/login${switchQuery}`}
              className="font-semibold text-zinc-900 underline-offset-2 hover:underline dark:text-zinc-100"
            >
              Đăng nhập
            </Link>
          </>
        ) : (
          <>
            Chưa có tài khoản?{" "}
            <Link
              href={`/register${switchQuery}`}
              className="font-semibold text-zinc-900 underline-offset-2 hover:underline dark:text-zinc-100"
            >
              Đăng ký ngay
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
