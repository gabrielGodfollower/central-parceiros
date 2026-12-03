import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { name: 'nucleo', include: ['tests/**/*.test.ts'] },
});
