/** Jest: unit tests (src, modules, tests/unit) and the phone simulator harness (tests/harness). */
module.exports = {
  projects: [
    {
      displayName: 'unit',
      preset: 'jest-expo/node',
      testMatch: ['<rootDir>/tests/unit/**/*.test.ts'],
    },
    {
      displayName: 'harness',
      preset: 'jest-expo/node',
      testMatch: ['<rootDir>/tests/harness/**/*.test.ts'],
    },
  ],
};
