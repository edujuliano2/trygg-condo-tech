import { describe, expect, it } from "vitest";

import { parseClientEnv, parseServerEnv } from "@/lib/env";

const validClientEnv = {
  NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key-placeholder",
  NEXT_PUBLIC_SENTRY_DSN: "",
};

const validServerEnv = {
  ...validClientEnv,
  SUPABASE_SERVICE_ROLE_KEY: "service-role-placeholder",
  APP_URL: "http://localhost:3000",
  SENTRY_DSN: "",
  SENTRY_AUTH_TOKEN: "",
  SENTRY_ORG: "",
  SENTRY_PROJECT: "",
};

describe("parseClientEnv", () => {
  it("valida e normaliza variáveis do cliente", () => {
    const env = parseClientEnv({
      NEXT_PUBLIC_SUPABASE_URL: "  https://example.supabase.co  ",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "  anon-key  ",
      NEXT_PUBLIC_SENTRY_DSN: "",
    });

    expect(env.NEXT_PUBLIC_SUPABASE_URL).toBe("https://example.supabase.co");
    expect(env.NEXT_PUBLIC_SUPABASE_ANON_KEY).toBe("anon-key");
    expect(env.NEXT_PUBLIC_SENTRY_DSN).toBeUndefined();
  });

  it("falha informando apenas o nome da variável, sem expor valores", () => {
    expect(() =>
      parseClientEnv({
        NEXT_PUBLIC_SUPABASE_URL: "not-a-url",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "secret-value-should-not-appear",
      }),
    ).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);

    try {
      parseClientEnv({
        NEXT_PUBLIC_SUPABASE_URL: "not-a-url",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "secret-value-should-not-appear",
      });
    } catch (error) {
      expect((error as Error).message).not.toContain("secret-value-should-not-appear");
    }
  });

  it("falha quando variável obrigatória está ausente", () => {
    expect(() =>
      parseClientEnv({
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
      }),
    ).toThrow(/NEXT_PUBLIC_SUPABASE_URL/);
  });
});

describe("parseServerEnv", () => {
  it("valida variáveis do servidor e converte opcionais vazios em undefined", () => {
    const env = parseServerEnv(validServerEnv);

    expect(env.SUPABASE_SERVICE_ROLE_KEY).toBe("service-role-placeholder");
    expect(env.APP_URL).toBe("http://localhost:3000");
    expect(env.SENTRY_AUTH_TOKEN).toBeUndefined();
    expect(env.SENTRY_ORG).toBeUndefined();
    expect(env.SENTRY_PROJECT).toBeUndefined();
  });

  it("permite service role key ausente para degradação controlada da auditoria", () => {
    const env = parseServerEnv({
      ...validServerEnv,
      SUPABASE_SERVICE_ROLE_KEY: "",
    });

    expect(env.SUPABASE_SERVICE_ROLE_KEY).toBeUndefined();
  });

  it("exige APP_URL válida no servidor", () => {
    expect(() =>
      parseServerEnv({
        ...validServerEnv,
        APP_URL: "localhost:3000",
      }),
    ).toThrow(/APP_URL/);

    expect(() =>
      parseServerEnv({
        ...validServerEnv,
        APP_URL: "ftp://example.com",
      }),
    ).toThrow(/APP_URL/);
  });
});
