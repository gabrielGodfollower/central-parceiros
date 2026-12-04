# Lojas e afiliados

Regras de cada loja para quem opera as contas dela: `docs/regras-das-lojas.md`.

Tudo já funciona sem conta de afiliado: o programa lê o link, limpa o afiliado de outra pessoa e mostra o que falta.
Quando vocês tiverem as contas, é só preencher **Configurações → Lojas e afiliados** (por perfil). Nada de código.

## O que cada loja pede

| Loja | O que preencher | Onde achar | Como sai o link |
|---|---|---|---|
| **Amazon** | Tag de associado (ex.: `suatag-20`). Opcional: uma tag por canal | Associados Amazon, no topo do site. Tags extras em "Gerenciar IDs de rastreamento" | **Direto** na Amazon: `amazon.com.br/dp/CODIGO?tag=SUA-TAG`. A Amazon pede que o público veja que vai para a Amazon, então não passa pelo link curto. Cliques e vendas por canal aparecem no relatório da Amazon (por isso a tag por canal) |
| **Mercado Livre** | Etiqueta (`matt_word`) e ID da ferramenta (`matt_tool`). Opcional: uma etiqueta por canal | Gere um link no portal de afiliados e abra o link longo: copie o que vem depois de `matt_word=` e `matt_tool=`. Etiquetas extras são criadas no painel do Mercado Livre | **Direto** no Mercado Livre: produto com os seus `matt_word`/`matt_tool`. Segundo os guias, os termos proíbem encurtar o link ou esconder que ele leva ao Mercado Livre, então não passa pelo link curto. Cliques e vendas por canal aparecem no painel do Mercado Livre (por isso a etiqueta por canal) |
| **Magalu** | `promoter_id` e `partner_id` | Gere um link de produto no Parceiro Magalu e copie os dois valores | Link curto → produto no formato do portal, com os seus códigos |
| **Shopee** | App ID da API + senha da API (Secret) | Portal de afiliados da Shopee → Open API. O acesso é pedido à Shopee e pode levar alguns dias | **Direto**: link oficial `s.shopee.com.br/...` gerado pela API, com o canal e um código da publicação nos sub_ids (aparecem no relatório de conversões da Shopee). Os termos da Shopee (2.2 e 4.4) pedem o link de afiliado sem alteração e visível, então não passa pelo link curto |
| **Shein** | Nada | Não há o que cadastrar: o link de afiliado só sai do painel da Shein | Link curto → o link do painel dela (`shein.top/...`, `onelink.shein.com/...` ou `br.shein.com/...?url_from=...`), exatamente como foi colado |

A senha da API da Shopee fica **só no Cofre do Windows** do computador onde foi digitada (Gerenciador de Credenciais,
`com.centralparceiros.app` → `loja-shopee-<perfil>`). Ela não vai para o banco nem volta para a tela: quem fala com a
Shopee é o lado Rust do programa. Em outro computador, digite de novo.

## Enquanto a API da Shopee não sai

Gere o link no portal de afiliados da Shopee, cole na **Nova oferta**, clique em **Ler produto** e marque
"O link que colei já é o meu link de afiliado". O programa usa o link como está (na Shopee, na Amazon e no Mercado
Livre vai direto; nas outras, dentro do link curto). Vale para qualquer loja.

## Shein: o link vem do painel

A Shein não tem API nem um código que dê para pôr num link comum: o link de afiliado só sai do painel oficial, e link
copiado direto do site ou do app **não dá comissão**. Então, para cada produto:

1. No painel de afiliado da Shein (`br.shein.com/affiliate`, já logada): **Ferramentas → Gerador de link** → cole o link do
   produto → **Gerar link** → copie o link gerado.
2. Na **Nova oferta**, cole esse link e clique em **Ler produto**.
3. Gere o link de cada canal como nas outras lojas. O programa usa o link do painel como está, dentro do link curto: os cliques
   continuam contados por canal, e o link curto só redireciona, sem mexer nos parâmetros dela.

Se o link colado parecer o comum do site (`br.shein.com/...` sem `url_from`), o programa avisa antes e depois de gerar. É só
um aviso: confira no painel. Vendas e comissão da Shein aparecem no relatório do painel dela.

## Link curto

Cada link curto tem 5 letras/números sorteados e o canal: `k7m2p-st` (Stories), `-wa` (WhatsApp), `-tg` (Telegram).
Sem `i`, `l`, `o`, `0` e `1`, que confundem. Um link por publicação: para outro post do mesmo produto, **Gerar outro link**.

Endereço atual: `https://central-parceiros-links.steep-hall-a84b.workers.dev/<código>`. Com domínio próprio, troca em
`apps/desktop/src/servicos/config.ts` (`ENDERECO_LINKS`).

## Segurança

- O banco só aceita link e oferta que levem a uma loja atendida (Shopee, Amazon, Mercado Livre, Magalu, Shein e os
  encurtadores oficiais delas). Mesmo com uma conta invadida, o redirecionador não vira atalho para site de golpe.
- Link encurtado (`amzn.to`, `meli.la`, `s.shopee.com.br`...) é aberto pelo programa só até descobrir a loja: segue os
  redirecionamentos e para no primeiro endereço de loja, sem baixar a página.
- Trocar a tag depois não muda links já gerados: a atribuição usada fica gravada em cada link.

## Como conferir

1. Configurações → Lojas e afiliados → **Editar** Magalu → preencha qualquer `promoter_id` e `partner_id` de teste → **Salvar**.
2. Nova oferta → cole um link de produto do Magalu → **Ler produto** → escreva o nome → **Gerar link do Stories**.
3. Abra o link curto no navegador: deve cair no produto com `promoter_id`/`partner_id` de teste.
4. Troque para a aba WhatsApp e gere de novo: outro código, terminado em `-wa`.

## Ler produto: nome, preço e foto automáticos

Desde 04/12/2026 o "Ler produto" também abre a página do produto (pelo programa, como um navegador) e preenche o que
estiver vazio: nome, preço, preço antes e foto. O que não vier fica para preencher à mão, e a tela diz o que faltou.

- **Amazon, Mercado Livre, Magalu, Shein**: leem o bloco de preço da própria página e os dados estruturados.
- **Shopee**: a página quase não traz dados sem o navegador rodar; costuma vir só nome e foto. O preço da Shopee vem
  completo quando a API de afiliados da Josi for liberada (consulta de produto da API).
- A loja pode mudar a página ou pedir captcha; aí o programa avisa e nada é inventado.
- O programa só abre páginas das lojas atendidas e fotos dos servidores delas (`apps/desktop/src-tauri/src/pagina.rs`);
  a leitura dos dados fica em `packages/lojas/src/pagina.ts`.
