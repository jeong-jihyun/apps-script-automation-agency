"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getClientId, loadToken, makeApi, saveToken, signIn, signOut, type Token } from "@/lib/google";

const saveTokenNull = () => saveToken(null);
import { DriveStore } from "@/lib/driveStore";

type Ctx = {
  ready: boolean;
  token: Token | null;
  email: string;
  busy: boolean;
  error: string;
  login: (consent?: boolean) => Promise<void>;
  logout: () => Promise<void>;
  api: ReturnType<typeof makeApi> | null;
  store: DriveStore | null;
  /** 서버가 확인한 소유자 여부: null=확인 중 */
  allowed: boolean | null;
  otpReady: boolean;
  passUntil: number | null;
  verifyOtp: (code: string) => Promise<string | null>;
  clearPass: () => void;
};

const AuthCtx = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState<Token | null>(null);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [otpReady, setOtpReady] = useState(false);
  const [passUntil, setPassUntil] = useState<number | null>(null);

  useEffect(() => { setToken(loadToken()); setReady(true); }, []);

  // 서버에서 소유자 계정인지 확인. 아니면 즉시 로그아웃한다.
  useEffect(() => {
    if (!token) { setAllowed(null); setPassUntil(null); return; }
    let alive = true;
    fetch("/api/auth/me", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: token.access }) })
      .then(async (r) => {
        const b = (await r.json().catch(() => ({}))) as { allowed?: boolean; otpReady?: boolean; passUntil?: number | null; error?: string };
        if (!alive) return;
        if (r.status === 401) { setToken(null); saveTokenNull(); setError(b.error ?? "다시 로그인해 주세요."); return; }
        setAllowed(Boolean(b.allowed)); setOtpReady(Boolean(b.otpReady)); setPassUntil(b.passUntil ?? null);
        if (!b.allowed) { await signOut(token); setToken(null); setError(b.error ?? "허용되지 않은 계정입니다."); }
      })
      .catch(() => { if (alive) setAllowed(null); });
    return () => { alive = false; };
  }, [token]);

  const verifyOtp = useCallback(async (code: string) => {
    if (!token) return "먼저 로그인해 주세요.";
    const r = await fetch("/api/auth/otp", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: token.access, code }) });
    const b = (await r.json().catch(() => ({}))) as { ok?: boolean; passUntil?: number; error?: string };
    if (b.ok && b.passUntil) { setPassUntil(b.passUntil); return null; }
    return b.error ?? "확인하지 못했습니다.";
  }, [token]);

  const api = useMemo(() => (token && allowed ? makeApi(token.access) : null), [token, allowed]);
  const store = useMemo(() => (api ? new DriveStore(api) : null), [api]);

  useEffect(() => {
    if (!api) { setEmail(""); return; }
    api<{ email?: string }>("https://www.googleapis.com/oauth2/v3/userinfo")
      .then((u) => setEmail(u.email ?? ""))
      .catch((e: Error & { status?: number }) => { if (e.status === 401) setToken(null); });
  }, [api]);

  const login = useCallback(async (consent = false) => {
    const cid = getClientId();
    if (!cid.value) { setError("앱 로그인 설정값(클라이언트 ID)이 아직 없습니다. 설정 화면에서 먼저 넣어 주세요."); return; }
    setBusy(true); setError("");
    try { setToken(await signIn(cid.value, consent)); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }, []);

  const logout = useCallback(async () => {
    await fetch("/api/auth/otp", { method: "DELETE" }).catch(() => undefined);
    await signOut(token); setToken(null); setPassUntil(null);
  }, [token]);

  return <AuthCtx.Provider value={{ ready, token, email, busy, error, login, logout, api, store, allowed, otpReady, passUntil, verifyOtp, clearPass: () => setPassUntil(null) }}>{children}</AuthCtx.Provider>;
}

export function useAuth() {
  const c = useContext(AuthCtx);
  if (!c) throw new Error("AuthProvider 안에서 써야 합니다.");
  return c;
}

export function HeaderAuth() {
  const { ready, token, email, allowed } = useAuth();
  if (!ready) return null;
  const label = !token ? "로그인 전" : allowed ? (email ? email.split("@")[0] : "로그인됨") : "확인 중";
  return <span className="hdr-auth" title={email}>{allowed && token ? "🔒 " : ""}{label}</span>;
}
