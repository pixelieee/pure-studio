// The system's own store, which encrypts for this user of this computer.
import { safeStorage } from "electron";
import type { Sealer } from "../web/saved-logins.ts";

export const sealer: Sealer = {
  can: async () =>
    (await safeStorage.isAsyncEncryptionAvailable().catch(() => false)) &&
    // Without a store of keys Linux would encrypt with one that is the same everywhere.
    !(process.platform === "linux" && safeStorage.getSelectedStorageBackend() === "basic_text"),
  seal: (text) => safeStorage.encryptStringAsync(text),
  open: async (sealed) => (await safeStorage.decryptStringAsync(sealed)).result,
};
