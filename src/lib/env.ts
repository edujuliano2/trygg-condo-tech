import { z } from "zod";

/**
 * Validação de variáveis de ambiente.
 *
 * Módulos separados por escopo (cliente x servidor): variáveis somente do
 * servidor nunca são lidas em código de cliente. A validação ocorre no
 * primeiro acesso a cada escopo e falha explicitamente, informando apenas os
 * nomes das variáveis inválidas (nunca os valores).
 */

const httpUrl = z
  .string()
  .trim()
  .url({ protocol: /^https?$/ });

const optionalUrl = z
  .string()
  .trim()
  .url({ protocol: /^https?$/ })
  .or(z.literal(""))
  .optional()
  .transform((value) => (value ? value : undefined));

const optionalTrimmedString = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value ? value : undefined));

const optionalPositiveInt = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.coerce.number().int().min(1).max(100000).optional(),
);

const optionalUnitInterval = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.coerce.number().min(0).max(1).optional(),
);

const clientEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: httpUrl,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().trim().min(1),
  NEXT_PUBLIC_SENTRY_DSN: optionalUrl,
});

const serverEnvSchema = clientEnvSchema.extend({
  // Opcional para permitir execução local sem service_role; o módulo de
  // auditoria degrada de forma controlada (falha registrada em log/Sentry).
  SUPABASE_SERVICE_ROLE_KEY: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? value : undefined)),
  APP_URL: httpUrl,
  SENTRY_DSN: optionalUrl,
  SENTRY_AUTH_TOKEN: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? value : undefined)),
  SENTRY_ORG: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? value : undefined)),
  SENTRY_PROJECT: z
    .string()
    .trim()
    .optional()
    .transform((value) => (value ? value : undefined)),
  // Incremento 3 — provedor de IA (OpenAI) e parâmetros (nomes apenas; segredos nunca no repositório)
  OPENAI_API_KEY: optionalTrimmedString,
  OPENAI_CHAT_MODEL: optionalTrimmedString,
  OPENAI_EMBEDDING_MODEL: optionalTrimmedString,
  // Incremento 6 — transcrição por voz (modelo e limites; defaults no código)
  OPENAI_TRANSCRIBE_MODEL: optionalTrimmedString,
  TRANSCRIPTION_USER_HOURLY_LIMIT: optionalPositiveInt,
  TRANSCRIPTION_ORG_MONTHLY_MINUTES: optionalPositiveInt,
  AI_USER_HOURLY_LIMIT: optionalPositiveInt,
  AI_ORG_MONTHLY_LIMIT: optionalPositiveInt,
  AI_RETRIEVAL_TOP_K: optionalPositiveInt,
  AI_RETRIEVAL_MIN_SIMILARITY: optionalUnitInterval,
  // Incremento 4 - limites de geração de comunicados (defaults no código)
  ANNOUNCEMENT_USER_HOURLY_LIMIT: optionalPositiveInt,
  ANNOUNCEMENT_ORG_MONTHLY_LIMIT: optionalPositiveInt,
  // Incremento 5 - limites de geração de atas (defaults no código)
  MINUTE_USER_HOURLY_LIMIT: optionalPositiveInt,
  MINUTE_ORG_MONTHLY_LIMIT: optionalPositiveInt,
});

export type ClientEnv = z.infer<typeof clientEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;
export type EnvSource = Record<string, string | undefined>;

function formatIssues(error: z.ZodError) {
  return error.issues
    .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
    .join("; ");
}

function parseWithSchema<T extends z.ZodType>(
  schema: T,
  source: EnvSource,
  scope: string,
): z.infer<T> {
  const result = schema.safeParse(source);

  if (!result.success) {
    throw new Error(`Variáveis de ambiente inválidas (${scope}): ${formatIssues(result.error)}`);
  }

  return result.data;
}

export function parseClientEnv(source: EnvSource): ClientEnv {
  return parseWithSchema(clientEnvSchema, source, "cliente");
}

export function parseServerEnv(source: EnvSource): ServerEnv {
  return parseWithSchema(serverEnvSchema, source, "servidor");
}

let cachedClientEnv: ClientEnv | null = null;
let cachedServerEnv: ServerEnv | null = null;

/**
 * Ambiente público (pode ser usado em Client Components).
 * Referências literais permitem o inlining pelo Next.js no bundle do cliente.
 */
export function getClientEnv(): ClientEnv {
  if (!cachedClientEnv) {
    cachedClientEnv = parseClientEnv({
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
    });
  }

  return cachedClientEnv;
}

/**
 * Ambiente de servidor. NUNCA importar em Client Components.
 */
export function getServerEnv(): ServerEnv {
  if (!cachedServerEnv) {
    cachedServerEnv = parseServerEnv({
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
      APP_URL: process.env.APP_URL,
      SENTRY_DSN: process.env.SENTRY_DSN,
      SENTRY_AUTH_TOKEN: process.env.SENTRY_AUTH_TOKEN,
      SENTRY_ORG: process.env.SENTRY_ORG,
      SENTRY_PROJECT: process.env.SENTRY_PROJECT,
      OPENAI_API_KEY: process.env.OPENAI_API_KEY,
      OPENAI_CHAT_MODEL: process.env.OPENAI_CHAT_MODEL,
      OPENAI_EMBEDDING_MODEL: process.env.OPENAI_EMBEDDING_MODEL,
      OPENAI_TRANSCRIBE_MODEL: process.env.OPENAI_TRANSCRIBE_MODEL,
      TRANSCRIPTION_USER_HOURLY_LIMIT: process.env.TRANSCRIPTION_USER_HOURLY_LIMIT,
      TRANSCRIPTION_ORG_MONTHLY_MINUTES: process.env.TRANSCRIPTION_ORG_MONTHLY_MINUTES,
      AI_USER_HOURLY_LIMIT: process.env.AI_USER_HOURLY_LIMIT,
      AI_ORG_MONTHLY_LIMIT: process.env.AI_ORG_MONTHLY_LIMIT,
      AI_RETRIEVAL_TOP_K: process.env.AI_RETRIEVAL_TOP_K,
      AI_RETRIEVAL_MIN_SIMILARITY: process.env.AI_RETRIEVAL_MIN_SIMILARITY,
      ANNOUNCEMENT_USER_HOURLY_LIMIT: process.env.ANNOUNCEMENT_USER_HOURLY_LIMIT,
      ANNOUNCEMENT_ORG_MONTHLY_LIMIT: process.env.ANNOUNCEMENT_ORG_MONTHLY_LIMIT,
      MINUTE_USER_HOURLY_LIMIT: process.env.MINUTE_USER_HOURLY_LIMIT,
      MINUTE_ORG_MONTHLY_LIMIT: process.env.MINUTE_ORG_MONTHLY_LIMIT,
    });
  }

  return cachedServerEnv;
}
