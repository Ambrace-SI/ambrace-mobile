import Constants from "expo-constants";

import {
  ConfigError,
  getApiBaseUrl,
  parseApiBaseUrl,
  readAppVariant,
} from "./env";

jest.mock("expo-constants", () => ({
  __esModule: true,
  default: { expoConfig: { extra: {} } },
}));

function setVariant(appVariant: unknown) {
  (Constants as { expoConfig: unknown }).expoConfig = { extra: { appVariant } };
}

describe("parseApiBaseUrl", () => {
  it("accepts an https address and drops trailing slashes", () => {
    expect(parseApiBaseUrl(" https://api-dev.ambrace.in/ ", "prod")).toBe(
      "https://api-dev.ambrace.in",
    );
  });

  it.each(["localhost", "127.0.0.1", "10.0.2.2"])(
    "accepts http://%s in the dev app",
    (host) => {
      expect(parseApiBaseUrl(`http://${host}:8080`, "dev")).toBe(
        `http://${host}:8080`,
      );
    },
  );

  it("refuses a local http address in the store app", () => {
    expect(() => parseApiBaseUrl("http://localhost:8080", "prod")).toThrow(
      ConfigError,
    );
  });

  it("refuses http to any other host, even in the dev app", () => {
    expect(() => parseApiBaseUrl("http://api-dev.ambrace.in", "dev")).toThrow(
      /must use https/,
    );
  });

  it.each([undefined, "", "   "])("refuses a missing value (%p)", (raw) => {
    expect(() => parseApiBaseUrl(raw, "dev")).toThrow(/is not set/);
  });

  it("refuses a value that is not a URL", () => {
    expect(() => parseApiBaseUrl("api-dev.ambrace.in", "dev")).toThrow(
      /is not a URL/,
    );
  });
});

describe("readAppVariant", () => {
  it("reads the store variant from the app config", () => {
    setVariant("prod");
    expect(readAppVariant()).toBe("prod");
  });

  it.each([undefined, "dev", "anything"])("falls back to dev (%p)", (v) => {
    setVariant(v);
    expect(readAppVariant()).toBe("dev");
  });
});

describe("getApiBaseUrl", () => {
  const original = process.env.EXPO_PUBLIC_API_BASE_URL;
  afterEach(() => {
    process.env.EXPO_PUBLIC_API_BASE_URL = original;
  });

  it("applies the variant's rules to the built-in address", () => {
    process.env.EXPO_PUBLIC_API_BASE_URL = "http://localhost:8080";

    setVariant("dev");
    expect(getApiBaseUrl()).toBe("http://localhost:8080");

    setVariant("prod");
    expect(() => getApiBaseUrl()).toThrow(ConfigError);
  });
});
