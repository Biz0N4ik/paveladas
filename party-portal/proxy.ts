import { NextResponse, type NextRequest } from "next/server";

const HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "same-origin", // личный адрес не уходит на другие сайты
  "X-Robots-Tag": "noindex, nofollow",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};
// Пробный режим открывается во встроенном окне предпросмотра, поэтому эти два там не ставим
const STRICT = {
  "Content-Security-Policy": "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'",
  "Strict-Transport-Security": "max-age=31536000",
};

// Достаёт ключ из адреса. Права проверяются не здесь, а в lib/session.ts и в базе.
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.delete("x-portal-key");
  const key = /^\/k\/([A-Za-z0-9_-]{22,64})(?:\/|$)/.exec(request.nextUrl.pathname)?.[1];
  if (key) headers.set("x-portal-key", key);
  const response = NextResponse.next({ request: { headers } });
  for (const [k, v] of Object.entries(process.env.PORTAL_MODE === "demo" ? HEADERS : { ...HEADERS, ...STRICT })) response.headers.set(k, v);
  return response;
}

export const config = { matcher: ["/((?!_next/|favicon|icon).*)"] };
