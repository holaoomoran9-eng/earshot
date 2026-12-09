import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globalSetup: ['./test/globalSetup.ts'],
    // Tests share one PostgreSQL database; run files one at a time.
    fileParallelism: false,
  },
});
