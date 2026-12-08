# Abrir no celular (Etapa 6b)

O story é postado do celular, mas a arte e o link nascem no programa. O botão **Abrir no celular** leva os
dois para o celular sem improviso: mostra um QR code, e a câmera do celular abre uma página com o story
para salvar e o link do adesivo para copiar.

## O que a pessoa faz

1. Na tela **Nova oferta**, aba **Stories**, gere o link do Stories (a página leva o link do adesivo, então o
   botão só liga depois disso).
2. Clique em **Abrir no celular**. O programa manda o story para a nuvem e mostra o QR code.
3. Aponte a câmera do celular para o QR code. A página tem:
   - **Salvar imagem**: no iPhone e no Android abre o "compartilhar" com a imagem (lá tem "Salvar imagem");
     onde isso não existe, baixa o arquivo. Tocar e segurar na imagem também salva.
   - **Copiar link do adesivo**.
   - O passo a passo: crie o story com a imagem, toque em adesivos, escolha **Link** e cole.
4. Se for a parceira quem vai postar, use **Copiar link para a parceira** e mande pelo WhatsApp: ela abre a
   mesma página no celular dela.

A página vale **24 horas**. Clicar de novo em "Abrir no celular" com a mesma arte e o mesmo link reabre o
mesmo QR code (não manda de novo). Mudou a arte ou gerou outro link: manda um novo.

## Como funciona por dentro

| Parte | Onde | O que faz |
|---|---|---|
| Pasta temporária | Supabase Storage, pasta `celular` (migração `20261203050000_celular.sql`) | Guarda `<código>.png` (o story) e `<código>.json` (link do adesivo, nome do arquivo) |
| Envio | `apps/desktop/src/servicos/celular.ts` | Sorteia o código, sobe os dois arquivos e apaga os vencidos da própria conta |
| QR code | `apps/desktop/src/componentes/QrCode.tsx` (biblioteca `uqr`) | Desenha o QR em SVG, sempre preto no branco |
| Página | `apps/redirecionador/src/celular.ts` | `/c/<código>`: página; `/c/<código>/story.png`: a imagem; `/c/pagina.js`: o script da página |

## Segurança

- **Ninguém acha a página sem o link.** O código tem 128 bits sorteados (22 letras e números), e a pasta não
  pode ser listada: só o dono vê e apaga os próprios arquivos. A imagem e o link vão ser públicos no
  Instagram de qualquer jeito.
- **Só quem opera um perfil sobe arquivo**, só PNG e JSON, até 10 MB, com nome no formato do código. Não dá
  para sobrescrever (não há regra de atualização). Visitante anônimo não sobe nem lista nada.
- **O link do adesivo é conferido na página:** só aparece se for um link curto do próprio redirecionador ou
  um link `https` de loja atendida. Qualquer outro some, e a página mostra só a imagem.
- **24 horas contadas pelo Storage** (data de gravação do arquivo), não pelo programa.
- **Sem chave nenhuma no Worker para isso:** ele lê o endereço público do Storage. A página não carrega nada
  de outro site (CSP com `default-src 'none'`, imagem e script só do próprio endereço) e não é indexada.
- A foto do produto continua só no computador: o que sobe é o story pronto.

## Depois do merge

O Worker precisa ser publicado de novo para ganhar a página: **Actions → Publicar redirecionador → Run
workflow** (passo 4 de `docs/publicar-redirecionador.md`). Em `/saude`, a versão passa a ser `0.4.0` (ou mais nova: `0.5.0` já traz também a [fila do celular](fila-do-celular.md)).
A migração do Storage já foi aplicada no Supabase.

## Testes

- `supabase/tests/celular.test.sql`: regras da pasta (quem sobe, quem vê, quem apaga, nomes recusados).
- `apps/redirecionador/tests/celular.test.ts`: rotas, validade de 24 h, link do adesivo, imagem, erros.
- `scripts/testar-redirecionador.sh`: página e imagem no runtime da Cloudflare, com um Storage imitado.
- `apps/desktop/src/servicos/celular.test.ts`: código sorteado, envio, limpeza, mensagens, QR code.
- `apps/desktop/src/App.test.tsx`: botão, diálogo com QR, "Copiar link para a parceira", reabrir sem
  mandar de novo e erro.
