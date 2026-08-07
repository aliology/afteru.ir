import { FormEvent, useEffect, useState } from "react";
import type {
  MigrationAuthSessionResponse,
  MigrationAuthSubmitResponse
} from "@afteru/shared";
import { migrationApiRoutes } from "@afteru/shared";
import { HelpGuide } from "./preview/HelpGuide";

type AuthMode = "login" | "register";

function authRoute(path: string) {
  return `${window.location.origin}${path}`;
}

async function fetchAuthJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    cache: "no-store",
    credentials: "include",
    headers: {
      ...(init?.headers || {}),
      ...(init?.body ? { "content-type": "application/json" } : {})
    }
  });
  const payload = await response.json().catch(() => null) as { error?: string } | null;
  if (!response.ok) {
    throw new Error(String(payload?.error || "درخواست انجام نشد."));
  }
  return payload as T;
}

export function AuthScreen() {
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [stayLoggedIn, setStayLoggedIn] = useState(true);
  const [csrfToken, setCsrfToken] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isCheckingSession, setIsCheckingSession] = useState(true);

  useEffect(() => {
    let isDisposed = false;
    fetchAuthJson<MigrationAuthSessionResponse>(authRoute(migrationApiRoutes.authSession))
      .then((payload) => {
        if (!isDisposed) {
          setCsrfToken(payload.csrfToken);
        }
        if (!isDisposed && payload.authenticated && payload.redirectUrl) {
          window.location.assign(payload.redirectUrl);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (!isDisposed) {
          setIsCheckingSession(false);
        }
      });
    return () => {
      isDisposed = true;
    };
  }, []);

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);
    setError("");

    try {
      window.ChatCrypto?.savePendingPassword?.(email, password);
      const payload = await fetchAuthJson<MigrationAuthSubmitResponse>(authRoute(migrationApiRoutes.authSubmit), {
        body: JSON.stringify({
          authMode,
          csrfToken,
          email,
          name,
          password,
          stayLoggedIn
        }),
        method: "POST"
      });
      window.location.assign(payload.redirectUrl || "/home");
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "ورود یا ثبت‌نام انجام نشد.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (isCheckingSession) {
    return (
      <main className="migrationAuthShell">
        <div className="migrationInlineLoader" aria-live="polite">
          <div className="app-page-loader-spinner" aria-hidden="true"></div>
          <div className="app-page-loader-text">در حال بررسی نشست...</div>
        </div>
      </main>
    );
  }

  return (
    <main className="migrationAuthShell">
      <div className="migrationLoginPageShell">
        <section className="migrationAuthPanel">
          <div className="migrationAuthBrand">
            <img src="/icon.png" alt="Afteru" className="migrationAuthLogo" />
            <h1>Afteru</h1>
          </div>
          <div className="migrationAuthTabs" role="tablist" aria-label="انتخاب فرم احراز هویت">
            <button type="button" className={authMode === "login" ? "is-active" : ""} onClick={() => setAuthMode("login")}>ورود</button>
            <button type="button" className={authMode === "register" ? "is-active" : ""} onClick={() => setAuthMode("register")}>ثبت‌نام</button>
          </div>
          <form className="migrationAuthForm" onSubmit={submitAuth}>
            <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="ایمیل" autoComplete="email" required />
            <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="رمز عبور" autoComplete={authMode === "login" ? "current-password" : "new-password"} required />
            {authMode === "register" ? (
              <input type="text" value={name} onChange={(event) => setName(event.target.value)} placeholder="نام (اختیاری)" autoComplete="name" />
            ) : null}
            <label className="migrationAuthStayLoggedIn">
              <input type="checkbox" checked={stayLoggedIn} onChange={(event) => setStayLoggedIn(event.target.checked)} />
              <span>مرا وارد نگه دار</span>
            </label>
            {error ? <div className="migrationAuthError">{error}</div> : null}
            <button type="submit" className="migrationHomePrimaryButton" disabled={isSubmitting}>
              {isSubmitting ? "در حال انجام..." : authMode === "login" ? "ورود" : "ثبت‌نام"}
            </button>
          </form>
        </section>
        <HelpGuide context="login" id="app-guide-login" />
      </div>
    </main>
  );
}
