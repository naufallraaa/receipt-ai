"use client";

import Link from "next/link";
import { useActionState, useId, useState } from "react";
import type { AuthFormState } from "@/app/(auth)/actions";

interface AuthFormProps {
  mode: "login" | "register";
  action: (
    prevState: AuthFormState,
    formData: FormData
  ) => Promise<AuthFormState>;
  nextPath?: string;
  initialError?: string | null;
}

const INITIAL_STATE: AuthFormState = {
  status: "idle",
  message: null,
};

export function AuthForm({
  mode,
  action,
  nextPath,
  initialError = null,
}: AuthFormProps) {
  const [state, formAction, isPending] = useActionState(action, INITIAL_STATE);
  const [showPassword, setShowPassword] = useState(false);

  const emailId = useId();
  const passwordId = useId();
  const emailErrorId = useId();
  const passwordErrorId = useId();

  const isLogin = mode === "login";
  const bannerMessage = state.status !== "idle" ? state.message : initialError;
  const isSuccess = state.status === "success";

  return (
    <form action={formAction} noValidate className="space-y-5">
      {nextPath ? <input type="hidden" name="next" value={nextPath} /> : null}

      {bannerMessage ? (
        <div
          role={isSuccess ? "status" : "alert"}
          className={
            isSuccess
              ? "rounded-[6px] border border-money bg-money-tint px-4 py-3 text-sm text-[#14532D]"
              : "rounded-[6px] border border-danger-border bg-danger-bg px-4 py-3 text-sm text-danger-text"
          }
        >
          <p className="font-medium">
            {isSuccess ? "Konfirmasi" : "Gagal memproses"}
          </p>
          <p className="mt-0.5">{bannerMessage}</p>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <label
          htmlFor={emailId}
          className="block text-[13px] font-medium text-muted"
        >
          Alamat Email
        </label>
        <input
          id={emailId}
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="nama@email.com"
          aria-invalid={Boolean(state.fieldErrors?.email)}
          aria-describedby={state.fieldErrors?.email ? emailErrorId : undefined}
          className="min-h-[44px] w-full rounded-[6px] border border-control bg-surface px-3.5 py-2.5 text-base text-ink placeholder:text-muted/70"
        />
        {state.fieldErrors?.email ? (
          <p id={emailErrorId} className="text-sm text-danger-text">
            {state.fieldErrors.email}
          </p>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor={passwordId}
            className="block text-[13px] font-medium text-muted"
          >
            Kata Sandi
          </label>
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            className="inline-flex min-h-[44px] items-center px-2 text-[13px] font-medium text-money hover:text-money-hover"
          >
            {showPassword ? "Sembunyikan" : "Tampilkan"}
          </button>
        </div>
        <input
          id={passwordId}
          name="password"
          type={showPassword ? "text" : "password"}
          autoComplete={isLogin ? "current-password" : "new-password"}
          required
          minLength={isLogin ? 1 : 8}
          placeholder={isLogin ? "Masukkan kata sandi" : "Minimal 8 karakter"}
          aria-invalid={Boolean(state.fieldErrors?.password)}
          aria-describedby={
            state.fieldErrors?.password ? passwordErrorId : undefined
          }
          className="min-h-[44px] w-full rounded-[6px] border border-control bg-surface px-3.5 py-2.5 text-base text-ink placeholder:text-muted/70"
        />
        {state.fieldErrors?.password ? (
          <p id={passwordErrorId} className="text-sm text-danger-text">
            {state.fieldErrors.password}
          </p>
        ) : !isLogin ? (
          <p className="text-xs text-muted">
            Gunakan minimal 8 karakter untuk menjaga keamanan catatan Anda.
          </p>
        ) : null}
      </div>

      <button
        type="submit"
        disabled={isPending}
        className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-[6px] bg-money px-4 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-money-hover disabled:cursor-not-allowed disabled:opacity-60"
      >
        {isPending
          ? isLogin
            ? "Memproses masuk..."
            : "Membuat akun..."
          : isLogin
            ? "Masuk ke Akun"
            : "Buat Akun"}
      </button>

      <p className="border-t border-hairline pt-4 text-center text-sm text-muted">
        {isLogin ? "Belum punya akun? " : "Sudah punya akun? "}
        <Link
          href={isLogin ? "/register" : "/login"}
          className="inline-flex min-h-[44px] items-center font-medium text-money underline-offset-4 hover:underline"
        >
          {isLogin ? "Daftar sekarang" : "Masuk di sini"}
        </Link>
      </p>
    </form>
  );
}
