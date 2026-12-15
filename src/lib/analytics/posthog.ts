/**
 * The one place that talks to PostHog.
 *
 * 1. Off unless a project key and an address are built into the app.
 * 2. What may be sent is decided in `privacy.ts` and `cleanProperties`.
 * 3. A failure here is swallowed. Analytics must never interrupt a viva.
 */

import PostHog from "posthog-react-native";

import { scrubErrorEvent, scrubSecrets } from "./privacy";

export type PostHogClient = PostHog;

export type AnalyticsSettings = {
  apiKey: string;
  apiHost: string;
};

/** Every PostHog project key starts this way. Anything else is not a key. */
const PROJECT_KEY_PREFIX = "phc_";

/**
 * The settings analytics runs on, or null when it is off. A new environment
 * holds a placeholder where the key will go, and a placeholder is not a key.
 */
export function readAnalyticsSettings(
  env: Record<string, string | undefined> = {
    EXPO_PUBLIC_POSTHOG_KEY: process.env.EXPO_PUBLIC_POSTHOG_KEY,
    EXPO_PUBLIC_POSTHOG_HOST: process.env.EXPO_PUBLIC_POSTHOG_HOST,
  },
): AnalyticsSettings | null {
  const apiKey = env.EXPO_PUBLIC_POSTHOG_KEY?.trim() ?? "";
  const apiHost = env.EXPO_PUBLIC_POSTHOG_HOST?.trim() ?? "";
  if (!apiKey.startsWith(PROJECT_KEY_PREFIX)) return null;
  if (!apiHost.startsWith("https://")) return null;
  return { apiKey, apiHost };
}

type Action = (client: PostHogClient) => void;

let client: PostHogClient | null = null;
let disabled = false;

function getClient(): PostHogClient | null {
  if (client || disabled) return client;
  const settings = readAnalyticsSettings();
  if (!settings) {
    disabled = true;
    return null;
  }
  try {
    client = new PostHog(settings.apiKey, {
      host: settings.apiHost,
      // A profile exists only for someone who signed in.
      personProfiles: "identified_only",
      // Screens show names, captions and reports; none of it is recorded.
      enableSessionReplay: false,
      captureAppLifecycleEvents: true,
      // Crashes and lost promises are reported by PostHog itself, with their
      // stack (AMBRACE-115). Not the console: React logs every render error
      // there too, and the screen's own boundary reports those once.
      // Native crashes and ANRs are Play Console's (docs/crash-reporting.md).
      errorTracking: {
        autocapture: {
          uncaughtExceptions: true,
          unhandledRejections: true,
          console: [],
        },
      },
      // Error text can carry token addresses, and an error report can repeat
      // personal details (`scrubErrorEvent`).
      before_send: (event) =>
        event ? scrubErrorEvent(scrubSecrets(event)) : event,
    });
  } catch {
    disabled = true;
  }
  return client;
}

/**
 * Runs `action` with PostHog when analytics is on; does nothing otherwise.
 * Says whether it ran to the end: false when analytics is off, PostHog could
 * not start, or the action failed.
 */
export function withPostHog(action: Action): boolean {
  const ready = getClient();
  if (!ready) return false;
  try {
    action(ready);
    return true;
  } catch {
    // Analytics must never interrupt the app.
    return false;
  }
}

export type VoiceEventName =
  | "voice_startup"
  | "voice_session_started"
  | "voice_connection_ready"
  | "voice_turn_completed"
  | "voice_interruption"
  | "voice_playback_clear_acknowledged"
  | "voice_playback_output_recovery"
  | "voice_connection_error"
  | "voice_live_recovery"
  | "voice_session_ended"
  | "voice_diagnostics_ping";

export interface VoiceEventProperties {
  telemetry_session_id: string;
  turn_number?: number | null;
  model_name?: string | null;
  vad_profile?: string | null;

  // Connection
  connection_setup_ms?: number | null;
  outcome?: "started" | "restored" | "failed";
  /** Which try at the audio output worked or was the last, from 1. */
  output_attempt?: number;
  /** The output failed to start, or was lost while playing. */
  output_loss?: "start_failed" | "output_lost";
  reason?: "go_away" | "transport";
  elapsed_ms?: number;

  // Startup: SDK acceptance is not a network-delivery acknowledgment.
  startup_stage?: "kickoff" | "first_audio" | "first_playback";
  kickoff_send_accepted?: boolean | null;
  session_init_to_first_gemini_audio_ms?: number | null;
  session_init_to_first_playback_ms?: number | null;

  // Turn Latency
  speech_end_to_first_gemini_audio_ms?: number | null; // null without client VAD
  last_input_packet_to_first_gemini_audio_ms?: number | null; // Transport turnaround
  first_gemini_audio_to_playback_ms?: number | null;
  speech_end_to_first_playback_ms?: number | null;

  // Interruption
  clear_request_to_acknowledgment_ms?: number | null;

  // Audio Input Transport Aggregates
  input_packet_count?: number | null;
  input_packets_dropped?: number | null;
  input_bytes?: number | null;
  average_packet_bytes?: number | null;
  average_packet_interval_ms?: number | null;
  packets_per_second?: number | null;
  estimated_packet_duration_ms?: number | null;

  // Gemini Output
  output_audio_chunk_count?: number | null;

  // Playback
  max_playback_queue_ms?: number | null;
  playback_underrun_count?: number | null;
  scheduled_playback_gap_count?: number | null;

  // Reliability
  disconnect_count?: number | null;
  connection_error_count?: number | null;
  connection_retry_count?: number | null;

  interrupted?: boolean | null;
  error_type?: string | null;
  error_category?: string | null;
  [key: string]: unknown;
}

export interface SanitizedError {
  error_type: string;
  error_category: string;
  safe_message: string;
}

/**
 * Sanitizes errors by stripping URLs, query params, tokens, and API keys.
 * Ensures sensitive credentials are never stored or dispatched.
 */
export function sanitizeErrorMessage(error: unknown): SanitizedError {
  if (!error) {
    return {
      error_type: "UnknownError",
      error_category: "unknown",
      safe_message: "An unknown error occurred",
    };
  }

  const rawMsg = error instanceof Error ? error.message : String(error);
  const errorType = error instanceof Error ? error.name : "Error";

  // Categorize error
  let category = "general";
  const lower = rawMsg.toLowerCase();
  if (
    lower.includes("websocket") ||
    lower.includes("ws") ||
    lower.includes("network") ||
    lower.includes("connection")
  ) {
    category = "gemini_connection";
  } else if (
    lower.includes("audio") ||
    lower.includes("worklet") ||
    lower.includes("microphone") ||
    lower.includes("media")
  ) {
    category = "audio_pipeline";
  } else if (
    lower.includes("auth") ||
    lower.includes("token") ||
    lower.includes("credential")
  ) {
    category = "authentication";
  }

  // Redact any tokens, URLs, query parameters, API keys, or long hashes
  const safeMsg = rawMsg
    .replace(/auth_tokens\/[a-zA-Z0-9_\-\.]+/gi, "[REDACTED_TOKEN]")
    .replace(/AIza[a-zA-Z0-9_\-]+/gi, "[REDACTED_KEY]")
    .replace(/wss?:\/\/[^\s]+/gi, "[REDACTED_WS_URL]")
    .replace(/https?:\/\/[^\s]+/gi, "[REDACTED_HTTP_URL]")
    .replace(/key=[a-zA-Z0-9_\-]+/gi, "key=[REDACTED]")
    .replace(/token=[a-zA-Z0-9_\-]+/gi, "token=[REDACTED]")
    .slice(0, 150);

  return {
    error_type: errorType,
    error_category: category,
    safe_message: safeMsg,
  };
}

const FORBIDDEN_PROPERTY_KEYS = new Set([
  "user_id",
  "userid",
  "student_name",
  "studentname",
  "name",
  "email",
  "phone",
  "phone_number",
  "error_message",
  "safe_error_message",
  "raw_error",
  "message",
  "raw_audio",
  "audio",
  "transcript",
  "token",
  "key",
  "auth_token",
  "ephemeral_token",
]);

/**
 * Clean payload to strip undefined values and prevent any unintended PII or
 * audio data leakage. Who the student is travels as PostHog's own identity,
 * never as a property.
 */
function cleanProperties(
  properties: Record<string, unknown>,
): Record<string, unknown> {
  const cleaned: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(properties)) {
    if (value === undefined || value === null) {
      continue;
    }
    // Strict privacy boundary: reject any PII, error text, tokens, or audio fields
    if (FORBIDDEN_PROPERTY_KEYS.has(key.toLowerCase())) {
      continue;
    }
    // Reject any accidental buffers or audio arrays
    if (
      value instanceof ArrayBuffer ||
      ArrayBuffer.isView(value) ||
      (typeof value === "string" && value.length > 500)
    ) {
      continue;
    }
    cleaned[key] = value;
  }

  return cleaned;
}

/**
 * Sends one event, with anything private or oversized removed first. Says
 * whether it was handed to PostHog without error. That is not proof it was
 * queued (PostHog can still drop it quietly, or fail after it starts up), and
 * it is not delivery: PostHog sends its queue later.
 */
export function captureEvent(
  eventName: string,
  properties: Record<string, unknown> = {},
): boolean {
  const cleaned = cleanProperties(properties);
  // Stamped now, so an event held while PostHog loads keeps its real time.
  const timestamp = new Date();
  return withPostHog((ready) =>
    ready.capture(eventName, cleaned as Parameters<PostHog["capture"]>[1], {
      timestamp,
    }),
  );
}

/**
 * Reports an error the app caught itself, with its stack. `properties` go
 * through the same rules as an event's; the message is scrubbed on the way
 * out (`scrubErrorEvent`).
 */
export function captureError(
  error: unknown,
  properties: Record<string, unknown> = {},
): void {
  const cleaned = cleanProperties(properties);
  withPostHog((ready) =>
    ready.captureException(
      error,
      cleaned as Parameters<PostHog["captureException"]>[1],
    ),
  );
}

/**
 * Capture a voice telemetry event safely in PostHog.
 * Never throws, gracefully no-ops when PostHog is unconfigured.
 */
export function captureVoiceEvent(
  eventName: VoiceEventName,
  properties: VoiceEventProperties,
): void {
  captureEvent(eventName, properties);
}
