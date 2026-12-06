import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { resendEmailConfigured, sendSnoozerEmail } from "./resend";

afterEach(() => vi.unstubAllEnvs());

describe("Snoozer Resend transactional transport", () => {
  it("fails closed without a server-side Resend key", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    const send = vi.fn();
    expect(resendEmailConfigured()).toBe(false);
    expect(await sendSnoozerEmail("person@example.com", "Test", "Body", undefined, send as never)).toBe(false);
    expect(send).not.toHaveBeenCalled();
  });

  it("sends through the verified Snoozer domain and sets support as Reply-To", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test_key_for_unit_tests_only_123");
    const send = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response(
      JSON.stringify({ id: "email_test_123" }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    ));
    expect(resendEmailConfigured()).toBe(true);
    expect(await sendSnoozerEmail("Person@Example.com", "Test subject", "Test body", "notice-test-1", send as never)).toBe(true);
    expect(send).toHaveBeenCalledTimes(1);
    const [url, init] = send.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({ Authorization: "Bearer re_test_key_for_unit_tests_only_123", "Idempotency-Key": "notice-test-1" });
    expect(JSON.parse(String(init.body))).toMatchObject({
      from: "Snoozer <no-reply@snoozer.uk>",
      to: ["person@example.com"],
      subject: "Test subject",
      text: "Test body",
      reply_to: "support@snoozer.uk",
    });
  });

  it("rejects invalid recipients and CR/LF header injection before making a request", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test_key_for_unit_tests_only_123");
    const send = vi.fn();
    expect(await sendSnoozerEmail("not-an-email", "Test", "Body", undefined, send as never)).toBe(false);
    expect(await sendSnoozerEmail("person@example.com", "Bad\r\nBcc: victim@example.com", "Body", undefined, send as never)).toBe(false);
    expect(send).not.toHaveBeenCalled();
  });

  it("returns false when Resend rejects the request or returns an invalid response", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test_key_for_unit_tests_only_123");
    const rejected = vi.fn(async () => new Response("rejected", { status: 403 }));
    const malformed = vi.fn(async () => new Response(JSON.stringify({ message: "missing id" }), { status: 200 }));
    expect(await sendSnoozerEmail("person@example.com", "Test", "Body", undefined, rejected as never)).toBe(false);
    expect(await sendSnoozerEmail("person@example.com", "Test", "Body", undefined, malformed as never)).toBe(false);
  });
});
