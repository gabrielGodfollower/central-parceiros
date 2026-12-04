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
| **Mercado Livre** | Parâmetros `matt_word`/`matt_tool` da sua conta (já feito em `meuAfiliado.ts`), link direto com etiqueta opcional por canal | Leitura da página / API pública de itens |
| **Magalu** | promoter_id/partner_id do Divulgador (já feito em `meuAfiliado.ts`) | Leitura da página |
| **Shein** | Link gerado no painel de afiliado da Shein, colado como está (sem API) | Digitados por ela |

O código de limpeza e troca de link vem do PIT PROMOS (`lib/meuAfiliado.ts`, `lib/conferirPost.ts`, `lib/meusLinksApi.ts`) e do bot conversor (`lib/limpeza.js`), adaptado para um pacote sem dependências e com testes.

## 4. Canais de envio

Só **Telegram, WhatsApp e Stories** (Discord fora, decisão de 02/12/2026). Outro canal depois = um arquivo em `packages/canais`.

A tela Nova oferta abre no canal que o perfil mais usa (para a parceira: **Stories**), com abas Stories / WhatsApp / Telegram. Cada aba já traz o link do próprio canal e a ação dela.

| Canal | Como | Observação |
|---|---|---|
| **Stories** | Arte 1080×1920 + link do adesivo. **Abrir no celular**: QR code que abre uma página temporária (24 h, servida pelo redirecionador) só com "Salvar imagem" e "Copiar link do adesivo" | O PNG sai sem o guia do adesivo; o adesivo clicável é colocado no Instagram. |
| **WhatsApp** | **Copiar texto + salvar arte** | A API oficial de grupos só cria grupos novos de **até 8 pessoas** e exige Conta Comercial Oficial. Automação não oficial dá ban. |
| **Telegram** | Bot API oficial (bot admin no canal) | Foto + legenda + botão "Ver oferta". Guarda o ID da mensagem. |

Situação de cada publicação (sem prometer o que não aconteceu):
- Telegram: **Publicado** só com a confirmação do bot (guarda o ID da mensagem). Se a conexão cair depois do envio: **Envio incerto**, e o programa pede para conferir antes de tentar de novo.
- WhatsApp: **Texto copiado** → **Envio confirmado** quando a pessoa marca "Já mandei".
- Stories: **Arte salva** (no PC ou no celular).

Arte e texto: preço com o cupom na mesma frase ("R$ 189,90 com o cupom X"); preço, texto e selo de desconto saem do mesmo cálculo; "Publicidade · link de afiliada" sempre na imagem e no texto; frase opcional da parceira no story.

## 5. Banco de dados (Supabase)

- `organizacoes` — cada operação (a parceria atual, futuras influencers)
- `membros` — usuário ↔ organização, com papel (admin, editor)
- `membro_perfil` — quais perfis cada membro pode ver/operar (vocês operam vários; cada parceira só os dela)
- `perfis` — quem divulga dentro da organização (com fuso horário, para o "hoje" do dashboard)
- `tags_afiliado` — tags/IDs de cada loja por perfil
- `lojas` — Amazon, Shopee, ML, Magalu, Shein
- `canais` — tipo (telegram/whatsapp/stories) por perfil; `destinos` — cada canal/grupo concreto ("WhatsApp · Grupo 1"), **sem token**
- `ofertas` — produto, preço, preço antigo, cupom, imagem, loja, perfil
- `links` — oferta, perfil, canal de atribuição, URL afiliada emitida, modo **`direto`** (ex.: Amazon) ou **`redirecionado`**, identificador da loja (sub_id/tag) e `slug` opcional (único quando existe). A atribuição usada fica congelada: trocar a tag depois não reescreve o histórico.
- `publicacoes` — destino, link usado, texto final, preço e cupom divulgados, horário, situação (publicado, envio incerto, texto copiado, envio confirmado, arte salva, falhou) e ID da mensagem no Telegram
- `cliques` — link, horário, ID único do evento (evita contar duas vezes), classificação (**acesso válido** ou **prévia automática** de Telegram/WhatsApp/robô), origem, país, tipo de aparelho; sem IP inteiro; retenção definida
- Views (com `security_invoker = true`, respeitando a RLS): cliques por dia (no fuso do perfil), por oferta, por canal, top produtos. Links diretos aparecem como "sem medição própria".

Segurança: login por e-mail no programa; RLS por organização **e** por perfil (`membro_perfil`), aplicada também às views. Teste de aceite: entrar como parceira A e conferir que nem a lista nem os totais incluem B. O Worker usa a chave pública do Supabase + um segredo próprio e só consegue chamar `registrar_clique` (registra o clique e devolve o destino); sem chave administrativa.

Resiliência do redirecionador: o Worker mantém uma cópia dos destinos (Workers KV). Se o Supabase cair durante um story grande, o link continua levando à loja e o clique fica numa fila no KV, enviada a cada 10 minutos quando o banco voltar. Publicação e detalhes: `docs/publicar-redirecionador.md`.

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
7. Envio (Telegram, WhatsApp copiar). Feito: marcar onde publicou (manual), cadastro de grupos e canais e publicação pelo bot oficial do Telegram (`docs/telegram.md`).
8. Dashboard e relatórios. Feito, com modo demonstração (`docs/modo-demonstracao.md`).
9. Testes completos
10. Instalador Windows + atualização automática

Cada etapa sai num pull request com testes e instruções de como conferir.

## 8. O que precisa de você

- Nome do projeto e do repositório.
- Uma conta grátis na Cloudflare e, quando quiser, o domínio. Até lá o Worker funciona num endereço `*.workers.dev`.
- Criar (ou me deixar criar) o projeto novo no Supabase.
- Na hora dos testes: suas tags (Amazon, ML, Magalu), credenciais da API da Shopee, token de um bot de Telegram de teste.
