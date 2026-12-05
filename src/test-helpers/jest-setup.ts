/**
 * Runs before every test file. The app reads these at build time; tests get
 * obvious fakes so no module fails to load for want of a setting.
 */
process.env.EXPO_PUBLIC_API_BASE_URL = "https://api.example.test";

// The phone's key-value storage does not exist under Jest; an in-memory one does.
jest.mock("@react-native-async-storage/async-storage", () =>
  jest.requireActual(
    "@react-native-async-storage/async-storage/jest/async-storage-mock",
  ),
);
