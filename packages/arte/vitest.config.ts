import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { name: 'arte', include: ['tests/**/*.test.ts'] },
});
