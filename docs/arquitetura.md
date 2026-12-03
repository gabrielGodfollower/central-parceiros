# Programa de divulgação de ofertas — Arquitetura (v1)

Arquitetura aprovada em 02/12/2026. Decisões e mudanças: `docs/decisoes.md`.
Nome provisório: **central-parceiros** (troca fácil depois).

---

## 1. Visão geral

```
┌──────────────── PC (Windows) ─────────────────┐          ┌──────── Nuvem (24h, grátis) ────────┐
│  Programa "central-parceiros" (Tauri 2)       │          │                                      │
│  • cola link → identifica loja/produto        │  HTTPS   │  Supabase (Postgres + Auth + RLS)    │
│  • troca pela SUA tag, cria link curto  ──────┼─────────▶│   ofertas, links, canais, cliques... │
│  • gera texto + arte (feed e story)           │          │                ▲                     │
│  • envia: Telegram (API oficial)              │          │                │ grava clique         │
│  • WhatsApp: copiar texto + arte              │          │  Redirecionador (Cloudflare Worker)  │
│  • dashboard (lê do Supabase, tempo real)     │          │   seudominio.com/abc12 → loja        │
│  • tokens dos bots no Cofre do Windows        │          │                ▲                     │
└───────────────────────────────────────────────┘          └────────────────┼─────────────────────┘
                                                                            │ clique
                                                           seguidor no story/grupo/canal
```

- **O PC opera**, a **nuvem conta**. Com o PC desligado, o link curto continua redirecionando e registrando o clique.
- Sem site para operar: toda a operação é no programa. A nuvem só tem o redirecionador e o banco.

## 2. Tecnologias e por quê

| Parte | Escolha | Motivo |
|---|---|---|
| Programa Windows | **Tauri 2** + React + TypeScript + Vite | Instalador leve (~10 MB, não é Electron), você já usa no PIT Studio, telas modernas em React. |
| Visual | CSS próprio com variáveis (tema escuro/claro), ícones Lucide | Mesmo estilo que você usa no PIT PROMOS, sem dependência pesada. |
| Banco | **Supabase** (projeto novo, separado do PIT PROMOS) | Postgres + login + Realtime para o dashboard. Plano grátis. |
| Redirecionador 24h | **Cloudflare Workers** no seu domínio | Grátis até 100 mil cliques/dia, roda no mundo todo (rápido no Brasil), domínio próprio sem custo extra. Os cliques chegando também mantêm o Supabase grátis ativo (ele pausa após 7 dias sem uso). |
| Credenciais | Cofre do Windows (Credential Manager) via `keyring` no Rust | Token dos bots e chaves de API nunca vão para o banco nem para o código. |
| Leitura de produto | Rust (`reqwest`) no programa + APIs oficiais quando existem | Sem bloqueio de CORS e sem servidor no meio. |
| Artes | **Satori + resvg** (mesmo motor do bot conversor) | Moldes escritos como componentes, PNG nítido em 1200×1000 (feed) e 1080×1920 (story). |
| Testes | Vitest (núcleo e Worker), testes do Rust com `cargo test` | Regras de link e texto 100% testáveis sem abrir o programa. |
| Instalador e atualização | GitHub Actions → instalador `.exe` (NSIS) + atualização automática (`tauri-plugin-updater` via GitHub Releases) | Mesmo fluxo que o PIT Studio já tem. |

**Custo:** só o domínio (~R$ 40 a 70 por ano num .com.br). O resto fica no plano grátis.

## 3. Lojas: como cada uma vira "seu link"

| Loja | Link de afiliado | Dados do produto |
|---|---|---|
| **Shopee** | API oficial de Afiliados (`generateShortLink` com sub_id por canal) | Mesma API (`productOfferV2`: nome, preço, imagem, comissão) |
| **Amazon** | Link limpo `/dp/ASIN?tag=SUA-TAG` (uma tag por canal, se quiser) | API oficial da Amazon quando a conta tiver acesso; senão leitura da página |
| **Mercado Livre** | Parâmetros `matt_word`/`matt_tool` da sua conta (já feito em `meuAfiliado.ts`) | Leitura da página / API pública de itens |
| **Magalu** | promoter_id/partner_id do Divulgador (já feito em `meuAfiliado.ts`) | Leitura da página |

O código de limpeza e troca de link vem do PIT PROMOS (`lib/meuAfiliado.ts`, `lib/conferirPost.ts`, `lib/meusLinksApi.ts`) e do bot conversor (`lib/limpeza.js`), adaptado para um pacote sem dependências e com testes.

## 4. Canais de envio

Só **Telegram e WhatsApp** (Discord fora, decisão de 2026-12-02). Dá pra adicionar outro canal depois com um arquivo em `packages/canais`.

| Canal | Como | Observação |
|---|---|---|
| **Telegram** | Bot API oficial (bot admin no canal/grupo) | Foto + legenda + botão "Ver oferta". Vários canais. |
| **WhatsApp** | **Copiar texto + salvar/copiar arte** e abrir o WhatsApp Desktop | A API oficial de grupos só cria grupos novos de **até 8 pessoas**, exige Conta Comercial Oficial e não posta em grupos grandes já existentes nem em Canais. Automação não oficial dá ban. O módulo fica preparado para ligar a API oficial se a Meta liberar mais. |
| **Instagram stories** | Arte 1080×1920 pronta + link curto copiado | A influencer posta e coloca o adesivo de link. |

Cada envio gera um link curto **por canal** (ex.: `/abc12-tg`, `/abc12-zap`, `/abc12-st`), então o dashboard sabe de onde veio cada clique.

## 5. Banco de dados (Supabase)

- `organizacoes` — cada operação (a parceria atual, futuras influencers)
- `membros` — usuário ↔ organização, com papel (admin, editor)
- `perfis` — quem divulga dentro da organização
- `tags_afiliado` — tags/IDs de cada loja por perfil
- `lojas` — Amazon, Shopee, ML, Magalu... (regras e padrões de URL)
- `canais` — destino (tipo telegram/whatsapp/stories, nome, id do chat/webhook; **sem token**)
- `ofertas` — produto, preço, preço antigo, cupom, imagem, loja, perfil, texto final
- `links` — código curto, destino final, oferta, canal
- `publicacoes` — o que foi enviado, quando, para qual canal, status/erro
- `cliques` — link, data/hora, canal, origem (referer), país/estado, aparelho (sem guardar IP inteiro)
- Views para o dashboard: cliques por dia, por oferta, por canal, top produtos

Segurança: login por e-mail no programa, RLS por perfil (cada influencer só vê o que é dela; vocês veem tudo). O Worker usa uma chave própria que só consegue ler `links` e inserir em `cliques`.

## 6. Estrutura das pastas

```
central-parceiros/
├─ apps/
│  ├─ desktop/                 # programa Windows
│  │  ├─ src/                  # telas React
│  │  │  ├─ telas/             # Dashboard, NovaOferta, Gerador, Canais, Historico, Relatorios, Config
│  │  │  ├─ componentes/       # menu lateral, cards, editor de texto, prévia da arte
│  │  │  └─ servicos/          # supabase, envio, arte, cofre
│  │  └─ src-tauri/            # Rust: cofre do Windows, leitura de páginas, atualização
│  └─ redirecionador/          # Cloudflare Worker (link curto + clique)
├─ packages/
│  ├─ nucleo/                  # TS puro e testado: detectar loja, limpar link, trocar tag, montar texto
│  ├─ lojas/                   # um adaptador por loja (shopee, amazon, mercadolivre, magalu)
│  ├─ canais/                  # um adaptador por canal (telegram, whatsapp-copiar)
│  └─ arte/                    # moldes Satori (feed, story) + fontes
├─ supabase/
│  ├─ migrations/              # tabelas, views, RLS
│  └─ seed.sql                 # lojas e um perfil de teste
├─ docs/                       # como instalar, configurar tags e canais, publicar o Worker
└─ .github/workflows/          # testes + instalador Windows
```

Para crescer: loja nova = um arquivo em `packages/lojas`; canal novo = um arquivo em `packages/canais`; influencer nova = um registro em `perfis`.

## 7. Etapas

1. Estrutura do projeto (monorepo, CI de testes)
2. Banco de dados (migrações + RLS + views)
3. Redirecionador + rastreamento (Worker, testes, publicar)
4. Programa desktop (menu lateral, login, telas base)
5. Sistema de afiliados (lojas, tags, links curtos por canal)
6. Textos e artes (editáveis, feed e story)
7. Envio (Telegram, WhatsApp copiar)
8. Dashboard e relatórios
9. Testes completos
10. Instalador Windows + atualização automática

Cada etapa sai num pull request com testes e instruções de como conferir.

## 8. O que precisa de você

- Nome do projeto e do repositório.
- Uma conta grátis na Cloudflare e, quando quiser, o domínio. Até lá o Worker funciona num endereço `*.workers.dev`.
- Criar (ou me deixar criar) o projeto novo no Supabase.
- Na hora dos testes: suas tags (Amazon, ML, Magalu), credenciais da API da Shopee, token de um bot de Telegram de teste.
