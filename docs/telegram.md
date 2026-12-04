# Publicar no Telegram pelo bot oficial

O canal do Telegram é o espelho da Comunidade do WhatsApp. Com o bot ligado, o Vitrine Studio publica a arte e o
texto da oferta no canal com um clique e já registra a publicação. Tudo pela **Bot API oficial do Telegram**
(`api.telegram.org`): nada de conta pessoal automatizada.

## Ligar o bot (uma vez por computador)

1. No Telegram, abra o **@BotFather**, mande `/newbot` e escolha o nome e o @ do bot (precisa terminar em `bot`,
   ex.: `achadinhos_da_jose_bot`). Ele responde com o **token** (`123456789:AA...`).
2. No canal: **Administradores › Adicionar administrador**, procure o bot e deixe ligado **Publicar mensagens**.
   As outras permissões podem ficar desligadas.
3. No Vitrine Studio: **Canais › Telegram**. Se o canal ainda não estiver na lista, use **Adicionar canal**.
   Depois clique em **Ligar o bot**, cole o @ do canal (ou o link `t.me/...`) e o token, e clique em
   **Conferir e ligar**.

O programa confere no Telegram se o bot existe, se o @ é mesmo de um canal e se o bot pode publicar nele. Se
faltar a permissão, ele diz qual passo falta.

Não mande o token por chat nem por e-mail. Quem tiver o token publica no canal em nome do bot. Se o token vazar,
mande `/revoke` no @BotFather e cole o token novo no programa.

## Publicar uma oferta

Na **Nova oferta**, aba **Telegram**:

1. Gere o link do Telegram (o texto leva o link curto, que conta os cliques; na Shopee, Amazon e Mercado Livre vai o link direto da loja).
2. Confira a arte e o texto. Com a foto, o Telegram aceita até **1.024 caracteres** de texto; o contador fica
   embaixo do texto.
3. **Publicar no Telegram** mostra o canal, a arte e o texto. **Publicar agora** manda na hora.

O resultado fica em **Publicações**:

| Situação | Quando |
|---|---|
| Publicado | O Telegram confirmou e devolveu o número da mensagem. |
| Envio incerto | A internet caiu no meio do envio. Confira no canal antes de publicar de novo. |
| Falhou | O Telegram recusou (token, permissão, texto longo...). O motivo aparece na tela e em Publicações. |

Com o mesmo link, o botão não publica duas vezes. Para outro post do mesmo produto, gere outro link (assim os
cliques ficam separados).

Sem o bot, continua valendo copiar a arte e o texto, colar no canal e usar **Marcar onde publiquei**.

## Segurança

- O token fica no **Cofre do Windows** (`com.centralparceiros.app` › `telegram-<perfil>`), um por perfil. A tela
  grava e pergunta se existe, mas não consegue ler o token de volta. Ele não vai para o banco, para o GitHub nem
  para a nuvem.
- Quem fala com o Telegram é o lado Rust do programa. A tela manda só o @ do canal, o texto e o PNG da arte.
- No banco, o destino guarda só o @ do canal (`destinos.config.chat`), e o banco recusa qualquer `token` ali.

## Testes

- `apps/desktop/src-tauri/src/telegram.rs`: token, @ do canal, pedido multipart, limite de 1.024, respostas e
  erros do Telegram em português, envio incerto.
- `apps/desktop/src/App.test.tsx`: ligar o bot, bot sem permissão, publicar, falha, envio incerto, texto longo.
