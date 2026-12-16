// 인증 앱 6자리 확인 → 5분짜리 등록 통행증(HttpOnly 쿠키) 발급. 비밀값은 서버 환경변수에만 있다.
import { NextResponse } from "next/server";
import { clearFails, emailFromGoogleToken, isOwner, issuePass, noteFail, otpReady, PASS_COOKIE, PASS_TTL_SEC, tooManyFails } from "@/lib/serverAuth";
import { verifyTotp } from "@/lib/totp";

export const dynamic = "force-dynamic";
const json = (b: unknown, status = 200) => NextResponse.json(b, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  if (!otpReady()) return json({ ok: false, error: "서버에 OTP 설정이 아직 없습니다." }, 503);
  const body = (await req.json().catch(() => ({}))) as { token?: string; code?: string };
  const email = await emailFromGoogleToken(body.token);
  if (!email) return json({ ok: false, error: "구글 로그인을 확인하지 못했습니다. 다시 로그인해 주세요." }, 401);
  if (!isOwner(email)) return json({ ok: false, error: "허용되지 않은 계정입니다." }, 403);
  if (tooManyFails(email)) return json({ ok: false, error: "여러 번 틀려 5분 동안 잠겼습니다. 잠시 뒤 다시 시도하세요." }, 429);

  const step = verifyTotp(process.env.OTP_SECRET!, String(body.code ?? "").trim());
  if (step === null) {
    noteFail(email);
    await new Promise((r) => setTimeout(r, 800));
    return json({ ok: false, error: "숫자가 맞지 않습니다. 인증 앱의 현재 6자리를 넣어 주세요." }, 401);
  }
  clearFails(email);
  const pass = issuePass(email, step);
  const res = json({ ok: true, passUntil: pass.exp });
  res.cookies.set(PASS_COOKIE, pass.value, { httpOnly: true, secure: true, sameSite: "strict", path: "/", maxAge: PASS_TTL_SEC });
  return res;
}

export async function DELETE() {
  const res = json({ ok: true });
  res.cookies.set(PASS_COOKIE, "", { httpOnly: true, secure: true, sameSite: "strict", path: "/", maxAge: 0 });
  return res;
}
