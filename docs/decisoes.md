# Decisões de arquitetura

Registro curto do que foi decidido e por quê. Mudança de stack só com nova entrada aqui, aprovada.

| Data | Decisão | Motivo |
|---|---|---|
| 02/12/2026 | Programa Windows em **Tauri 2 + React + TypeScript + Vite** | Instalador leve, telas modernas, acesso ao Cofre do Windows. Mesmo stack do PIT Studio. |
| 02/12/2026 | Operação só no programa; nuvem só para links e cliques | Não depender de site para operar; contar cliques com o PC desligado. |
| 02/12/2026 | **Supabase** exclusivo (separado do PIT PROMOS) | Postgres + Auth + RLS + Realtime no plano grátis; nada misturado com o PIT. |
| 02/12/2026 | **Cloudflare Workers** para o redirecionador | Grátis até 100 mil requisições/dia, domínio próprio, rápido no Brasil. |
| 02/12/2026 | Canais do MVP: **Telegram, WhatsApp (copiar), Stories** | Discord fora por decisão do Pit. WhatsApp sem automação: API oficial de grupos só cria grupos de até 8 pessoas; automação não oficial dá ban. |
| 02/12/2026 | Multi-organização desde o início (`organizacoes`, `membros`) | Barato agora, caro depois; prepara outras influencers. Sem cobrança no MVP. |
| 02/12/2026 | Regras das lojas num **arquivo versionado com testes e fonte**, não em tabela | Uma única fonte da verdade. |
| 02/12/2026 | Sem `eventos_clique`, `estatisticas_diarias` e `tarefas_publicacao` no MVP | Views resolvem no volume inicial; entram quando o volume pedir. |
| 02/12/2026 | Fila (Cloudflare Queues) decidida na etapa 3 | Depende de caber no plano grátis. |
| 02/12/2026 | **pnpm** workspaces, TypeScript 6, Vitest 5 | Monorepo sem duplicar dependências; um `pnpm test` roda tudo. |
