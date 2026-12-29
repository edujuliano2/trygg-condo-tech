import * as Sentry from "@sentry/nextjs";

import { beforeBreadcrumb, beforeSend, beforeSendTransaction } from "@/lib/sentry-scrub";
import { getSentryTracesSampleRate, sentryDataCollection } from "@/lib/sentry-options";

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

if (dsn) {
  Sentry.init({
    dsn,
    dataCollection: sentryDataCollection,
    tracesSampleRate: getSentryTracesSampleRate(),
    beforeSend,
    beforeSendTransaction,
    beforeBreadcrumb,
    debug: false,
  });
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
