# Publicar o redirecionador (links curtos)

O redirecionador é o pedaço que fica no ar 24h na Cloudflare: recebe o clique no link curto,
conta o clique e manda a pessoa para a loja. Tudo pelo navegador, sem instalar nada.
Leva uns 10 minutos, uma vez só.

## O que você vai precisar

- Conta grátis na Cloudflare (sem cartão).
- Acesso ao Supabase do projeto `central-parceiros` e ao repositório no GitHub.

## Passo 1 · Cloudflare: token e ID da conta

1. Entre em <https://dash.cloudflare.com>. Na primeira vez em **Workers & Pages**, a Cloudflare pede
   para escolher um subdomínio `workers.dev` (ex.: `pitpromos`). Escolha e confirme.
2. Copie o **Account ID**: fica na página inicial de **Workers & Pages**, na coluna da direita
   (ou na barra de endereço: `dash.cloudflare.com/<ACCOUNT_ID>/...`).
3. Crie o token: ícone de perfil → **My Profile** → **API Tokens** → **Create Token**.
   Em **Policies**, clique em **Edit Cloudflare Workers** (13 permissions). Se pedir a conta, marque a sua;
   se pedir zonas, deixe **All zones**. Validade pode ficar **No expiration** e o filtro de IP vazio.
   **Continue to summary** → **Create Token**. Copie o token (ele só aparece uma vez).

## Passo 2 · Supabase: gerar o segredo do redirecionador

No Supabase do projeto `central-parceiros` → **SQL Editor** → cole e rode:

```sql
-- Gera um segredo novo, guarda só o hash dele e mostra o segredo UMA vez.
with s as (
  select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') as segredo
), gravado as (
  insert into privado.redirecionador_chave (hash)
  select encode(sha256(convert_to(segredo, 'UTF8')), 'hex') from s
  on conflict (id) do update set hash = excluded.hash, trocada_em = now()
  returning 1
)
select segredo as copie_para_o_github from s, gravado;
```

Copie o valor de `copie_para_o_github` (64 letras e números). Ele não fica guardado em lugar
nenhum além do GitHub: se perder, é só rodar de novo e atualizar o secret (o antigo para de valer).

## Passo 3 · GitHub: guardar os 3 secrets

No repositório → **Settings** → **Secrets and variables** → **Actions** → **New repository secret**,
um de cada vez:

| Nome | Valor |
|---|---|
| `CLOUDFLARE_API_TOKEN` | token do passo 1.3 |
| `CLOUDFLARE_ACCOUNT_ID` | ID do passo 1.2 |
| `CHAVE_REDIRECIONADOR` | segredo do passo 2 |

## Passo 4 · Publicar

No repositório → **Actions** → **Publicar redirecionador** → **Run workflow**.

O processo roda os testes, publica e confere sozinho:
- `/saude` responde com `"configurado": true`;
- um código que não existe dá 404 (isso prova que o Worker conversou com o Supabase usando o segredo certo).

No fim, o resumo da execução mostra o endereço, algo como
`https://central-parceiros-links.<seu-subdominio>.workers.dev`. Abra `<endereço>/saude` no navegador
para ver com os próprios olhos.

Para publicar de novo depois de uma mudança, é só repetir o passo 4.

## Domínio próprio (quando comprar)

1. Coloque o domínio na Cloudflare (**Add a domain**, plano Free) e troque os DNS no registro.br.
2. Em `apps/redirecionador/wrangler.toml`, acrescente:
   ```toml
   routes = [{ pattern = "seudominio.com.br", custom_domain = true }]
   ```
3. Rode o passo 4. O endereço `workers.dev` continua funcionando junto.

## Se algo der errado

| Sintoma | Causa provável | O que fazer |
|---|---|---|
| Falha em "Conferir os secrets" | Secret faltando ou com nome diferente | Confira os 3 nomes do passo 3 |
| Erro de autenticação ao publicar | Token sem permissão ou de outra conta | Refaça o passo 1.3 com o modelo *Edit Cloudflare Workers* |
| "You need to register a workers.dev subdomain" | Passo 1.1 não foi feito | Abra **Workers & Pages** e escolha o subdomínio |
| "O Supabase recusou o segredo" | Secret diferente do último SQL rodado | Rode o passo 2 de novo e atualize `CHAVE_REDIRECIONADOR` |
| Link abre "Não deu para abrir agora" | Supabase fora do ar ou pausado | O plano grátis pausa após 7 dias sem uso; reative no painel do Supabase |

## Como funciona (resumo técnico)

- O Worker usa a **chave pública** (publishable) do Supabase + o segredo acima. Ele não tem chave
  administrativa: só consegue chamar `public.registrar_clique`, que registra o clique e devolve o destino.
- Cópia dos links no Workers KV: com o Supabase fora, link já usado continua funcionando e o clique
  vai para uma fila; o agendamento (a cada 10 min) envia a fila quando o Supabase voltar.
- Prévias do Telegram/WhatsApp/Facebook e robôs são gravados à parte e não entram nos totais.
- Não guarda IP nem o endereço completo de onde a pessoa veio (só o domínio, ex.: `l.instagram.com`).
- Limites do plano grátis (por dia): 100 mil cliques; 1 mil gravações no KV (links novos ou alterados
  + cliques que caíram na fila). Se o Supabase ficar fora num pico, os links continuam funcionando,
  mas a fila guarda no máximo ~1 mil cliques por dia.
- Aviso esperado no painel do Supabase (Security Advisor): "Public Can Execute SECURITY DEFINER
  Function" em `registrar_clique`. É de propósito: a função é a porta do Worker e recusa qualquer
  chamada sem o segredo.
