import { expect, test } from "@playwright/test";
import { normalizeSupabaseKey, normalizeSupabaseUrl, resolvePublicConfig } from "../src/lib/env";

const jwt = (role: string) => `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify({ role })).toString("base64url")}.assinatura`;

test("URL do Supabase colada de formas comuns pelo celular", async () => {
  const ok = "https://abcdefghijklmnop.supabase.co";
  for (const v of [ok, `${ok}/`, `${ok}/rest/v1/`, ` ${ok}\n`, `"${ok}"`, "abcdefghijklmnop.supabase.co", `NEXT_PUBLIC_SUPABASE_URL=${ok}`, "https://supabase.com/dashboard/project/abcdefghijklmnop/settings/api"])
    expect(normalizeSupabaseUrl(v), JSON.stringify(v)).toBe(ok);
  for (const v of [undefined, "", "minha url", "https://", "ftp://x.supabase.co"]) expect(normalizeSupabaseUrl(v), JSON.stringify(v)).toBeNull();
});

test("chaves: aceita anon/publishable, bloqueia a secreta", async () => {
  expect(normalizeSupabaseKey(` "${jwt("anon")}" `)).toEqual({ key: jwt("anon"), problem: null });
  expect(normalizeSupabaseKey("sb_publishable_abc123").problem).toBeNull();
  expect(normalizeSupabaseKey(jwt("service_role")).problem).toBe("service_key");
  expect(normalizeSupabaseKey("sb_secret_abc").problem).toBe("service_key");
  expect(normalizeSupabaseKey("abc").problem).toBe("invalid_key");
  expect(normalizeSupabaseKey(undefined).problem).toBe("missing_key");
  expect(resolvePublicConfig("x y", jwt("anon")).problem).toBe("invalid_url");
  expect(resolvePublicConfig(undefined, jwt("anon")).problem).toBe("missing_url");
});
