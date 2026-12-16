// 로그인한 구글 계정이 이 사이트를 쓸 수 있는 계정인지 서버에서 확인한다.
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { emailFromGoogleToken, isOwner, otpReady, PASS_COOKIE, readPass } from "@/lib/serverAuth";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { token?: string };
  const email = await emailFromGoogleToken(body.token);
  if (!email) return NextResponse.json({ allowed: false, error: "구글 로그인을 확인하지 못했습니다." }, { status: 401 });
  const allowed = isOwner(email);
  const pass = readPass((await cookies()).get(PASS_COOKIE)?.value);
  return NextResponse.json({
    allowed,
    otpReady: otpReady(),
    passUntil: allowed && pass?.email === email ? pass.exp : null,
    error: allowed ? undefined : "허용되지 않은 계정입니다. 이 사이트는 소유자 계정만 쓸 수 있습니다.",
  }, { status: allowed ? 200 : 403, headers: { "Cache-Control": "no-store" } });
}
