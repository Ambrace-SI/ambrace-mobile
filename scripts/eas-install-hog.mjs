/**
 * EAS runs this before installing packages ("eas-build-pre-install" in
 * package.json). When a build is to upload its source maps to PostHog
 * (POSTHOG_UPLOAD_SOURCEMAPS=1, see app.config.ts), the release build calls
 * PostHog's `hog` CLI, so it is installed here. Otherwise this does nothing.
 *
 * Pinned: a CLI that uploads with a key should change only on purpose.
 */
import { execFileSync } from "node:child_process";

const HOG_VERSION = "1.2.1";

if (process.env.POSTHOG_UPLOAD_SOURCEMAPS === "1") {
  execFileSync("npm", ["install", "--global", `hog@${HOG_VERSION}`], {
    stdio: "inherit",
    shell: process.platform === "win32",
  });
}
