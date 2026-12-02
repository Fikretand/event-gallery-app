import { describe, expect, it } from "vitest";

import { AUTH_UNAVAILABLE, INVALID_LOGIN, authErrorCode } from "@/lib/auth-errors";

describe("authErrorCode", () => {
  it("reads an outage as unavailable, never as '{}'", () => {
    expect(authErrorCode({ message: "{}", status: 504 })).toBe(AUTH_UNAVAILABLE);
    expect(authErrorCode({ message: "{}" })).toBe(AUTH_UNAVAILABLE);
    expect(authErrorCode({ message: "", status: undefined })).toBe(AUTH_UNAVAILABLE);
    expect(authErrorCode({ message: "fetch failed", status: 0, name: "AuthRetryableFetchError" })).toBe(AUTH_UNAVAILABLE);
    expect(authErrorCode({ message: "Internal error", status: 500 })).toBe(AUTH_UNAVAILABLE);
    expect(authErrorCode({ message: "timeout", code: "request_timeout", status: 400 })).toBe(AUTH_UNAVAILABLE);
  });

  it("translates a wrong password and passes other messages through", () => {
    expect(authErrorCode({ message: "Invalid login credentials", status: 400, code: "invalid_credentials" })).toBe(INVALID_LOGIN);
    expect(authErrorCode({ message: "Email not confirmed", status: 400 })).toBe("Email not confirmed");
  });
});
