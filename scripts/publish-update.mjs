/**
 * Publishes an over-the-air update, and fails if no build can receive it.
 *
 *   node scripts/publish-update.mjs <profile> <android|ios|all> "<message>"
 *   node scripts/publish-update.mjs <profile> <android|ios|all> --check
 *
 * --check publishes nothing: it says whether an UPDATE is enough or a BUILD is
 * needed. The profile (preview, production) is also the EAS environment and
 * the update channel.
 *
 * An update reaches only builds with the same native fingerprint, and EAS
 * publishes one that matches no build without complaint. That is how two store
 * updates reached nobody in December 2026: `eas update` does not read the
 * `env` of an eas.json profile, so they were published as the dev app.
 *
 * The script knows which builds exist, not which ones people have installed or
 * which Play track they are on.
 */
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

/** The most builds listed per platform. */
const BUILDS_SHOWN = 5;

/** The exact version in eas.json's `cli.version`: "28.2.0" or ">= 28.2.0". */
export function easCliVersion(constraint) {
  const exact = /^(?:>=\s*)?(\d+\.\d+\.\d+)$/.exec(constraint.trim());
  if (!exact)
    throw new Error(
      `Cannot read one EAS CLI version from "${constraint}" in eas.json. Set EAS_CLI to the version to use.`,
    );
  return exact[1];
}

/** Runs a command and returns what it prints. Its log goes to our log. */
const runCommand = (command, env) =>
  execSync(command, {
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "inherit"],
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });

export function publishUpdate(
  [profile, platform, message],
  { config, run = runCommand, log = console.log },
) {
  // The variant this profile's builds were made with.
  const variant = config.build[profile]?.env?.APP_VARIANT;
  if (!variant)
    throw new Error(
      `eas.json has no APP_VARIANT for the profile "${profile}".`,
    );
  if (!["android", "ios", "all"].includes(platform))
    throw new Error(
      `The platform must be android, ios or all, not "${platform}".`,
    );
  if (!message?.trim())
    throw new Error("An UPDATE needs a message saying what it changes.");

  const version = process.env.EAS_CLI || easCliVersion(config.cli.version);
  const eas = (args) =>
    JSON.parse(
      run(`npx --yes eas-cli@${version} ${args} --non-interactive`, {
        APP_VARIANT: variant,
        // As `eas update` does: a local .env file must not change the result.
        EXPO_NO_DOTENV: "1",
        // Passed as a variable, never as part of the command.
        UPDATE_MESSAGE: message,
      }),
    );

  // Every platform is checked before anything is published.
  const runtimes = {};
  for (const os of platform === "all" ? ["android", "ios"] : [platform]) {
    // env:exec gives the app config the variables `eas update` will give it,
    // so both work out the same fingerprint.
    const { runtimeVersion } = eas(
      `env:exec ${profile} "npx expo-updates runtimeversion:resolve --platform ${os}"`,
    );
    const builds = eas(
      `build:list --platform ${os} --channel ${profile} --status finished --runtime-version ${runtimeVersion} --limit ${BUILDS_SHOWN} --json`,
    );
    if (builds.length === 0)
      throw new Error(
        `No finished ${os} build on the "${profile}" channel has runtime ${runtimeVersion}, so nobody would receive this update. Either native code has changed or this app was never built: run a BUILD instead.`,
      );
    log(
      `${os}, ${variant} app, runtime ${runtimeVersion}. Compatible builds (latest ${BUILDS_SHOWN} at most):`,
    );
    for (const { appVersion, appBuildVersion, createdAt } of builds)
      log(
        `  ${appVersion} (${appBuildVersion}), built ${createdAt.slice(0, 10)}`,
      );
    runtimes[os] = runtimeVersion;
  }

  if (message === "--check") {
    log("An UPDATE is enough. Nothing was published.");
    return;
  }

  // One command for all platforms, so a failure publishes none of them.
  const quoted =
    process.platform === "win32" ? '"%UPDATE_MESSAGE%"' : '"$UPDATE_MESSAGE"';
  const updates = eas(
    `update --channel ${profile} --environment ${profile} --platform ${platform} --message ${quoted} --json`,
  );
  for (const { platform: os, id, group, runtimeVersion } of updates)
    log(
      `Published ${os} update ${id} (group ${group}), runtime ${runtimeVersion}`,
    );
  for (const [os, runtime] of Object.entries(runtimes))
    if (!updates.some((u) => u.platform === os && u.runtimeVersion === runtime))
      throw new Error(
        `No ${os} update was published for runtime ${runtime}: its builds will not receive it.`,
      );
}

if (import.meta.main) {
  try {
    publishUpdate(process.argv.slice(2), {
      config: JSON.parse(readFileSync("eas.json", "utf8")),
    });
  } catch (error) {
    console.log(`::error::${error.message}`);
    process.exit(1);
  }
}
