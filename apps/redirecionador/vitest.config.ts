import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { name: 'redirecionador', include: ['tests/**/*.test.ts'] },
});
