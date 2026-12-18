"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Alert, Field, buttonClass } from "./ui";
import { SubmitButton } from "./client-ui";
import {
  adminLogin,
  candidateLogin,
  changePassword,
  requestPasswordReset,
  requestTeamAccess,
  setPasswordWithToken,
  setupOwner,
  type FormState,
} from "@/lib/auth/actions";

function Messages({ state }: { state: FormState }) {
  if (!state) return null;
  return (
    <>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.success && <Alert tone="success">{state.success}</Alert>}
    </>
  );
}

export function LoginForm({
  audience,
  next,
}: {
  audience: "candidate" | "admin";
  next?: string;
}) {
  const [state, action] = useActionState(
    audience === "admin" ? adminLogin : candidateLogin,
    null,
  );
  return (
    <form action={action} className="space-y-4">
      <Messages state={state} />
      <input type="hidden" name="next" value={next || ""} />
      <Field label="Email" htmlFor="email" required>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          required
          className="input"
          defaultValue={state?.values?.email}
        />
      </Field>
      <Field label="Password" htmlFor="password" required>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="input"
        />
      </Field>
      <div className="flex items-center justify-between gap-3 pt-1">
        <Link
          href={
            audience === "admin" ? "/admin/forgot-password" : "/forgot-password"
          }
          className="text-sm font-semibold text-brand-700 hover:underline"
        >
          Forgot password?
        </Link>
        <SubmitButton pendingText="Signing in…">Sign in</SubmitButton>
      </div>
    </form>
  );
}

export function ForgotForm({ audience }: { audience: "candidate" | "admin" }) {
  const [state, action] = useActionState(requestPasswordReset, null);
  return (
    <form action={action} className="space-y-4">
      <Messages state={state} />
      <input type="hidden" name="audience" value={audience} />
      <Field label="Email" htmlFor="email" required>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          className="input"
          defaultValue={state?.values?.email}
        />
      </Field>
      <div className="flex items-center justify-between gap-3 pt-1">
        <Link
          href={audience === "admin" ? "/admin/login" : "/login"}
          className="text-sm font-semibold text-brand-700 hover:underline"
        >
          Back to sign in
        </Link>
        <SubmitButton pendingText="Sending…">Send reset link</SubmitButton>
      </div>
    </form>
  );
}

export function SetPasswordForm({
  token,
  email,
}: {
  token: string;
  email: string;
}) {
  const [state, action] = useActionState(setPasswordWithToken, null);
  return (
    <form action={action} className="space-y-4">
      <Messages state={state} />
      <input type="hidden" name="token" value={token} />
      <input
        type="email"
        autoComplete="username"
        value={email}
        readOnly
        hidden
      />
      <Field
        label="New password"
        htmlFor="password"
        required
        error={state?.fieldErrors?.password}
        hint="At least 10 characters, with letters and numbers."
      >
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          className="input"
        />
      </Field>
      <Field
        label="Confirm password"
        htmlFor="confirm"
        required
        error={state?.fieldErrors?.confirm}
      >
        <input
          id="confirm"
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          className="input"
        />
      </Field>
      <SubmitButton className="w-full" pendingText="Saving…">
        Save password and continue
      </SubmitButton>
    </form>
  );
}

export function ChangePasswordForm({
  audience,
}: {
  audience: "candidate" | "admin";
}) {
  const [state, action] = useActionState(changePassword, null);
  return (
    <form action={action} className="space-y-4">
      <Messages state={state} />
      <input type="hidden" name="audience" value={audience} />
      <Field
        label="Current password"
        htmlFor="current"
        required
        error={state?.fieldErrors?.current}
      >
        <input
          id="current"
          name="current"
          type="password"
          autoComplete="current-password"
          required
          className="input"
        />
      </Field>
      <Field
        label="New password"
        htmlFor="new-password"
        required
        error={state?.fieldErrors?.password}
        hint="At least 10 characters, with letters and numbers."
      >
        <input
          id="new-password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          className="input"
        />
      </Field>
      <SubmitButton pendingText="Saving…">Change password</SubmitButton>
    </form>
  );
}

export function SetupForm({ setupKey }: { setupKey?: string }) {
  const [state, action] = useActionState(setupOwner, null);
  return (
    <form action={action} className="space-y-4">
      <Messages state={state} />
      {setupKey ? (
        <input type="hidden" name="setupToken" value={setupKey} />
      ) : (
        <Field
          label="Setup token"
          htmlFor="setupToken"
          required
          error={state?.fieldErrors?.setupToken}
          hint="The SETUP_TOKEN value from the .env.local file. It only works once."
        >
          <input
            id="setupToken"
            name="setupToken"
            type="text"
            required
            className="input font-mono"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
          />
        </Field>
      )}
      <Field
        label="Your name"
        htmlFor="name"
        required
        error={state?.fieldErrors?.name}
      >
        <input
          id="name"
          name="name"
          required
          className="input"
          autoComplete="name"
          defaultValue={state?.values?.name}
        />
      </Field>
      <Field
        label="Email"
        htmlFor="email"
        required
        error={state?.fieldErrors?.email}
      >
        <input
          id="email"
          name="email"
          type="email"
          required
          className="input"
          autoComplete="email"
          defaultValue={state?.values?.email}
        />
      </Field>
      <Field
        label="Password"
        htmlFor="password"
        required
        error={state?.fieldErrors?.password}
        hint="At least 10 characters, with letters and numbers."
      >
        <input
          id="password"
          name="password"
          type="password"
          required
          className="input"
          autoComplete="new-password"
        />
      </Field>
      <SubmitButton className="w-full" pendingText="Creating…">
        Create owner account
      </SubmitButton>
    </form>
  );
}

/** Team sign-up: the account waits for an Owner's approval, so on success the form gives way to what happens next. */
export function TeamSignupForm() {
  const [state, action] = useActionState(requestTeamAccess, null);
  if (state?.success) {
    return (
      <div className="space-y-5">
        <Alert tone="success" title="Request sent">
          An owner will review it. Once they approve it, sign in with this email
          and password.
        </Alert>
        <Link href="/admin/login" className={buttonClass("secondary")}>
          Back to sign in
        </Link>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-4">
      <Messages state={state} />
      <Field
        label="Your name"
        htmlFor="name"
        required
        error={state?.fieldErrors?.name}
      >
        <input
          id="name"
          name="name"
          required
          className="input"
          autoComplete="name"
          defaultValue={state?.values?.name}
        />
      </Field>
      <Field
        label="Work email"
        htmlFor="email"
        required
        error={state?.fieldErrors?.email}
      >
        <input
          id="email"
          name="email"
          type="email"
          inputMode="email"
          required
          className="input"
          autoComplete="email"
          defaultValue={state?.values?.email}
        />
      </Field>
      <Field
        label="Password"
        htmlFor="password"
        required
        error={state?.fieldErrors?.password}
        hint="At least 10 characters, with letters and numbers."
      >
        <input
          id="password"
          name="password"
          type="password"
          required
          className="input"
          autoComplete="new-password"
        />
      </Field>
      <Field
        label="Confirm password"
        htmlFor="confirm"
        required
        error={state?.fieldErrors?.confirm}
      >
        <input
          id="confirm"
          name="confirm"
          type="password"
          required
          className="input"
          autoComplete="new-password"
        />
      </Field>
      <SubmitButton className="w-full" pendingText="Sending…">
        Request access
      </SubmitButton>
    </form>
  );
}
