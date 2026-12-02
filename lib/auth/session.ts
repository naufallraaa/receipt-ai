import type { User } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { NextResponse } from "next/server";
import { hasSupabasePublicConfig } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ApiAuthResult =
  | { user: User; errorResponse: null }
  | { user: null; errorResponse: NextResponse };

/**
 * Verifies the active session against Supabase Auth server using getUser().
 * Never rely on getSession() for server-side authorization.
 */
export async function getAuthenticatedUser(): Promise<User | null> {
  if (!hasSupabasePublicConfig()) {
    return null;
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();

  if (error || !data.user) {
    return null;
  }

  return data.user;
}

/** Guards private Server Components and pages. */
export async function requirePageUser(): Promise<User> {
  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }
  return user;
}

/** Guards private Route Handlers, returning 401 JSON when unauthenticated. */
export async function requireApiUser(): Promise<ApiAuthResult> {
  const user = await getAuthenticatedUser();
  if (!user) {
    return {
      user: null,
      errorResponse: NextResponse.json(
        {
          error: {
            code: "UNAUTHORIZED",
            message: "Sesi tidak valid. Silakan masuk terlebih dahulu.",
          },
        },
        { status: 401 }
      ),
    };
  }

  return { user, errorResponse: null };
}
