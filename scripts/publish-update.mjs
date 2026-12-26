/**
 * Publishes an over-the-air update, and fails if no installed app can receive it.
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
 */
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

const [profile, platform, message] = process.argv.slice(2);
const checkOnly = message === "--check";

const fail = (reason) => {
  console.log(`::error::${reason}`);
  process.exit(1);
};

const { build, cli } = JSON.parse(readFileSync("eas.json", "utf8"));
// The variant this profile's builds were made with.
const variant = build[profile]?.env?.APP_VARIANT;
if (!variant) fail(`eas.json has no APP_VARIANT for the profile "${profile}".`);
if (!["android", "ios", "all"].includes(platform))
  fail(`The platform must be android, ios or all, not "${platform}".`);
if (!message?.trim()) fail("An UPDATE needs a message saying what it changes.");

const EAS_CLI = process.env.EAS_CLI ?? cli.version.replace(/[^\d.]/g, "");

/** Runs a command and reads the JSON it prints. Its log goes to our log. */
function json(command) {
  const output = execSync(command, {
    // The message is passed as a variable, never as part of the command.
    env: { ...process.env, APP_VARIANT: variant, UPDATE_MESSAGE: message },
    stdio: ["ignore", "pipe", "inherit"],
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  return JSON.parse(output);
}
const eas = (args) =>
  json(`npx --yes eas-cli@${EAS_CLI} ${args} --json --non-interactive`);

// Every platform is checked before anything is published.
const targets = (platform === "all" ? ["android", "ios"] : [platform]).map(
  (os) => {
    const runtime = json(
      `npx expo-updates runtimeversion:resolve --platform ${os}`,
    ).runtimeVersion;
    const builds = eas(
      `build:list --platform ${os} --channel ${profile} --status finished --runtime-version ${runtime} --limit 5`,
    );
    if (builds.length === 0)
      fail(
        `No ${os} build on the "${profile}" channel has runtime ${runtime}, so nobody would receive this update. Native code has changed: run a BUILD instead.`,
      );
    console.log(`${os}, ${variant} app, runtime ${runtime}. Reaches builds:`);
    for (const { appVersion, appBuildVersion, createdAt } of builds)
      console.log(
        `  ${appVersion} (${appBuildVersion}), built ${createdAt.slice(0, 10)}`,
      );
    return { os, runtime };
  },
);

if (checkOnly) {
  console.log("An UPDATE is enough. Nothing was published.");
  process.exit(0);
}

const quoted =
  process.platform === "win32" ? '"%UPDATE_MESSAGE%"' : '"$UPDATE_MESSAGE"';
for (const { os, runtime } of targets) {
  const updates = eas(
    `update --channel ${profile} --environment ${profile} --platform ${os} --message ${quoted}`,
  );
  for (const update of updates)
    console.log(
      `Published ${update.platform} update ${update.id} (group ${update.group}), runtime ${update.runtimeVersion}`,
    );
  if (!updates.length || updates.some((u) => u.runtimeVersion !== runtime))
    fail(
      `The ${os} update is not for runtime ${runtime}: installed apps will not receive it.`,
    );
}
