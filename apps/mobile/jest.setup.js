// Native modules the tests do not have: an in-memory SQLite key-value store, NetInfo's own mock,
// and the camera, photo and file modules, which the demo tests do not reach.
jest.mock("@react-native-community/netinfo", () =>
  require("@react-native-community/netinfo/jest/netinfo-mock.js"),
);

jest.mock("expo-sqlite/kv-store", () => {
  class SQLiteStorage {
    constructor() {
      this.map = new Map();
    }
    getItemSync(k) {
      return this.map.has(k) ? this.map.get(k) : null;
    }
    setItemSync(k, v) {
      this.map.set(k, v);
    }
    async getItem(k) {
      return this.getItemSync(k);
    }
    async setItem(k, v) {
      this.map.set(k, v);
    }
    async removeItem(k) {
      this.map.delete(k);
    }
    async getAllKeys() {
      return [...this.map.keys()];
    }
    async multiGet(keys) {
      return keys.map((k) => [k, this.getItemSync(k)]);
    }
  }
  return { SQLiteStorage, default: new SQLiteStorage() };
});

jest.mock("expo-camera", () => ({
  CameraView: () => null,
  useCameraPermissions: () => [
    { granted: true, canAskAgain: true },
    async () => ({ granted: true }),
  ],
}));
jest.mock("expo-image-picker", () => ({}));
jest.mock("expo-image-manipulator", () => ({ ImageManipulator: {}, SaveFormat: { JPEG: "jpeg" } }));
jest.mock("expo-file-system", () => ({
  Directory: function Directory() {},
  File: function File() {},
  Paths: {},
}));
jest.mock("expo", () => ({ ...jest.requireActual("expo"), reloadAppAsync: async () => {} }));
