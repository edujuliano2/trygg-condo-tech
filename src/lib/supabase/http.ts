export const SUPABASE_TIMEOUT_MS = 10_000;

/**
 * Wrapper de fetch para chamadas ao Supabase com timeout de 10 s (RNF-04/ER-07)
 * e sem cache de respostas autenticadas (`no-store`).
 */
export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const timeoutSignal = AbortSignal.timeout(SUPABASE_TIMEOUT_MS);
  const signal = init?.signal ? AbortSignal.any([init.signal, timeoutSignal]) : timeoutSignal;

  return fetch(input, { ...init, cache: "no-store", signal });
}
