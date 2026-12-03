import { defineConfig } from 'vitest/config';

// Um só comando (`pnpm test`) roda os testes de todos os pacotes.
export default defineConfig({
  test: {
    projects: ['packages/*', 'apps/redirecionador', 'apps/desktop'],
  },
});
