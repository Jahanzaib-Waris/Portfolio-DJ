// Run: deno test supabase/functions/_shared/http_test.ts
import { isAdmin, secretMatches, turnstileOk, withCors } from "./http.ts";

function assert(ok: boolean, what: string) {
  if (!ok) throw new Error(what);
}

Deno.test("request guards", async () => {
  assert(secretMatches("abc", "abc"), "equal secrets");
  for (const bad of ["abd", "ab", "abcd", "", null]) assert(!secretMatches(bad, "abc"), `wrong secret ${bad}`);
  assert(!secretMatches("", ""), "unset secret never matches");
  assert(isAdmin({ app_metadata: { role: "admin" } }), "admin");
  assert(!isAdmin({ app_metadata: {} }) && !isAdmin(null), "not admin");

  const handler = withCors(() => Promise.resolve(new Response("ok")));
  const allow = async (origin: string) =>
    (await handler(new Request("http://x", { headers: { Origin: origin } }))).headers.get("Access-Control-Allow-Origin");
  assert((await allow("https://jerry-dev-studio.web.app")) === "https://jerry-dev-studio.web.app", "own origin");
  assert((await allow("https://evil.example")) === null, "other origin");
});

Deno.test("turnstile check", async () => {
  const real = globalThis.fetch;
  try {
    let sent: URLSearchParams | undefined;
    globalThis.fetch = ((_u: unknown, init: RequestInit) => {
      sent = init.body as URLSearchParams;
      return Promise.resolve(new Response(JSON.stringify({ success: sent.get("response") === "good" })));
    }) as typeof fetch;
    assert(await turnstileOk("good", "s"), "valid token passes");
    assert(!(await turnstileOk("bad", "s")), "invalid token fails");
    assert(sent!.get("secret") === "s" && !sent!.has("remoteip"), "secret sent, no visitor address");
    globalThis.fetch = (() => Promise.resolve(new Response("x", { status: 500 }))) as typeof fetch;
    assert(!(await turnstileOk("good", "s")), "a Cloudflare error fails closed");
  } finally {
    globalThis.fetch = real;
  }
});
