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

  it("trata variáveis opcionais de IA (defaults quando ausentes/vazias)", () => {
    const env = parseServerEnv({ ...validServerEnv, OPENAI_API_KEY: "", OPENAI_CHAT_MODEL: "" });

    expect(env.OPENAI_API_KEY).toBeUndefined();
    expect(env.OPENAI_CHAT_MODEL).toBeUndefined();
    expect(env.OPENAI_EMBEDDING_MODEL).toBeUndefined();
    expect(env.AI_USER_HOURLY_LIMIT).toBeUndefined();
    expect(env.AI_ORG_MONTHLY_LIMIT).toBeUndefined();
    expect(env.AI_RETRIEVAL_TOP_K).toBeUndefined();
    expect(env.AI_RETRIEVAL_MIN_SIMILARITY).toBeUndefined();
    expect(env.MINUTE_USER_HOURLY_LIMIT).toBeUndefined();
    expect(env.MINUTE_ORG_MONTHLY_LIMIT).toBeUndefined();
    expect(env.OPENAI_TRANSCRIBE_MODEL).toBeUndefined();
    expect(env.TRANSCRIPTION_USER_HOURLY_LIMIT).toBeUndefined();
    expect(env.TRANSCRIPTION_ORG_MONTHLY_MINUTES).toBeUndefined();
  });

  it("valida modelo e limites opcionais de transcrição (Incremento 6)", () => {
    const env = parseServerEnv({
      ...validServerEnv,
      OPENAI_TRANSCRIBE_MODEL: " gpt-4o-mini-transcribe ",
      TRANSCRIPTION_USER_HOURLY_LIMIT: "20",
      TRANSCRIPTION_ORG_MONTHLY_MINUTES: "300",
    });
    expect(env.OPENAI_TRANSCRIBE_MODEL).toBe("gpt-4o-mini-transcribe");
    expect(env.TRANSCRIPTION_USER_HOURLY_LIMIT).toBe(20);
    expect(env.TRANSCRIPTION_ORG_MONTHLY_MINUTES).toBe(300);
    expect(() =>
      parseServerEnv({ ...validServerEnv, TRANSCRIPTION_ORG_MONTHLY_MINUTES: "0" }),
    ).toThrow(/TRANSCRIPTION_ORG_MONTHLY_MINUTES/);
  });

  it("valida limites opcionais de geração de atas (MINUTE_*)", () => {
    const env = parseServerEnv({
      ...validServerEnv,
      MINUTE_USER_HOURLY_LIMIT: "5",
      MINUTE_ORG_MONTHLY_LIMIT: "50",
    });
    expect(env.MINUTE_USER_HOURLY_LIMIT).toBe(5);
    expect(env.MINUTE_ORG_MONTHLY_LIMIT).toBe(50);
    expect(() => parseServerEnv({ ...validServerEnv, MINUTE_USER_HOURLY_LIMIT: "0" })).toThrow(
      /MINUTE_USER_HOURLY_LIMIT/,
    );
  });

  it("valida e converte parâmetros numéricos de IA", () => {
    const env = parseServerEnv({
      ...validServerEnv,
      OPENAI_API_KEY: "placeholder-not-logged",
      OPENAI_CHAT_MODEL: " gpt-4o-mini ",
      AI_USER_HOURLY_LIMIT: "10",
      AI_ORG_MONTHLY_LIMIT: "100",
      AI_RETRIEVAL_TOP_K: "5",
      AI_RETRIEVAL_MIN_SIMILARITY: "0.4",
    });

    expect(env.OPENAI_API_KEY).toBe("placeholder-not-logged");
    expect(env.OPENAI_CHAT_MODEL).toBe("gpt-4o-mini");
    expect(env.AI_USER_HOURLY_LIMIT).toBe(10);
    expect(env.AI_ORG_MONTHLY_LIMIT).toBe(100);
    expect(env.AI_RETRIEVAL_TOP_K).toBe(5);
    expect(env.AI_RETRIEVAL_MIN_SIMILARITY).toBe(0.4);
  });

  it("rejeita parâmetros numéricos de IA fora dos limites", () => {
    expect(() => parseServerEnv({ ...validServerEnv, AI_USER_HOURLY_LIMIT: "0" })).toThrow(
      /AI_USER_HOURLY_LIMIT/,
    );
    expect(() => parseServerEnv({ ...validServerEnv, AI_RETRIEVAL_MIN_SIMILARITY: "1.5" })).toThrow(
      /AI_RETRIEVAL_MIN_SIMILARITY/,
    );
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
