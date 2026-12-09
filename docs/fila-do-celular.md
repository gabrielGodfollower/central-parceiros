# Fila do celular

Para postar fora do PC (à noite, por exemplo): de dia você prepara as ofertas no programa e põe na fila.
Na hora de postar, abre a fila no celular e cada oferta já tem a arte e os textos do WhatsApp e do Telegram,
prontos para mandar.

## O que a pessoa faz

1. **No PC, na Nova oferta**, abas **WhatsApp** ou **Telegram**: preencha o produto como sempre e clique em
   **Pôr na fila do celular**. O programa:
   - gera o link do WhatsApp e o do Telegram que ainda faltarem (cada canal conta clique separado);
   - manda a arte (formato feed) para a nuvem;
   - guarda a oferta na fila deste computador.
2. Repita para quantas ofertas quiser (até 40).
3. **Na tela Fila do celular** (menu lateral): confira a lista, tire o que não quer e clique em
   **Abrir fila no celular**. Aparece um QR code.
4. **No celular**, aponte a câmera para o QR code (ou mande o link para você mesmo e salve nos favoritos).
   Cada oferta tem:
   - **Enviar no WhatsApp**: abre o compartilhar do celular com a arte e o texto. Escolha o WhatsApp e o grupo
     de avisos da Comunidade.
   - **Texto do Telegram** › **Enviar no Telegram**: o mesmo, com o texto do Telegram. Escolha o canal.
   - **Copiar texto**: se o texto não for junto com a imagem (acontece em alguns celulares), cole na legenda.
   - **Marcar como postada**: a oferta fica apagada e o contador do topo sobe. Fica guardado só nesse celular.

## Validade

- A **arte** fica 24 horas na nuvem, contadas de quando entrou na fila. Oferta que vence em menos de 1 hora
  sai da fila sozinha.
- A **página do celular** vale 24 horas desde que você clicou em "Abrir fila no celular".
- Oferta posta na fila **depois** de abrir no celular não aparece na página já aberta: clique de novo em
  "Abrir fila no celular" para um QR code novo.

## O que ainda não faz

- "Marcar como postada" no celular **não** grava em Publicações (o celular não tem login). Os cliques contam
  normalmente, porque cada canal tem o próprio link.
- O Telegram pelo celular é pelo compartilhar, não pelo bot (o token do bot fica só no Cofre do PC).

## Como funciona por dentro

| Parte | Onde | O que faz |
|---|---|---|
| Fila no PC | `apps/desktop/src/servicos/fila.ts` | Lista no `localStorage` do programa, por perfil, sem as vencidas |
| Envio | `apps/desktop/src/servicos/celular.ts` (`enviarImagem`, `enviarFila`) | Sobe `<código>.png` (arte) e `<código>.json` (`{ tipo: 'fila', itens }`) para a pasta `celular` |
| Botão | `apps/desktop/src/telas/NovaOferta.tsx` | "Pôr na fila do celular" nas abas WhatsApp e Telegram |
| Tela | `apps/desktop/src/telas/FilaCelular.tsx` | Lista, tirar, esvaziar e QR code |
| Página | `apps/redirecionador/src/celular.ts` | `/f/<código>`: página; `/f/pagina.js`: script; a arte usa `/c/<código>/story.png` |

Usa a mesma pasta e as mesmas regras de segurança do [Abrir no celular](abrir-no-celular.md): nome sorteado
de 128 bits, sem listagem, só quem opera um perfil sobe, nada de chave no Worker. A página confere a lista
(no máximo 40 ofertas, textos até 4.096 caracteres, nomes de arquivo e códigos no formato certo) e escapa
todo texto. Não precisa de migração nova.

## Depois do merge

Publique o Worker de novo: **Actions → Publicar redirecionador → Run workflow** (passo 4 de
`docs/publicar-redirecionador.md`). Em `/saude`, a versão passa a ser `0.5.0`. Sem isso, o QR code abre
"não encontrado".

## Testes

- `apps/desktop/src/servicos/fila.test.ts`: ordem, perfis, vencidas, limite de 40, dado estragado.
- `apps/desktop/src/servicos/celular.test.ts`: `enviarImagem` e `enviarFila`.
- `apps/desktop/src/App.test.tsx`: pôr na fila (gera os dois links, sobe a arte, não repete) e a tela da fila.
- `apps/redirecionador/tests/celular.test.ts`: rotas, página, itens estragados, validade, script.
- `scripts/testar-redirecionador.sh`: página da fila no runtime da Cloudflare.
