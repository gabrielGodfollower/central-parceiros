import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { name: 'lojas', include: ['tests/**/*.test.ts'] },
});
