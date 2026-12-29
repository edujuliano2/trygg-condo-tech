import type { FieldErrors } from "@/lib/validation/helpers";

/**
 * Erros de aplicação e mapeamento de erros do Supabase/Postgres/Auth.
 *
 * Nenhuma mensagem interna, stack trace ou mensagem crua do banco deve ser
 * exibida ao usuário; detalhes vão para logs/Sentry (plano §9).
 */

export type AppErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHENTICATED"
  | "INVALID_CREDENTIALS"
  | "EMAIL_NOT_CONFIRMED"
  | "SIGNUP_EMAIL_EXISTS"
  | "SIGNUP_FAILED"
  | "WEAK_PASSWORD"
  | "EMAIL_SEND_FAILED"
  | "TOKEN_INVALID"
  | "RATE_LIMITED"
  | "ROLE_DENIED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "DOCUMENT_NOT_FOUND"
  | "DOCUMENT_NOT_INDEXABLE"
  | "FILE_TYPE_NOT_ALLOWED"
  | "FILE_TOO_LARGE"
  | "FILE_CONTENT_MISMATCH"
  | "STORAGE_QUOTA_EXCEEDED"
  | "STORAGE_UNAVAILABLE"
  | "UPLOAD_CONFIRMATION_FAILED"
  | "CONFLICT"
  | "NO_ORGANIZATION"
  | "CONVERSATION_NOT_FOUND"
  | "AI_NOT_CONFIGURED"
  | "AI_NO_INDEXED_DOCUMENTS"
  | "AI_USAGE_LIMIT_EXCEEDED"
  | "AI_PROVIDER_UNAVAILABLE"
  | "SERVICE_UNAVAILABLE"
  | "UNKNOWN";

export const ERROR_MESSAGES = {
  GENERIC: "Não foi possível concluir agora. Tente novamente em instantes.",
  INVALID_CREDENTIALS: "E-mail ou senha inválidos.",
  EMAIL_NOT_CONFIRMED:
    "É necessário confirmar seu e-mail antes de entrar. Verifique sua caixa de entrada.",
  SIGNUP_EMAIL_EXISTS:
    "Não foi possível concluir o cadastro com este e-mail. Se já existir uma conta, use Entrar ou Recuperar senha.",
  SIGNUP_FAILED: "Não foi possível concluir o cadastro. Tente novamente.",
  WEAK_PASSWORD: "A senha não atende à política de segurança.",
  EMAIL_SEND_FAILED: "Não foi possível enviar o e-mail agora. Tente novamente em instantes.",
  PASSWORD_RECOVERY_GENERIC:
    "Se o e-mail estiver cadastrado, enviaremos instruções para redefinir a senha.",
  TOKEN_INVALID: "O link de recuperação é inválido ou expirou. Solicite um novo link.",
  RATE_LIMITED: "Muitas tentativas. Aguarde alguns instantes e tente novamente.",
  ROLE_DENIED: "Você não tem permissão para esta operação.",
  NOT_FOUND: "Condomínio não encontrado.",
  DOCUMENT_NOT_FOUND: "Documento não encontrado.",
  DOCUMENT_NOT_INDEXABLE: "Este formato de arquivo não é indexado pelo assistente.",
  FILE_TYPE_NOT_ALLOWED:
    "Formato de arquivo não permitido. Envie PDF, DOCX, XLSX, PPTX, TXT, PNG ou JPG/JPEG.",
  FILE_TOO_LARGE: "O arquivo excede o tamanho máximo permitido de 20 MB.",
  FILE_CONTENT_MISMATCH: "O conteúdo do arquivo não corresponde ao formato informado.",
  STORAGE_QUOTA_EXCEEDED: "Limite de armazenamento da organização (5 GB) atingido.",
  STORAGE_UNAVAILABLE:
    "O armazenamento de arquivos está indisponível no momento. Tente novamente em instantes.",
  UPLOAD_CONFIRMATION_FAILED: "Não foi possível confirmar o envio do arquivo. Tente novamente.",
  CONFLICT: "Registro duplicado.",
  UNAUTHENTICATED: "Sua sessão expirou. Entre novamente.",
  NO_ORGANIZATION: "Não foi possível carregar sua organização. Entre novamente.",
  INVALID_EMAIL: "Informe um e-mail válido.",
  CONVERSATION_NOT_FOUND: "Conversa não encontrada.",
  AI_NOT_CONFIGURED: "O assistente de IA não está configurado neste ambiente.",
  AI_NO_INDEXED_DOCUMENTS:
    "Este condomínio ainda não possui documentos indexados. Envie documentos em PDF, DOCX ou TXT e aguarde a indexação.",
  AI_USAGE_LIMIT_EXCEEDED: "Limite de perguntas atingido. Tente novamente mais tarde.",
  AI_PROVIDER_UNAVAILABLE:
    "O assistente de IA está temporariamente indisponível. Sua pergunta foi mantida; tente novamente em instantes.",
} as const;

export type ActionFieldErrors = FieldErrors;

export interface ActionState {
  ok: boolean;
  /** Mensagem de sucesso ou informação neutra (ex.: recuperação de senha). */
  message?: string;
  /** Mensagem genérica de erro do formulário (sem detalhes internos). */
  formError?: string;
  fieldErrors?: ActionFieldErrors;
}

export const INITIAL_ACTION_STATE: ActionState = { ok: false };

interface AppErrorOptions {
  userMessage?: string;
  status?: number;
  fieldErrors?: ActionFieldErrors;
  cause?: unknown;
  internalMessage?: string;
}

const DEFAULT_STATUS: Record<AppErrorCode, number> = {
  VALIDATION_ERROR: 400,
  UNAUTHENTICATED: 401,
  INVALID_CREDENTIALS: 401,
  EMAIL_NOT_CONFIRMED: 403,
  SIGNUP_EMAIL_EXISTS: 409,
  SIGNUP_FAILED: 500,
  WEAK_PASSWORD: 400,
  EMAIL_SEND_FAILED: 503,
  TOKEN_INVALID: 400,
  RATE_LIMITED: 429,
  ROLE_DENIED: 403,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  DOCUMENT_NOT_FOUND: 404,
  DOCUMENT_NOT_INDEXABLE: 400,
  FILE_TYPE_NOT_ALLOWED: 400,
  FILE_TOO_LARGE: 400,
  FILE_CONTENT_MISMATCH: 400,
  STORAGE_QUOTA_EXCEEDED: 400,
  STORAGE_UNAVAILABLE: 503,
  UPLOAD_CONFIRMATION_FAILED: 400,
  CONFLICT: 409,
  NO_ORGANIZATION: 500,
  CONVERSATION_NOT_FOUND: 404,
  AI_NOT_CONFIGURED: 503,
  AI_NO_INDEXED_DOCUMENTS: 400,
  AI_USAGE_LIMIT_EXCEEDED: 429,
  AI_PROVIDER_UNAVAILABLE: 503,
  SERVICE_UNAVAILABLE: 503,
  UNKNOWN: 500,
};

const DEFAULT_USER_MESSAGE: Record<AppErrorCode, string> = {
  VALIDATION_ERROR: "Dados inválidos. Verifique os campos e tente novamente.",
  UNAUTHENTICATED: ERROR_MESSAGES.UNAUTHENTICATED,
  INVALID_CREDENTIALS: ERROR_MESSAGES.INVALID_CREDENTIALS,
  EMAIL_NOT_CONFIRMED: ERROR_MESSAGES.EMAIL_NOT_CONFIRMED,
  SIGNUP_EMAIL_EXISTS: ERROR_MESSAGES.SIGNUP_EMAIL_EXISTS,
  SIGNUP_FAILED: ERROR_MESSAGES.SIGNUP_FAILED,
  WEAK_PASSWORD: ERROR_MESSAGES.WEAK_PASSWORD,
  EMAIL_SEND_FAILED: ERROR_MESSAGES.EMAIL_SEND_FAILED,
  TOKEN_INVALID: ERROR_MESSAGES.TOKEN_INVALID,
  RATE_LIMITED: ERROR_MESSAGES.RATE_LIMITED,
  ROLE_DENIED: ERROR_MESSAGES.ROLE_DENIED,
  FORBIDDEN: ERROR_MESSAGES.ROLE_DENIED,
  NOT_FOUND: ERROR_MESSAGES.NOT_FOUND,
  DOCUMENT_NOT_FOUND: ERROR_MESSAGES.DOCUMENT_NOT_FOUND,
  DOCUMENT_NOT_INDEXABLE: ERROR_MESSAGES.DOCUMENT_NOT_INDEXABLE,
  FILE_TYPE_NOT_ALLOWED: ERROR_MESSAGES.FILE_TYPE_NOT_ALLOWED,
  FILE_TOO_LARGE: ERROR_MESSAGES.FILE_TOO_LARGE,
  FILE_CONTENT_MISMATCH: ERROR_MESSAGES.FILE_CONTENT_MISMATCH,
  STORAGE_QUOTA_EXCEEDED: ERROR_MESSAGES.STORAGE_QUOTA_EXCEEDED,
  STORAGE_UNAVAILABLE: ERROR_MESSAGES.STORAGE_UNAVAILABLE,
  UPLOAD_CONFIRMATION_FAILED: ERROR_MESSAGES.UPLOAD_CONFIRMATION_FAILED,
  CONFLICT: ERROR_MESSAGES.CONFLICT,
  NO_ORGANIZATION: ERROR_MESSAGES.NO_ORGANIZATION,
  CONVERSATION_NOT_FOUND: ERROR_MESSAGES.CONVERSATION_NOT_FOUND,
  AI_NOT_CONFIGURED: ERROR_MESSAGES.AI_NOT_CONFIGURED,
  AI_NO_INDEXED_DOCUMENTS: ERROR_MESSAGES.AI_NO_INDEXED_DOCUMENTS,
  AI_USAGE_LIMIT_EXCEEDED: ERROR_MESSAGES.AI_USAGE_LIMIT_EXCEEDED,
  AI_PROVIDER_UNAVAILABLE: ERROR_MESSAGES.AI_PROVIDER_UNAVAILABLE,
  SERVICE_UNAVAILABLE: ERROR_MESSAGES.GENERIC,
  UNKNOWN: ERROR_MESSAGES.GENERIC,
};

export class AppError extends Error {
  readonly code: AppErrorCode;
  readonly userMessage: string;
  readonly status: number;
  readonly fieldErrors?: ActionFieldErrors;

  constructor(code: AppErrorCode, options: AppErrorOptions = {}) {
    super(options.internalMessage ?? code, { cause: options.cause });
    this.name = "AppError";
    this.code = code;
    this.userMessage = options.userMessage ?? DEFAULT_USER_MESSAGE[code];
    this.status = options.status ?? DEFAULT_STATUS[code];
    this.fieldErrors = options.fieldErrors;
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

export function toActionState(error: AppError): ActionState {
  return {
    ok: false,
    formError: error.userMessage,
    fieldErrors: error.fieldErrors,
  };
}

export interface SupabaseLikeError {
  message?: string;
  code?: string;
  status?: number;
  name?: string;
}

function isNetworkFailure(error: SupabaseLikeError): boolean {
  const name = (error.name ?? "").toLowerCase();
  const code = (error.code ?? "").toLowerCase();
  const message = (error.message ?? "").toLowerCase();

  if (name === "aborterror" || name === "timeouterror" || name === "authretryablefetcherror") {
    return true;
  }

  if (code === "econnrefused" || code === "enotfound" || code === "etimedout") {
    return true;
  }

  return (
    message.includes("fetch failed") ||
    message.includes("failed to fetch") ||
    message.includes("network") ||
    message.includes("timeout") ||
    message.includes("timed out") ||
    message.includes("aborted") ||
    message.includes("econnrefused")
  );
}

export type AuthErrorContext =
  | "generic"
  | "signup"
  | "login"
  | "password_recovery"
  | "password_reset"
  | "password_change"
  | "email_change";

/**
 * Mapeia erros do Supabase Auth para AppError com mensagem segura em pt-BR.
 */
export function mapAuthError(
  error: SupabaseLikeError | null | undefined,
  context: AuthErrorContext = "generic",
): AppError {
  if (!error) {
    return new AppError("UNKNOWN");
  }

  const code = (error.code ?? "").toLowerCase();
  const message = (error.message ?? "").toLowerCase();
  const status = error.status ?? 0;

  if (isNetworkFailure(error) || status === 408 || status === 504) {
    if (context === "password_recovery") {
      return new AppError("EMAIL_SEND_FAILED", { cause: error });
    }

    return new AppError("SERVICE_UNAVAILABLE", { cause: error });
  }

  if (status === 429 || code.includes("rate_limit") || code.includes("too_many")) {
    if (context === "password_recovery") {
      return new AppError("EMAIL_SEND_FAILED", { cause: error });
    }

    return new AppError("RATE_LIMITED", { cause: error });
  }

  if (context === "signup") {
    if (
      code === "user_already_exists" ||
      code === "email_exists" ||
      message.includes("already registered") ||
      message.includes("already exists")
    ) {
      return new AppError("SIGNUP_EMAIL_EXISTS", { cause: error });
    }

    if (code === "weak_password" || message.includes("password")) {
      return new AppError("WEAK_PASSWORD", {
        userMessage: ERROR_MESSAGES.WEAK_PASSWORD,
        fieldErrors: { password: [ERROR_MESSAGES.WEAK_PASSWORD] },
        cause: error,
      });
    }

    if (
      code === "email_address_invalid" ||
      code === "validation_failed" ||
      message.includes("invalid email") ||
      message.includes("unable to validate email")
    ) {
      return new AppError("VALIDATION_ERROR", {
        fieldErrors: { email: [ERROR_MESSAGES.INVALID_EMAIL] },
        cause: error,
      });
    }

    if (
      code === "unexpected_failure" ||
      status >= 500 ||
      message.includes("database error saving new user") ||
      message.includes("database error")
    ) {
      return new AppError("SIGNUP_FAILED", { cause: error });
    }

    return new AppError("SIGNUP_FAILED", { cause: error });
  }

  if (context === "login") {
    if (code === "email_not_confirmed" || message.includes("email not confirmed")) {
      return new AppError("EMAIL_NOT_CONFIRMED", { cause: error });
    }

    if (
      code === "invalid_credentials" ||
      code === "invalid_grant" ||
      code === "invalid_login_credentials" ||
      status === 400
    ) {
      return new AppError("INVALID_CREDENTIALS", { cause: error });
    }

    if (status >= 500) {
      return new AppError("SERVICE_UNAVAILABLE", { cause: error });
    }

    return new AppError("INVALID_CREDENTIALS", { cause: error });
  }

  if (context === "password_recovery") {
    return new AppError("EMAIL_SEND_FAILED", { cause: error });
  }

  if (context === "password_reset") {
    if (
      code === "otp_expired" ||
      code === "bad_code_verifier" ||
      code === "flow_state_not_found" ||
      code === "session_not_found" ||
      code === "invalid_grant" ||
      status === 401 ||
      status === 403
    ) {
      return new AppError("TOKEN_INVALID", { cause: error });
    }

    if (code === "same_password" || message.includes("same password")) {
      return new AppError("VALIDATION_ERROR", {
        userMessage: "A nova senha deve ser diferente da senha atual.",
        fieldErrors: { password: ["A nova senha deve ser diferente da senha atual."] },
        cause: error,
      });
    }

    if (code === "weak_password" || message.includes("password")) {
      return new AppError("WEAK_PASSWORD", {
        userMessage: ERROR_MESSAGES.WEAK_PASSWORD,
        fieldErrors: { password: [ERROR_MESSAGES.WEAK_PASSWORD] },
        cause: error,
      });
    }

    if (status >= 500) {
      return new AppError("SERVICE_UNAVAILABLE", { cause: error });
    }

    return new AppError("UNKNOWN", { cause: error });
  }

  if (context === "password_change") {
    if (code === "same_password" || message.includes("same password")) {
      return new AppError("VALIDATION_ERROR", {
        userMessage: "A nova senha deve ser diferente da senha atual.",
        fieldErrors: { newPassword: ["A nova senha deve ser diferente da senha atual."] },
        cause: error,
      });
    }

    if (code === "weak_password" || message.includes("password")) {
      return new AppError("WEAK_PASSWORD", {
        userMessage: ERROR_MESSAGES.WEAK_PASSWORD,
        fieldErrors: { newPassword: [ERROR_MESSAGES.WEAK_PASSWORD] },
        cause: error,
      });
    }

    if (status === 401) {
      return new AppError("UNAUTHENTICATED", { cause: error });
    }

    if (status >= 500) {
      return new AppError("SERVICE_UNAVAILABLE", { cause: error });
    }

    return new AppError("UNKNOWN", { cause: error });
  }

  if (context === "email_change") {
    if (
      code === "email_exists" ||
      code === "user_already_exists" ||
      message.includes("already registered") ||
      message.includes("already exists")
    ) {
      return new AppError("VALIDATION_ERROR", {
        userMessage: "Não foi possível usar este e-mail.",
        fieldErrors: { newEmail: ["Não foi possível usar este e-mail."] },
        cause: error,
      });
    }

    if (
      code === "email_address_invalid" ||
      code === "validation_failed" ||
      message.includes("invalid email") ||
      message.includes("unable to validate email")
    ) {
      return new AppError("VALIDATION_ERROR", {
        fieldErrors: { newEmail: [ERROR_MESSAGES.INVALID_EMAIL] },
        cause: error,
      });
    }

    if (status === 401) {
      return new AppError("UNAUTHENTICATED", { cause: error });
    }

    if (status >= 500) {
      return new AppError("SERVICE_UNAVAILABLE", { cause: error });
    }

    return new AppError("UNKNOWN", { cause: error });
  }

  if (status >= 500) {
    return new AppError("SERVICE_UNAVAILABLE", { cause: error });
  }

  return new AppError("UNKNOWN", { cause: error });
}

/**
 * Mapeia erros Postgres/PostgREST (códigos SQLSTATE) para AppError.
 */
export function mapDatabaseError(
  error: SupabaseLikeError | null | undefined,
  context: "generic" | "signup" = "generic",
): AppError {
  if (!error) {
    return new AppError("UNKNOWN");
  }

  const code = error.code ?? "";
  const message = (error.message ?? "").toLowerCase();

  if (code === "23505" || message.includes("duplicate key")) {
    return new AppError("CONFLICT", { cause: error });
  }

  if (
    code === "42501" ||
    message.includes("permission denied") ||
    message.includes("row-level security")
  ) {
    return new AppError("FORBIDDEN", { cause: error });
  }

  if (code === "23514" || code === "23503" || code === "23502") {
    return new AppError("VALIDATION_ERROR", { cause: error });
  }

  if (message.includes("storage_quota_exceeded")) {
    return new AppError("STORAGE_QUOTA_EXCEEDED", { cause: error });
  }

  if (message.includes("database error") || code === "p0001") {
    if (context === "signup") {
      return new AppError("SIGNUP_FAILED", { cause: error });
    }

    return new AppError("UNKNOWN", { cause: error });
  }

  if (isNetworkFailure(error)) {
    return new AppError("SERVICE_UNAVAILABLE", { cause: error });
  }

  return new AppError("UNKNOWN", { cause: error });
}

/**
 * Converte qualquer erro em AppError (preserva AppError existente).
 */
export function toAppError(error: unknown, context: "generic" | "signup" = "generic"): AppError {
  if (isAppError(error)) {
    return error;
  }

  if (error && typeof error === "object") {
    const candidate = error as SupabaseLikeError;
    const code = candidate.code ?? "";

    if (
      code === "23505" ||
      code === "42501" ||
      code === "23514" ||
      code === "23503" ||
      code === "23502" ||
      code === "p0001"
    ) {
      return mapDatabaseError(candidate, context);
    }

    if (candidate.message || candidate.status || candidate.name) {
      return mapAuthError(candidate, context === "signup" ? "signup" : "generic");
    }
  }

  return new AppError("UNKNOWN", { cause: error });
}

/**
 * Mensagem de erro amigável para exibição; nunca expõe detalhes internos.
 */
export function getSafeErrorMessage(error: unknown): string {
  return toAppError(error).userMessage;
}
