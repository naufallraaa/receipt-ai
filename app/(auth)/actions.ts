"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDemoAccountCredentials } from "@/lib/auth/demo";
import { sanitizeRedirectPath } from "@/lib/auth/routes";
import { loginSchema, registerSchema } from "@/lib/auth/schemas";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export interface AuthFormState {
  status: "idle" | "error" | "success";
  message: string | null;
  fieldErrors?: {
    email?: string;
    password?: string;
  };
}

function mapSupabaseAuthError(message: string): string {
  const lower = message.toLowerCase();

  if (lower.includes("invalid login credentials")) {
    return "Email atau kata sandi salah.";
  }
  if (lower.includes("email not confirmed")) {
    return "Email belum terverifikasi. Periksa kotak masuk Anda.";
  }
  if (lower.includes("user already registered")) {
    return "Email ini sudah terdaftar. Silakan masuk ke akun Anda.";
  }
  if (lower.includes("rate limit") || lower.includes("too many requests")) {
    return "Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.";
  }

  return "Proses autentikasi gagal. Periksa kembali data Anda lalu coba lagi.";
}

export async function loginAction(
  _prevState: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const rawEmail = String(formData.get("email") ?? "");
  const rawPassword = String(formData.get("password") ?? "");
  const nextPath = sanitizeRedirectPath(
    String(formData.get("next") ?? ""),
    "/dashboard"
  );

  const parsed = loginSchema.safeParse({
    email: rawEmail,
    password: rawPassword,
  });

  if (!parsed.success) {
    const flattened = parsed.error.flatten().fieldErrors;
    return {
      status: "error",
      message: "Periksa kembali email dan kata sandi Anda.",
      fieldErrors: {
        email: flattened.email?.[0],
        password: flattened.password?.[0],
      },
    };
  }

  if (!hasSupabasePublicConfig()) {
    return {
      status: "error",
      message:
        "Konfigurasi Supabase belum diisi di server. Lengkapi variabel lingkungan terlebih dahulu.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);

  if (error) {
    return {
      status: "error",
      message: mapSupabaseAuthError(error.message),
    };
  }

  redirect(nextPath);
}

export async function registerAction(
  _prevState: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  const rawEmail = String(formData.get("email") ?? "");
  const rawPassword = String(formData.get("password") ?? "");

  const parsed = registerSchema.safeParse({
    email: rawEmail,
    password: rawPassword,
  });

  if (!parsed.success) {
    const flattened = parsed.error.flatten().fieldErrors;
    return {
      status: "error",
      message: "Data pendaftaran belum valid.",
      fieldErrors: {
        email: flattened.email?.[0],
        password: flattened.password?.[0],
      },
    };
  }

  if (!hasSupabasePublicConfig()) {
    return {
      status: "error",
      message:
        "Konfigurasi Supabase belum diisi di server. Lengkapi variabel lingkungan terlebih dahulu.",
    };
  }

  const headerStore = await headers();
  const origin = headerStore.get("origin");
  const supabase = await createSupabaseServerClient();

  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: origin
      ? {
          emailRedirectTo: `${origin}/auth/callback`,
        }
      : undefined,
  });

  if (error) {
    return {
      status: "error",
      message: mapSupabaseAuthError(error.message),
    };
  }

  if (data.session) {
    redirect("/dashboard");
  }

  return {
    status: "success",
    message:
      "Akun berhasil dibuat. Periksa kotak masuk email Anda untuk verifikasi sebelum masuk.",
  };
}

export async function googleLoginAction(
  _prevState: AuthFormState,
  formData: FormData
): Promise<AuthFormState> {
  if (!hasSupabasePublicConfig()) {
    return {
      status: "error",
      message:
        "Konfigurasi Supabase belum diisi di server. Lengkapi variabel lingkungan terlebih dahulu.",
    };
  }

  const nextPath = sanitizeRedirectPath(
    String(formData.get("next") ?? ""),
    "/dashboard"
  );
  const headerStore = await headers();
  const host = headerStore.get("x-forwarded-host") ?? headerStore.get("host");
  const proto = headerStore.get("x-forwarded-proto") ?? "http";
  const origin =
    headerStore.get("origin") ?? (host ? `${proto}://${host}` : null);

  if (!origin) {
    return {
      status: "error",
      message: "Gagal menentukan alamat callback autentikasi.",
    };
  }

  const callbackUrl = new URL("/auth/callback", origin);
  if (nextPath !== "/dashboard") {
    callbackUrl.searchParams.set("next", nextPath);
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: callbackUrl.toString(),
    },
  });

  if (error || !data.url) {
    return {
      status: "error",
      message:
        "Gagal memulai login Google. Pastikan provider Google sudah diaktifkan di Supabase.",
    };
  }

  redirect(data.url);
}

export async function demoLoginAction(): Promise<AuthFormState> {
  if (!hasSupabasePublicConfig()) {
    return {
      status: "error",
      message: "Konfigurasi Supabase belum diisi di server.",
    };
  }

  const credentials = getDemoAccountCredentials();
  if (!credentials) {
    return {
      status: "error",
      message:
        "Akun demo belum diaktifkan. Gunakan mode Coba Struk Contoh di halaman demo.",
    };
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword(credentials);

  if (error) {
    return {
      status: "error",
      message: "Gagal masuk ke akun demo saat ini. Coba lagi nanti.",
    };
  }

  redirect("/dashboard");
}

export async function logoutAction(): Promise<void> {
  if (hasSupabasePublicConfig()) {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }

  redirect("/login");
}
