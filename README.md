# Vitrine Studio (repositório central-parceiros)

Programa para Windows que transforma um link de produto em oferta pronta para divulgar: troca pela tag de afiliado, gera texto e arte, envia para o Telegram, prepara o WhatsApp e os Stories, e conta os cliques 24 horas por dia num redirecionador na nuvem.

> Situação: **pronto para apresentar (modo demonstração)**. Login, as 7 telas com números de verdade (cliques por dia, canal, oferta e loja), grupos e canais por perfil, links curtos por canal, arte e textos prontos para salvar e copiar, o story aberto no celular por QR code, a publicação no canal do Telegram pelo bot oficial e "Já publiquei" / "Marcar onde enviei" registrando cada publicação. O redirecionador de cliques já está no ar. Para apresentar sem contas: botão **Ver demonstração** na tela de entrar (`docs/modo-demonstracao.md`). Primeiro acesso: `docs/primeiro-acesso.md`. Lojas: `docs/lojas-e-afiliados.md`. Textos e artes: `docs/textos-e-artes.md`. Celular: `docs/abrir-no-celular.md`. Telegram: `docs/telegram.md`.

## Estrutura

```
apps/desktop          Programa Windows (Tauri 2 + React + TypeScript + Vite)
apps/desktop/src-tauri  Lado Rust do programa (cofre do Windows, API da Shopee, bot do Telegram, abrir link encurtado, salvar arte)
apps/redirecionador   Cloudflare Worker dos links curtos (clique + redirecionamento)
packages/contratos    Tipos compartilhados (lojas, canais)
packages/nucleo       Regras puras e testadas (ler link, reconhecer loja, código do link curto, preço, textos)
packages/lojas        Um adaptador por loja: limpar link, dados de afiliado, montar o seu link
packages/arte         Moldes da arte (story e feed), fontes e geração de SVG/PNG (Satori + resvg)
supabase/migrations   Banco (tabelas, RLS, views)
supabase/tests        Testes de isolamento e integridade
docs/                 Arquitetura, decisões e instalação
```

O pacote `canais` é criado na etapa em que passa a ter código.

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
