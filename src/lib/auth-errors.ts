/**
 * Supabase Auth errors turned into codes the forms translate, instead of
 * showing Supabase's English text — or nothing at all: when Auth times out
 * (free tier under load, 504 at the edge) the error carries an empty body and
 * the login form used to print "{}".
 *
 * Kept free of server-only imports so client forms can import the codes.
 */

/** Auth did not answer (timeout, 5xx, network): try again in a minute. */
export const AUTH_UNAVAILABLE = "AUTH_UNAVAILABLE";
/** Wrong email or password. */
export const INVALID_LOGIN = "INVALID_LOGIN";

type AuthErrorLike = { message?: string | null; status?: number | null; code?: string | null; name?: string | null };

/** True when the failure is Supabase being unreachable or overloaded, not the person's input. */
export function isAuthUnavailable(error: AuthErrorLike) {
  const status = typeof error.status === "number" ? error.status : null;
  if (status !== null && (status === 0 || status >= 500)) return true;
  if (error.name === "AuthRetryableFetchError") return true;
  if (error.code === "request_timeout") return true;
  const message = (error.message ?? "").trim();
  // A 504 from the edge has no JSON body; supabase-js then reports "{}" or nothing.
  return message === "" || message === "{}";
}

/** The code a form shows for this failure, or the original message when it is something else. */
export function authErrorCode(error: AuthErrorLike): string {
  if (isAuthUnavailable(error)) return AUTH_UNAVAILABLE;
  if (error.code === "invalid_credentials" || error.message === "Invalid login credentials") return INVALID_LOGIN;
  return error.message ?? AUTH_UNAVAILABLE;
}
