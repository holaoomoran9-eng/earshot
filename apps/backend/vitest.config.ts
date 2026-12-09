import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // Tests share one PostgreSQL database; run files one at a time.
    fileParallelism: false,
  },
});
