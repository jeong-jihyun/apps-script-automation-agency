/** 보안 헤더. 구글 로그인(accounts.google.com)과 구글 API 주소만 허용한다. */
const google = "https://accounts.google.com";
const apis = "https://www.googleapis.com https://script.googleapis.com https://oauth2.googleapis.com";
const base = [
  "default-src 'self'",
  `connect-src 'self' ${apis} ${google}`,
  `frame-src ${google}`,
  "img-src 'self' data: https://*.googleusercontent.com",
  `style-src 'self' 'unsafe-inline' ${google}`,
  "font-src 'self' data:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
];
// 화면: eval 금지. (Next.js 하이드레이션용 인라인 스크립트만 허용)
const pageCsp = [...base, `script-src 'self' 'unsafe-inline' ${google}/gsi/client`].join("; ");
// 모의 실행 Worker 파일: 사용자가 쓴 코드를 new Function으로 돌려야 해서 이 파일들에만 eval 허용
const assetCsp = [...base, "script-src 'self' 'unsafe-eval'"].join("; ");

const common = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
];

/** @type {import('next').NextConfig} */
export default {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/:path*", headers: [...common, { key: "Content-Security-Policy", value: pageCsp }] },
      { source: "/_next/static/:path*", headers: [...common, { key: "Content-Security-Policy", value: assetCsp }] },
    ];
  },
};
