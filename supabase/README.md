# Banco (Supabase)

Projeto Supabase exclusivo: `central-parceiros` (região São Paulo). Nada aqui é compartilhado com o PIT PROMOS.

- `migrations/`: uma migração por mudança, aplicada em ordem. Nunca editar uma migração já aplicada; criar outra.
- `tests/supabase_local.sql`: imita o mínimo do Supabase (papéis `anon`/`authenticated`, `auth.uid()`) para testar num Postgres comum. **Não rodar no projeto Supabase.**
- `tests/*.test.sql`: testes que rodam numa transação e desfazem tudo no fim.

Rodar os testes localmente: `DATABASE_URL=postgres://postgres@localhost:5432/postgres pnpm test:banco`.
Teste ponta a ponta do redirecionador (Worker + função SQL): `DATABASE_URL=... pnpm test:redirecionador`.

## Modelo

`organizacoes` → `membros` (papel admin/operador/parceira) → `membro_perfil` (quais perfis cada um vê) → `perfis`.
Por perfil: `tags_afiliado`, `destinos` (cada grupo/canal; sem token), `ofertas`, `links` (direto ou redirecionado, um por publicação a medir), `publicacoes` (o que saiu e a situação), `cliques` (gravados pelo redirecionador).
Views do dashboard (`v_cliques_por_dia`, `v_cliques_por_canal`, `v_cliques_por_oferta`, `v_historico_publicacoes`) usam `security_invoker`, então cada pessoa só soma o que pode ver.

## O que os testes garantem

- Parceira A vê só o perfil, as publicações e os 2 cliques dela; o sócio vinculado a A e B vê 9; ninguém vê outra organização.
- Prévia automática (Telegram/WhatsApp) não conta como clique; "hoje" usa o fuso do perfil.
- A parceira não se vincula a outro perfil, não move oferta para outro perfil e não grava clique.
- O banco recusa: destino de outro perfil, link de outro canal, link redirecionado sem slug, token em `destinos.config`, o mesmo clique duas vezes.
- Visitante sem login não lê nada.
- Redirecionador: chave errada é recusada (erro, sem revelar destino); chave curta não vale; link desativado não grava clique; o mesmo evento da fila não conta duas vezes; horário do futuro é corrigido; país/aparelho/origem inválidos são limpos; usuário logado não chama a função do Worker; visitante não lê o hash do segredo.

## Acesso do redirecionador

O Worker chama só `public.registrar_clique(p_chave, p_slug, p_evento, p_tipo, ...)`, com a chave pública. A função confere o segredo (só o hash fica em `privado.redirecionador_chave`), grava o clique e devolve `url` e `ativo`. Como gerar o segredo: `docs/publicar-redirecionador.md`.
