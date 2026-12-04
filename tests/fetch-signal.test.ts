import { describe, expect, it } from "vitest";
import { withAbortTimeout } from "../src/lib/fetch-signal";

describe("upstream timeout signals", () => {
  it("keeps a caller disconnect signal in the combined signal", () => {
    const caller = new AbortController();
    const reason = new Error("request cancelled by caller");
    const combined = withAbortTimeout(caller.signal, 8_000);

    expect(combined.aborted).toBe(false);
    caller.abort(reason);
    expect(combined.aborted).toBe(true);
    expect(combined.reason).toBe(reason);
  });

  it("creates a timeout signal when no caller signal is supplied", () => {
    const combined = withAbortTimeout(undefined, 8_000);
    expect(combined.aborted).toBe(false);
  });

  it("rejects unbounded or invalid timeout configuration", () => {
    expect(() => withAbortTimeout(undefined, 0)).toThrow(RangeError);
    expect(() => withAbortTimeout(undefined, 120_001)).toThrow(RangeError);
    expect(() => withAbortTimeout(undefined, Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });
});
