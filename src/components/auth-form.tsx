"use client";

import Link from "next/link";
import { useActionState, useState, useTransition, type FormEvent } from "react";
import { usePathname } from "next/navigation";

import { normalizeAccountType } from "@/lib/account";
import { AUTH_UNAVAILABLE, INVALID_LOGIN } from "@/lib/auth-errors";
import { passwordMeetsPolicy, WEAK_PASSWORD } from "@/lib/password-policy";
import type { AccountType } from "@/lib/types";
import { PasswordInput } from "@/components/password-input";
import { PasswordRequirements } from "@/components/password-requirements";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Panel } from "@/components/ui/panel";
import type { Dict } from "@/lib/i18n/index";

type AuthStrings = Pick<
  Dict["auth"],
  | "formWelcomeBack"
  | "formStartWorkspace"
  | "formStartCoupleEvent"
  | "formLoginTitle"
  | "formCreatePhotographerTitle"
  | "formCreateCoupleTitle"
  | "formYourName"
  | "formFullName"
  | "formNamePlaceholderCouple"
  | "formNamePlaceholderPhotographer"
  | "formEmail"
  | "formEmailPlaceholder"
  | "formPassword"
  | "passwordShow"
  | "passwordHide"
  | "formPasswordPlaceholder"
  | "formPasswordRule"
  | "formAuthUnavailable"
  | "formInvalidLogin"
  | "passwordRules"
  | "formForgotPassword"
  | "formLoginBtn"
  | "formCreateAccountBtn"
  | "formCreateCoupleAccountBtn"
  | "formWorking"
>;

// Inline fallback strings (English) — used when no strings prop is passed
const EN_STRINGS: AuthStrings = {
  formWelcomeBack: "Welcome back",
  formStartWorkspace: "Start your workspace",
  formStartCoupleEvent: "Start your one-time event",
  formLoginTitle: "Login to your account",
  formCreatePhotographerTitle: "Create photographer account",
  formCreateCoupleTitle: "Create your wedding event account",
  formYourName: "Your name",
  formFullName: "Full name",
  formNamePlaceholderCouple: "Amina & Ajdin",
  formNamePlaceholderPhotographer: "Studio or personal name",
  formEmail: "Email",
  formEmailPlaceholder: "you@example.com",
  formPassword: "Password",
  passwordShow: "Show",
  passwordHide: "Hide",
  formPasswordPlaceholder: "At least 8 characters",
  formAuthUnavailable: "Sign-in is not responding right now. Wait a minute and try again; your password is fine.",
  formInvalidLogin: "Wrong email or password.",
  formPasswordRule:
    "At least 8 characters, with an upper and a lower case letter, a number, and one symbol (e.g. ! ? # @).",
  passwordRules: {
    length: "At least 8 characters",
    upper: "One upper case letter",
    lower: "One lower case letter",
    digit: "One number",
    symbol: "One symbol, e.g. ! ? # @",
  },
  formForgotPassword: "Forgot password?",
  formLoginBtn: "Login",
  formCreateAccountBtn: "Create account",
  formCreateCoupleAccountBtn: "Create event account",
  formWorking: "Working…",
};

function extractLocaleFromPath(pathname: string) {
  return pathname.startsWith("/bs") ? "bs" : "en";
}

export function AuthForm({
  action,
  mode,
  intent = "photographer",
  plan = "solo",
  defaultEmail,
  fromOffer = false,
  strings,
}: {
  action: (
    state: { error?: string } | undefined | void,
    formData: FormData,
  ) => Promise<{ error?: string } | void>;
  mode: "login" | "signup";
  intent?: AccountType;
  plan?: "solo" | "pro";
  /** Filled in when the person arrives from a discount email. */
  defaultEmail?: string;
  /** Came through a discount email's link: the new account opens on Plaćanje. */
  fromOffer?: boolean;
  strings?: Partial<AuthStrings>;
}) {
  const pathname = usePathname();
  const locale = extractLocaleFromPath(pathname);

  const [state, formAction, isPending] = useActionState(action, undefined);
  const [, startTransition] = useTransition();
  const [password, setPassword] = useState("");
  const resolvedIntent = normalizeAccountType(intent);
  const isSignup = mode === "signup";
  const isCoupleSignup = isSignup && resolvedIntent === "couple";
  // Login must accept whatever password the account already has; only a new
  // one has to meet the rule.
  const canSubmit = !isSignup || passwordMeetsPolicy(password);

  // Dispatched by hand rather than through <form action>. With a function in
  // `action`, React resets the form once the action returns — including when it
  // returns an error — so a mistyped password wiped the name and email the
  // person had just entered. Submitting this way leaves the fields alone.
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  const s: AuthStrings = { ...EN_STRINGS, ...strings };

  const forgotHref = `/${locale}/forgot-password`;

  return (
    <Panel className="w-full max-w-md">
      {/* `action` stays for the moment before hydration: without it, a submit that
          lands before JavaScript loads would fall back to a GET and put the
          password in the URL. Once hydrated, onSubmit prevents that path and
          React skips the action (and with it, the reset). */}
      <form action={formAction} onSubmit={handleSubmit} className="space-y-5">
        {mode === "signup" ? <input type="hidden" name="intent" value={resolvedIntent} /> : null}
        {mode === "signup" ? <input type="hidden" name="plan" value={plan} /> : null}
        {mode === "signup" ? <input type="hidden" name="locale" value={locale} /> : null}
        {mode === "signup" && fromOffer ? <input type="hidden" name="offer" value="1" /> : null}
        <div>
          {/* h2: the page around the form owns the one h1. */}
          <h2 className="title text-ink">
            {mode === "login"
              ? s.formLoginTitle
              : isCoupleSignup
                ? s.formCreateCoupleTitle
                : s.formCreatePhotographerTitle}
          </h2>
        </div>

        {mode === "signup" ? (
          <Input
            label={isCoupleSignup ? s.formYourName : s.formFullName}
            name="fullName"
            placeholder={
              isCoupleSignup ? s.formNamePlaceholderCouple : s.formNamePlaceholderPhotographer
            }
            required
          />
        ) : null}
        <Input
          label={s.formEmail}
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder={s.formEmailPlaceholder}
          defaultValue={defaultEmail}
          required
        />
        <PasswordInput
          label={s.formPassword}
          showLabel={s.passwordShow}
          hideLabel={s.passwordHide}
          name="password"
          placeholder={s.formPasswordPlaceholder}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          aria-describedby={isSignup ? "password-requirements" : undefined}
          autoComplete={isSignup ? "new-password" : "current-password"}
          required
        >
          {isSignup ? (
            <PasswordRequirements id="password-requirements" password={password} labels={s.passwordRules} />
          ) : null}
        </PasswordInput>

        {mode === "login" ? (
          <div className="flex justify-end">
            <Link href={forgotHref} className="link inline-flex min-h-11 items-center text-sm">
              {s.formForgotPassword}
            </Link>
          </div>
        ) : null}

        {state?.error ? (
          <div role="alert" className="notice notice-error">
            {state.error === WEAK_PASSWORD
              ? s.formPasswordRule
              : state.error === AUTH_UNAVAILABLE
                ? s.formAuthUnavailable
                : state.error === INVALID_LOGIN
                  ? s.formInvalidLogin
                  : state.error}
          </div>
        ) : null}

        <Button type="submit" size="md" fullWidth disabled={isPending || !canSubmit} aria-busy={isPending}>
          {isPending
            ? s.formWorking
            : mode === "login"
              ? s.formLoginBtn
              : isCoupleSignup
                ? s.formCreateCoupleAccountBtn
                : s.formCreateAccountBtn}
        </Button>
      </form>
    </Panel>
  );
}
