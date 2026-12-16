// 서버 전용: 구글 토큰으로 본인 확인, 허용 계정 확인, OTP 통행증(서명 쿠키) 발급·확인.
// 필요한 Vercel 서버 환경변수(브라우저로 내려가지 않음): OWNER_EMAILS, OTP_SECRET, SESSION_SECRET
import { createHmac, timingSafeEqual } from "node:crypto";

export const PASS_COOKIE = "gas_pass";
export const PASS_TTL_SEC = 300; // OTP 확인 후 5분 동안 등록 가능

export const owners = () =>
  (process.env.OWNER_EMAILS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
export const isOwner = (email: string) => owners().includes(email.trim().toLowerCase());
export const otpReady = () => Boolean(process.env.OTP_SECRET && process.env.SESSION_SECRET && owners().length);

type TokenInfo = { email?: string; email_verified?: string | boolean; expires_in?: string; error_description?: string };

/** 브라우저가 보낸 구글 접근 토큰을 구글에 직접 물어 실제 계정 메일을 확인한다. */
export async function emailFromGoogleToken(token: unknown, f: typeof fetch = fetch): Promise<string | null> {
  if (typeof token !== "string" || token.length < 20 || token.length > 4096) return null;
  let info: TokenInfo;
  try {
    const r = await f(`https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(token)}`, { cache: "no-store" });
    if (!r.ok) return null;
    info = (await r.json()) as TokenInfo;
  } catch { return null; }
  const verified = info.email_verified === true || info.email_verified === "true";
  return info.email && verified ? info.email.toLowerCase() : null;
}

const b64u = (b: Buffer | string) => Buffer.from(b).toString("base64url");
const sign = (data: string, secret: string) => createHmac("sha256", secret).update(data).digest("base64url");

/** 통행증: 메일·만료시각·마지막으로 쓴 OTP 시간 칸을 서명해 둔다. */
export function issuePass(email: string, step: number, secret = process.env.SESSION_SECRET ?? "", now = Date.now()) {
  if (!secret) throw new Error("SESSION_SECRET이 없습니다.");
  const exp = now + PASS_TTL_SEC * 1000;
  const payload = b64u(JSON.stringify({ e: email, x: exp, s: step }));
  return { value: `${payload}.${sign(payload, secret)}`, exp };
}

export function readPass(value: string | undefined, secret = process.env.SESSION_SECRET ?? "", now = Date.now()): { email: string; exp: number } | null {
  if (!value || !secret) return null;
  const [payload, sig] = value.split(".");
  if (!payload || !sig) return null;
  const want = sign(payload, secret);
  if (want.length !== sig.length || !timingSafeEqual(Buffer.from(want), Buffer.from(sig))) return null;
  try {
    const p = JSON.parse(Buffer.from(payload, "base64url").toString()) as { e: string; x: number };
    return p.x > now ? { email: p.e, exp: p.x } : null;
  } catch { return null; }
}

/** 등록 같은 중요한 요청 앞에서 호출: 구글 본인 + 허용 계정 + 유효한 OTP 통행증을 모두 확인한다. */
export async function requireOwnerWithPass(token: unknown, passCookie: string | undefined, f: typeof fetch = fetch) {
  const email = await emailFromGoogleToken(token, f);
  if (!email) return { ok: false as const, status: 401, error: "구글 로그인을 확인하지 못했습니다. 다시 로그인해 주세요." };
  if (!isOwner(email)) return { ok: false as const, status: 403, error: "허용되지 않은 계정입니다." };
  const pass = readPass(passCookie);
  if (!pass || pass.email !== email) return { ok: false as const, status: 428, error: "OTP 확인이 필요합니다." };
  return { ok: true as const, email };
}

// 같은 서버 인스턴스 안에서 OTP 연속 실패를 늦춘다(완전한 잠금은 아님 — 구글 본인 확인이 먼저 필요).
const fails = new Map<string, { n: number; until: number }>();
export function tooManyFails(key: string, now = Date.now()) {
  const f = fails.get(key);
  return Boolean(f && f.until > now);
}
export function noteFail(key: string, now = Date.now()) {
  const f = fails.get(key) ?? { n: 0, until: 0 };
  f.n += 1;
  if (f.n >= 5) { f.until = now + 5 * 60_000; f.n = 0; }
  fails.set(key, f);
}
export const clearFails = (key: string) => fails.delete(key);
