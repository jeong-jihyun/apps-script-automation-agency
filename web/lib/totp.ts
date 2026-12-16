// 인증 앱(구글 OTP 등) 6자리 숫자 확인 — RFC 6238(TOTP, SHA-1, 30초). 서버에서만 쓴다.
import { createHmac, timingSafeEqual } from "node:crypto";

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Decode(s: string): Buffer {
  const clean = s.replace(/[\s=-]/g, "").toUpperCase();
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const i = B32.indexOf(ch);
    if (i < 0) throw new Error("OTP 비밀값 형식이 올바르지 않습니다.");
    value = (value << 5) | i; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

export function hotp(key: Buffer, counter: number): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const h = createHmac("sha1", key).update(msg).digest();
  const off = h[h.length - 1] & 15;
  const n = ((h[off] & 127) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
  return String(n % 1_000_000).padStart(6, "0");
}

/** 앞뒤 30초(window=1)까지 허용. 맞으면 사용된 시간 칸 번호를, 틀리면 null을 돌려준다. */
export function verifyTotp(secret: string, code: string, now = Date.now(), window = 1): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const key = base32Decode(secret);
  const step = Math.floor(now / 30_000);
  for (let w = -window; w <= window; w++) {
    const c = hotp(key, step + w);
    if (timingSafeEqual(Buffer.from(c), Buffer.from(code))) return step + w;
  }
  return null;
}
