import { test } from "node:test";
import assert from "node:assert/strict";
import { hotp, verifyTotp, base32Decode } from "../lib/totp.ts";
import { issuePass, readPass, emailFromGoogleToken, requireOwnerWithPass, isOwner } from "../lib/serverAuth.ts";

const SECRET = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"; // RFC 6238 시험용 "12345678901234567890"

test("TOTP: RFC 6238 시험 값", () => {
  assert.equal(base32Decode(SECRET).toString(), "12345678901234567890");
  assert.equal(hotp(base32Decode(SECRET), Math.floor(59 / 30)), "287082");
  assert.equal(hotp(base32Decode(SECRET), Math.floor(1111111109 / 30)), "081804");
  assert.notEqual(verifyTotp(SECRET, "287082", 59_000), null);
  assert.notEqual(verifyTotp(SECRET, "287082", 89_000), null); // 30초 전 숫자 허용
  assert.equal(verifyTotp(SECRET, "287082", 200_000), null); // 오래된 숫자 거부
  assert.equal(verifyTotp(SECRET, "12ab56", 59_000), null);
});

test("통행증: 서명·만료·위조 확인", () => {
  const p = issuePass("me@x.com", 1, "k", 1000);
  assert.equal(readPass(p.value, "k", 2000)?.email, "me@x.com");
  assert.equal(readPass(p.value, "k", 1000 + 301_000), null);
  assert.equal(readPass(p.value, "other", 2000), null);
  const [payload, sig] = p.value.split(".");
  const forged = Buffer.from(JSON.stringify({ e: "evil@x.com", x: 9e15, s: 1 })).toString("base64url");
  assert.equal(readPass(`${forged}.${sig}`, "k", 2000), null);
  assert.ok(payload);
});

test("소유자 확인: 구글 토큰의 실제 메일로 판단", async () => {
  process.env.OWNER_EMAILS = "Owner@Gmail.com";
  process.env.SESSION_SECRET = "k";
  const fake = (email: string) => (async () => new Response(JSON.stringify({ email, email_verified: "true" }), { status: 200 })) as unknown as typeof fetch;
  assert.ok(isOwner("owner@gmail.com"));
  assert.equal(await emailFromGoogleToken("x".repeat(30), fake("owner@gmail.com")), "owner@gmail.com");
  const other = await requireOwnerWithPass("x".repeat(30), undefined, fake("other@gmail.com"));
  assert.equal(other.ok, false); assert.equal(!other.ok && other.status, 403);
  const noPass = await requireOwnerWithPass("x".repeat(30), undefined, fake("owner@gmail.com"));
  assert.equal(!noPass.ok && noPass.status, 428);
  const pass = issuePass("owner@gmail.com", 1).value;
  assert.ok((await requireOwnerWithPass("x".repeat(30), pass, fake("owner@gmail.com"))).ok);
  const bad = (async () => new Response("{}", { status: 400 })) as unknown as typeof fetch;
  assert.equal((await requireOwnerWithPass("x".repeat(30), pass, bad)).ok, false);
});
