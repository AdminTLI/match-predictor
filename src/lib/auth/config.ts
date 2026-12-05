export const SESSION_COOKIE_NAME = "mp_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

export type AuthConfig = {
  /** Optional legacy env operator username. */
  username: string | null;
  /** Optional legacy env operator password. */
  password: string | null;
  secret: string;
};

export function getAuthConfig(): AuthConfig | null {
  const secret = process.env.AUTH_SECRET?.trim();
  if (!secret) {
    return null;
  }

  const username = process.env.AUTH_USERNAME?.trim() || null;
  const password = process.env.AUTH_PASSWORD || null;

  return { username, password, secret };
}

export function requireAuthConfig(): AuthConfig {
  const config = getAuthConfig();
  if (!config) {
    throw new Error("Missing auth configuration. Set AUTH_SECRET.");
  }
  return config;
}

export function hasEnvOperator(config: AuthConfig): boolean {
  return Boolean(config.username && config.password);
}
