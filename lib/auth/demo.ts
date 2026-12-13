export interface DemoAccountCredentials {
  email: string;
  password: string;
}

/**
 * Reads optional server-only demo account credentials from environment.
 * Never expose demo credentials via NEXT_PUBLIC_* variables.
 */
export function getDemoAccountCredentials(): DemoAccountCredentials | null {
  const email = process.env.DEMO_ACCOUNT_EMAIL?.trim();
  const password = process.env.DEMO_ACCOUNT_PASSWORD?.trim();

  if (!email || !password) {
    return null;
  }

  return { email, password };
}

export function hasDemoAccountConfig(): boolean {
  return getDemoAccountCredentials() !== null;
}

export function isDemoUserEmail(email: string | null | undefined): boolean {
  const demo = getDemoAccountCredentials();
  if (!demo || !email) {
    return false;
  }
  return demo.email.toLowerCase() === email.trim().toLowerCase();
}
