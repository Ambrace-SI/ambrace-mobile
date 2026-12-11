// Expo's own Metro settings, plus PostHog's debug ids (AMBRACE-115): each
// bundle and its source map carry the same id, so PostHog can turn a crash's
// stack back into file and line. Harmless when no map is uploaded.
// https://posthog.com/docs/error-tracking/upload-source-maps/react-native
const { getPostHogExpoConfig } = require("posthog-react-native/metro");

module.exports = getPostHogExpoConfig(__dirname);
