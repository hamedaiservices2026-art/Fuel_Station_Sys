import { SQLiteStorage } from "expo-sqlite/kv-store";
import * as SecureStore from "expo-secure-store";
import { AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync } from "expo-crypto";
import { base64FromText, textFromBase64 } from "./text";

const KEY_NAME = "okten.session-key";
const sealed = new SQLiteStorage("okten-session");
let keyPromise: Promise<AESEncryptionKey> | null = null;

/** The phone's own key for the session, kept in the secure store (Keychain, Android Keystore). */
function sessionKey(): Promise<AESEncryptionKey> {
  keyPromise ??= (async () => {
    const hex = await SecureStore.getItemAsync(KEY_NAME);
    if (hex) return AESEncryptionKey.import(hex, "hex");
    const key = await AESEncryptionKey.generate();
    await SecureStore.setItemAsync(KEY_NAME, await key.encoded("hex"));
    return key;
  })();
  return keyPromise;
}

/**
 * Where Supabase keeps the sign-in session on the phone (default 69). The session is too large
 * for the secure store, so it is kept in SQLite, encrypted with a key that is in the secure store.
 */
export const sessionStorage = {
  async getItem(name: string): Promise<string | null> {
    const stored = await sealed.getItem(name);
    if (!stored) return null;
    try {
      const data = AESSealedData.fromCombined(stored);
      return textFromBase64(await aesDecryptAsync(data, await sessionKey(), { output: "base64" }));
    } catch {
      // A session the phone can no longer read (a reinstalled app) means signing in again.
      return null;
    }
  },
  async setItem(name: string, value: string): Promise<void> {
    const data = await aesEncryptAsync(base64FromText(value), await sessionKey());
    await sealed.setItem(name, await data.combined("base64"));
  },
  async removeItem(name: string): Promise<void> {
    await sealed.removeItem(name);
  },
};
