"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getClientId, loadToken, makeApi, signIn, signOut, type Token } from "@/lib/google";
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
};

const AuthCtx = createContext<Ctx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [token, setToken] = useState<Token | null>(null);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { setToken(loadToken()); setReady(true); }, []);

  const api = useMemo(() => (token ? makeApi(token.access) : null), [token]);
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

  const logout = useCallback(async () => { await signOut(token); setToken(null); }, [token]);

  return <AuthCtx.Provider value={{ ready, token, email, busy, error, login, logout, api, store }}>{children}</AuthCtx.Provider>;
}

export function useAuth() {
  const c = useContext(AuthCtx);
  if (!c) throw new Error("AuthProvider 안에서 써야 합니다.");
  return c;
}

export function HeaderAuth() {
  const { ready, token, email } = useAuth();
  if (!ready) return null;
  return <span className="hdr-auth" title={email}>{token ? (email ? email.split("@")[0] : "로그인됨") : "로그인 전"}</span>;
}
