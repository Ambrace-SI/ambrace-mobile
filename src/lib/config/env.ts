import Constants from "expo-constants";

export type AppVariant = "dev" | "prod";

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

/** Addresses that mean "a backend on the developer's own PC". */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "10.0.2.2"]);

/**
 * Checks the backend address built into the app and returns it without a
 * trailing slash.
 *
 * Access tokens travel to this address, so it must be https. The one
 * exception is a backend on the developer's PC, and only in the dev app.
 */
export function parseApiBaseUrl(
  raw: string | undefined,
  variant: AppVariant,
): string {
  const value = raw?.trim();
  if (!value) {
    throw new ConfigError(
      "EXPO_PUBLIC_API_BASE_URL is not set. Copy .env.example to .env.local.",
    );
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new ConfigError(`EXPO_PUBLIC_API_BASE_URL is not a URL: ${value}`);
  }

  const isLocalHttp =
    url.protocol === "http:" &&
    variant === "dev" &&
    LOCAL_HOSTS.has(url.hostname);
  if (url.protocol !== "https:" && !isLocalHttp) {
    throw new ConfigError(
      `EXPO_PUBLIC_API_BASE_URL must use https (got ${value}).`,
    );
  }

  return value.replace(/\/+$/, "");
}

export function readAppVariant(): AppVariant {
  return Constants.expoConfig?.extra?.appVariant === "prod" ? "prod" : "dev";
}

/**
 * The backend address. Expo replaces `process.env.EXPO_PUBLIC_*` at build
 * time, so the variable must be written out in full here.
 */
export function getApiBaseUrl(): string {
  return parseApiBaseUrl(
    process.env.EXPO_PUBLIC_API_BASE_URL,
    readAppVariant(),
  );
}
