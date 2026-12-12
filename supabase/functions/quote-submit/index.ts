import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "@supabase/supabase-js";
import { turnstileOk, withCors } from "../_shared/http.ts";

/**
 * quote-submit — the only way to send a quote request from the website.
 * Checks a Cloudflare Turnstile token, then inserts the row with the service role.
 * Direct browser inserts into public.quote_requests are revoked (supabase/fixes/2026-12-turnstile.sql).
 * The size limits (CHECK constraints) and the hourly and daily caps (trigger) still apply to this insert.
 *
 * Secret (supabase secrets set ...): TURNSTILE_SECRET_KEY. Provided automatically: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.
 * The visitor's address is deliberately NOT sent to Cloudflare for the check.
 */

const cors = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const VISITOR_ID_RE = /^s_[a-z0-9]{6,32}$/;

Deno.serve(withCors(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const secret = Deno.env.get("TURNSTILE_SECRET_KEY");
  if (!secret) {
    console.error("quote-submit: TURNSTILE_SECRET_KEY is not set");
    return json({ error: "The form is not available right now. Please try again later." }, 503);
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return json({ error: "Invalid request" }, 400);
  if (JSON.stringify(body).length > 20_000) return json({ error: "Request too large" }, 413);

  const token = typeof body.token === "string" ? body.token.slice(0, 2048) : "";
  if (!token || !(await turnstileOk(token, secret))) {
    return json({ error: "Please complete the check above the send button and try again." }, 400);
  }

  const row: Record<string, string> = {
    name: text(body.name, 120),
    email: text(body.email, 254),
    service: text(body.service, 60),
    backend: text(body.backend, 60),
    budget: text(body.budget, 60),
    timeline: text(body.timeline, 60),
    project_link: text(body.project_link, 500),
    project_details: text(body.project_details, 5000),
  };
  if (typeof body.visitor_id === "string" && VISITOR_ID_RE.test(body.visitor_id)) row.visitor_id = body.visitor_id;

  const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
  const { error } = await db.from("quote_requests").insert([row]);
  if (error) {
    // The cap trigger raises a message written for visitors; anything else stays in the log.
    if (/too many enquiries/i.test(error.message)) return json({ error: error.message }, 429);
    console.error("quote-submit insert", error.message);
    return json({ error: "Something went wrong. Please check the fields and try again." }, 400);
  }
  return json({ success: true });
}));
