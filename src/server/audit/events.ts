/**
 * Catálogo fechado de eventos de auditoria (plano §8.1 / ADR-006).
 * Não registrar senhas, tokens, códigos, links de e-mail ou e-mails em metadata.
 */
export const AUDIT_ACTIONS = {
  AUTH_SIGNUP: "auth.signup",
  AUTH_LOGIN: "auth.login",
  AUTH_LOGOUT: "auth.logout",
  AUTH_PASSWORD_RECOVERY_REQUESTED: "auth.password_recovery_requested",
  AUTH_PASSWORD_RESET_COMPLETED: "auth.password_reset_completed",
  AUTH_PASSWORD_CHANGED: "auth.password_changed",
  PROFILE_NAME_UPDATED: "profile.name_updated",
  PROFILE_EMAIL_CHANGE_REQUESTED: "profile.email_change_requested",
  PROFILE_EMAIL_CHANGED: "profile.email_changed",
  CONDOMINIUM_CREATED: "condominium.created",
  CONDOMINIUM_UPDATED: "condominium.updated",
  DOCUMENT_UPLOADED: "document.uploaded",
  DOCUMENT_REPLACED: "document.replaced",
  DOCUMENT_DELETED: "document.deleted",
  DOCUMENT_DOWNLOADED: "document.downloaded",
  SECURITY_ACCESS_DENIED: "security.access_denied",
  SECURITY_ROLE_DENIED: "security.role_denied",
} as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS];
