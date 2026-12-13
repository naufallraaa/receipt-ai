"use client";

import { useActionState } from "react";
import { googleLoginAction, type AuthFormState } from "@/app/(auth)/actions";

const INITIAL_STATE: AuthFormState = {
  status: "idle",
  message: null,
};

interface GoogleAuthButtonProps {
  nextPath?: string;
  label?: string;
}

export function GoogleAuthButton({
  nextPath,
  label = "Lanjutkan dengan Google",
}: GoogleAuthButtonProps) {
  const [state, formAction, isPending] = useActionState(
    googleLoginAction,
    INITIAL_STATE
  );

  return (
    <form action={formAction} className="space-y-2">
      {nextPath ? <input type="hidden" name="next" value={nextPath} /> : null}
      <button
        type="submit"
        disabled={isPending}
        className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-[6px] border border-control bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-60"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="h-4 w-4 shrink-0"
        >
          <path
            fill="#4285F4"
            d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3.02h3.88c2.27-2.09 3.54-5.17 3.54-8.89Z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.88-3.02c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.27v3.11A12 12 0 0 0 12 24Z"
          />
          <path
            fill="#FBBC05"
            d="M5.28 14.27a7.2 7.2 0 0 1 0-4.54V6.62H1.27a12 12 0 0 0 0 10.76l4.01-3.11Z"
          />
          <path
            fill="#EA4335"
            d="M12 4.78c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.62l4.01 3.11c.95-2.84 3.6-4.95 6.72-4.95Z"
          />
        </svg>
        <span>{isPending ? "Mengarahkan ke Google..." : label}</span>
      </button>

      {state.status === "error" && state.message ? (
        <p role="alert" className="text-xs text-danger-text">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
