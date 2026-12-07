// Small request guards shared by the Edge Functions.
const ALLOWED_ORIGINS = [
  "https://jerry-dev-studio.web.app",
  "https://jerry-dev-studio.firebaseapp.com",
  "http://localhost:5173",
];

/** Adds Access-Control-Allow-Origin only for the site's own origins. */
export const withCors = (handler: (req: Request) => Promise<Response>) => async (req: Request) => {
  const res = await handler(req);
  const origin = req.headers.get("Origin") ?? "";
  if (ALLOWED_ORIGINS.includes(origin)) res.headers.set("Access-Control-Allow-Origin", origin);
  res.headers.set("Vary", "Origin");
  return res;
};

/** Same rule as public.is_admin() in supabase/schema.sql. */
export const isAdmin = (user: { app_metadata?: Record<string, unknown> } | null) =>
  user?.app_metadata?.role === "admin";

/** Compares a shared secret without leaking where it first differs. */
export function secretMatches(given: string | null, expected: string | undefined): boolean {
  if (!expected || given === null) return false;
  const a = new TextEncoder().encode(given);
  const b = new TextEncoder().encode(expected);
  let diff = a.length ^ b.length;
  for (let i = 0; i < b.length; i++) diff |= (a[i] ?? 0) ^ b[i];
  return diff === 0;
}
