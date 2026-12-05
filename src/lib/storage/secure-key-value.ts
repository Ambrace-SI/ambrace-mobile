import * as SecureStore from "expo-secure-store";

/**
 * Key-value storage for sign-in tokens, kept in the phone's keystore.
 *
 * Two things the keystore does not do by itself:
 * 1. Keys may only hold letters, digits, ".", "-" and "_", while the sign-in
 *    library builds keys from ids that can hold other characters.
 * 2. A long value (a token can pass 2 KB) is safest stored in pieces, so it
 *    is split and the first entry records how many pieces follow.
 */
const CHUNK_SIZE = 1800;
const CHUNK_HEADER = "chunks:";

export type KeyValueBackend = {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
};

export function safeKey(key: string): string {
  return key.replace(
    /[^A-Za-z0-9.-]/g,
    (char) => `_${char.charCodeAt(0).toString(16)}_`,
  );
}

export function createSecureKeyValue(backend: KeyValueBackend = SecureStore) {
  const removeItem = async (rawKey: string): Promise<void> => {
    const key = safeKey(rawKey);
    const head = await backend.getItemAsync(key);
    const count = head?.startsWith(CHUNK_HEADER)
      ? Number(head.slice(CHUNK_HEADER.length)) || 0
      : 0;
    for (let index = 0; index < count; index += 1) {
      await backend.deleteItemAsync(`${key}.${index}`);
    }
    await backend.deleteItemAsync(key);
  };

  return {
    async setItem(rawKey: string, value: string): Promise<void> {
      const key = safeKey(rawKey);
      await removeItem(rawKey);
      if (value.length <= CHUNK_SIZE && !value.startsWith(CHUNK_HEADER)) {
        await backend.setItemAsync(key, value);
        return;
      }
      const count = Math.ceil(value.length / CHUNK_SIZE);
      for (let index = 0; index < count; index += 1) {
        await backend.setItemAsync(
          `${key}.${index}`,
          value.slice(index * CHUNK_SIZE, (index + 1) * CHUNK_SIZE),
        );
      }
      // Written last: a value is only readable once every piece is stored.
      await backend.setItemAsync(key, `${CHUNK_HEADER}${count}`);
    },

    async getItem(rawKey: string): Promise<string | null> {
      const key = safeKey(rawKey);
      const head = await backend.getItemAsync(key);
      if (head === null || !head.startsWith(CHUNK_HEADER)) return head;
      const count = Number(head.slice(CHUNK_HEADER.length)) || 0;
      const pieces: string[] = [];
      for (let index = 0; index < count; index += 1) {
        const piece = await backend.getItemAsync(`${key}.${index}`);
        if (piece === null) return null;
        pieces.push(piece);
      }
      return pieces.join("");
    },

    removeItem,

    /**
     * The sign-in library removes its own keys one by one on sign-out; the
     * keystore cannot list keys, so there is nothing more to clear here.
     */
    async clear(): Promise<void> {},
  };
}
