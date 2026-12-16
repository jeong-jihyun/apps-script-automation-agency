// 시트에 스크립트 등록: 구글 본인 + 소유자 + OTP 통행증을 모두 확인한 뒤에만 실행. 성공하면 통행증을 없앤다(등록마다 OTP).
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { PASS_COOKIE, requireOwnerWithPass } from "@/lib/serverAuth";
import { registerScript, RegisterError, validateInput } from "@/lib/register";

export const dynamic = "force-dynamic";
const json = (b: unknown, status = 200) => NextResponse.json(b, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) return json({ ok: false, error: "허용되지 않은 요청입니다." }, 403);
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const auth = await requireOwnerWithPass(body.token, (await cookies()).get(PASS_COOKIE)?.value);
  if (!auth.ok) return json({ ok: false, error: auth.error, needOtp: auth.status === 428 }, auth.status);
  try {
    const inp = validateInput(body);
    const r = await registerScript(inp);
    const res = json({ ok: true, ...r });
    res.cookies.set(PASS_COOKIE, "", { httpOnly: true, secure: true, sameSite: "strict", path: "/", maxAge: 0 });
    return res;
  } catch (e) {
    const err = e as Error & { status?: number };
    return json({ ok: false, error: err instanceof RegisterError ? err.message : "등록 중 알 수 없는 오류가 났습니다." }, err.status ?? 500);
  }
}
