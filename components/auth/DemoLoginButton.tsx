"use client";

import { useActionState } from "react";
import { demoLoginAction, type AuthFormState } from "@/app/(auth)/actions";

const INITIAL_STATE: AuthFormState = {
  status: "idle",
  message: null,
};

interface DemoLoginButtonProps {
  variant?: "secondary" | "full";
}

export function DemoLoginButton({
  variant = "secondary",
}: DemoLoginButtonProps) {
  const [state, formAction, isPending] = useActionState(
    demoLoginAction,
    INITIAL_STATE
  );

  return (
    <form
      action={formAction}
      className={variant === "full" ? "w-full space-y-2" : "space-y-2"}
    >
      <button
        type="submit"
        disabled={isPending}
        className={`inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-[6px] border border-control bg-surface px-5 py-2.5 text-sm font-medium text-ink transition-colors duration-150 hover:bg-subtle disabled:cursor-not-allowed disabled:opacity-60 ${
          variant === "full" ? "w-full" : ""
        }`}
      >
        {isPending ? "Memproses akun demo..." : "Masuk Akun Demo"}
      </button>

      {state.status === "error" && state.message ? (
        <p role="alert" className="text-xs text-danger-text">
          {state.message}
        </p>
      ) : null}
    </form>
  );
}
