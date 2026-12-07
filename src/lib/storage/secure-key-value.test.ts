import { createSecureKeyValue, safeKey } from "./secure-key-value";

jest.mock("expo-secure-store", () => ({}));

function memoryBackend() {
  const data = new Map<string, string>();
  return {
    data,
    getItemAsync: async (key: string) => data.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => {
      data.set(key, value);
    },
    deleteItemAsync: async (key: string) => {
      data.delete(key);
    },
  };
}

describe("secure key-value storage", () => {
  it("makes any key safe for the keystore, without collisions", () => {
    expect(safeKey("a.b-c")).toBe("a.b-c");
    expect(safeKey("user@x")).toMatch(/^[A-Za-z0-9._-]+$/);
    expect(safeKey("a@b")).not.toBe(safeKey("a_b"));
  });

  it("stores and reads back a short value", async () => {
    const backend = memoryBackend();
    const store = createSecureKeyValue(backend);
    await store.setItem("k", "v");
    expect(await store.getItem("k")).toBe("v");
    expect(backend.data.size).toBe(1);
  });

  it("splits a long value and joins it again", async () => {
    const backend = memoryBackend();
    const store = createSecureKeyValue(backend);
    const long = "x".repeat(4000) + "end";
    await store.setItem("token", long);
    expect(backend.data.size).toBe(4);
    expect(await store.getItem("token")).toBe(long);
  });

  it("leaves no pieces behind when a value shrinks or is removed", async () => {
    const backend = memoryBackend();
    const store = createSecureKeyValue(backend);
    await store.setItem("token", "y".repeat(5000));
    await store.setItem("token", "short");
    expect(backend.data.size).toBe(1);
    await store.removeItem("token");
    expect(backend.data.size).toBe(0);
    expect(await store.getItem("token")).toBeNull();
  });

  it("treats a value with a missing piece as absent", async () => {
    const backend = memoryBackend();
    const store = createSecureKeyValue(backend);
    await store.setItem("token", "z".repeat(4000));
    backend.data.delete("token.1");
    expect(await store.getItem("token")).toBeNull();
  });

  it("round-trips a value that looks like the chunk header", async () => {
    const store = createSecureKeyValue(memoryBackend());
    await store.setItem("k", "chunks:9");
    expect(await store.getItem("k")).toBe("chunks:9");
  });
});
