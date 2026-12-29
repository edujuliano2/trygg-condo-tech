import * as Sentry from "@sentry/nextjs";

import { describeError, logger } from "@/lib/logger";

export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./sentry.server.config");
  }

  if (process.env.NEXT_RUNTIME === "edge") {
    await import("./sentry.edge.config");
  }
}

interface RequestInfo {
  path: string;
  method: string;
  headers: Record<string, string | string[] | undefined>;
}

interface ErrorContext {
  routerKind: string;
  routePath: string;
  routeType: string;
}

/**
 * Registra erros de requisição do Next.js nos logs estruturados e no Sentry
 * (quando o DSN estiver configurado).
 */
export async function onRequestError(error: unknown, request: RequestInfo, context: ErrorContext) {
  logger.error("request.error", {
    route: context.routePath,
    action: `${request.method} ${context.routeType}`,
    ...describeError(error),
  });

  Sentry.captureRequestError(error, request, context);
}
