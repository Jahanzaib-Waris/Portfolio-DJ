// Run: deno test supabase/functions/_shared/http_test.ts
import { isAdmin, secretMatches, withCors } from "./http.ts";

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
