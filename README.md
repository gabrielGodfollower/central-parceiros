# Vitrine Studio (repositório central-parceiros)

Programa para Windows que transforma um link de produto em oferta pronta para divulgar: troca pela tag de afiliado, gera texto e arte, envia para o Telegram, prepara o WhatsApp e os Stories, e conta os cliques 24 horas por dia num redirecionador na nuvem.

> Situação: **Etapa 4 (programa)**. Login, menu lateral e as 7 telas com o visual Vitrine Studio; o redirecionador de cliques já está no ar. As funções de verdade entram etapa por etapa (veja `docs/arquitetura.md`). Primeiro acesso: `docs/primeiro-acesso.md`.

## Estrutura

```
apps/desktop          Programa Windows (Tauri 2 + React + TypeScript + Vite)
apps/desktop/src-tauri  Lado Rust do programa (cofre do Windows, leitura de páginas, atualização)
apps/redirecionador   Cloudflare Worker dos links curtos (clique + redirecionamento)
packages/contratos    Tipos compartilhados (lojas, canais)
packages/nucleo       Regras puras e testadas (ler link, reconhecer loja)
supabase/migrations   Banco (tabelas, RLS, views)
supabase/tests        Testes de isolamento e integridade
docs/                 Arquitetura, decisões e instalação
```

Os pacotes `lojas`, `canais` e `arte` são criados nas etapas em que passam a ter código.

## Comandos

| Comando | O que faz |
|---|---|
| `pnpm install` | Instala tudo |
| `pnpm dev` | Abre o programa em modo desenvolvimento (com recarga automática) |
| `pnpm test` | Testes TypeScript de todos os pacotes (Vitest) |
| `pnpm test:rust` | Testes do lado Rust (precisa de `pnpm --filter @central/desktop build` antes) |
| `pnpm test:banco` | Aplica as migrações num Postgres limpo e testa isolamento e integridade (precisa de `DATABASE_URL` local) |
| `pnpm typecheck` | Confere os tipos de todos os pacotes |
| `pnpm build:windows` | Gera o instalador `.exe` (só no Windows) |

O que instalar no Windows para desenvolver: veja [`docs/instalacao.md`](docs/instalacao.md).

## Instalador sem instalar nada

Cada pull request roda o GitHub Actions, que testa e gera o instalador. Para baixar: aba **Actions** → execução do PR → **Artifacts** → `instalador-windows`.
