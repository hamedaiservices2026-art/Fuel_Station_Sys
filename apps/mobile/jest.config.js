/** Screens are tested with jest-expo and React Native Testing Library (default 79). */
module.exports = {
  preset: "jest-expo",
  setupFiles: ["./jest.setup.js"],
  testMatch: ["<rootDir>/src/**/*.test.ts?(x)"],
  // pnpm keeps packages under node_modules/.pnpm; Expo and React Native ship untranspiled code.
  transformIgnorePatterns: [
    "node_modules/(?!(\\.pnpm|((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@sentry/react-native|native-base|react-native-svg))",
  ],
};
