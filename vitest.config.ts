import { defineConfig } from 'vitest/config';

// Unit tests: *.test.ts. Integration tests (whole app over HTTP): *.int.test.ts.
// Each test file gets its own temp DATA_DIR via test/setup.ts.
export default defineConfig({
  test: {
    setupFiles: ['test/setup.ts'],
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['{server,apps,agent,web}/**/*.test.ts'],
          exclude: ['**/*.int.test.ts'],
        },
      },
      { extends: true, test: { name: 'integration', include: ['{server,apps}/**/*.int.test.ts'] } },
    ],
  },
});
