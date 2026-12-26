/**
 * Tests for publish-update.mjs. No network and no Expo account: every command
 * is answered by a fake. Run with `node --test scripts/publish-update.node-test.mjs`.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { easCliVersion, publishUpdate } from "./publish-update.mjs";

const CONFIG = {
  cli: { version: ">= 28.2.0" },
  build: {
    preview: { env: { APP_VARIANT: "dev" } },
    production: { env: { APP_VARIANT: "prod" } },
  },
};
const BUILD = {
  appVersion: "0.0.1",
  appBuildVersion: "4",
  createdAt: "2026-12-22T10:00:00Z",
};
const update = (platform, runtimeVersion = `${platform}-runtime`) => ({
  id: `${platform}-id`,
  group: "group",
  platform,
  runtimeVersion,
});

/** Runs the script against fake builds and a fake publish answer. */
function release(args, { builds = {}, published = [] } = {}) {
  const calls = [];
  const run = (command, env) => {
    calls.push({ command, env });
    const os = command.match(/--platform (\w+)/)[1];
    if (command.includes("runtimeversion:resolve"))
      return JSON.stringify({ runtimeVersion: `${os}-runtime` });
    if (command.includes("build:list")) return JSON.stringify(builds[os] ?? []);
    if (published instanceof Error) throw published;
    return JSON.stringify(published);
  };
  let error;
  try {
    publishUpdate(args, { config: CONFIG, run, log: () => {} });
  } catch (e) {
    error = e;
  }
  const publishes = calls.filter((c) => / update --channel/.test(c.command));
  return { calls, publishes, error };
}

const ANDROID = { builds: { android: [BUILD] } };
const BOTH = { builds: { android: [BUILD], ios: [BUILD] } };

for (const [profile, variant] of [
  ["production", "prod"],
  ["preview", "dev"],
])
  test(`${profile} is checked and published as the ${variant} app`, () => {
    const { calls, publishes, error } = release([profile, "android", "Fix"], {
      ...ANDROID,
      published: [update("android")],
    });
    assert.equal(error, undefined);
    assert.equal(publishes.length, 1);
    assert.ok(calls.every((c) => c.env.APP_VARIANT === variant));
  });

test("the fingerprint is resolved in the EAS environment it publishes with", () => {
  const { calls } = release(["production", "android", "--check"], ANDROID);
  assert.match(calls[0].command, /env:exec production ".*runtimeversion:/);
  assert.equal(calls[0].env.EXPO_NO_DOTENV, "1");
});

test("all platforms are published by one command", () => {
  const { publishes, error } = release(["production", "all", "Fix"], {
    ...BOTH,
    published: [update("android"), update("ios")],
  });
  assert.equal(error, undefined);
  assert.equal(publishes.length, 1);
  assert.match(publishes[0].command, /--platform all/);
});

test("nothing is published when one platform has no compatible build", () => {
  const { publishes, error } = release(["production", "all", "Fix"], ANDROID);
  assert.match(error.message, /No finished ios build .* run a BUILD instead/);
  assert.equal(publishes.length, 0);
});

test("--check publishes nothing", () => {
  const { publishes, error } = release(
    ["production", "android", "--check"],
    ANDROID,
  );
  assert.equal(error, undefined);
  assert.equal(publishes.length, 0);
});

test("fails when the published runtime is not the checked one", () => {
  const { error } = release(["production", "android", "Fix"], {
    ...ANDROID,
    published: [update("android", "other")],
  });
  assert.match(error.message, /android update/);
});

test("fails when a platform is missing from the publish answer", () => {
  const { error } = release(["production", "all", "Fix"], {
    ...BOTH,
    published: [update("android")],
  });
  assert.match(error.message, /ios update/);
});

test("a failed publish command fails the release", () => {
  const { error } = release(["production", "android", "Fix"], {
    ...ANDROID,
    published: new Error("network"),
  });
  assert.equal(error.message, "network");
});

test("bad input is refused before any command runs", () => {
  for (const args of [
    ["production", "android", " "],
    ["production", "android"],
    ["production", "web", "Fix"],
    ["nope", "android", "Fix"],
  ]) {
    const { calls, error } = release(args);
    assert.ok(error, args.join(" "));
    assert.equal(calls.length, 0);
  }
});

test("the EAS CLI version is read exactly or refused", () => {
  assert.equal(easCliVersion(">= 28.2.0"), "28.2.0");
  assert.equal(easCliVersion("28.2.0"), "28.2.0");
  assert.throws(() => easCliVersion(">=28.2.0 <29.0.0"), /eas\.json/);
});
