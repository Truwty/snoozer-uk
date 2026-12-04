/**
 * Combine the caller's cancellation with a bounded upstream timeout.
 * Caller cancellation remains authoritative; the timeout is only a ceiling.
 */
export function withAbortTimeout(
  callerSignal: AbortSignal | null | undefined,
  timeoutMs: number,
): AbortSignal {
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 120_000) {
    throw new RangeError("Invalid upstream timeout.");
  }
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  return callerSignal ? AbortSignal.any([callerSignal, timeoutSignal]) : timeoutSignal;
}
