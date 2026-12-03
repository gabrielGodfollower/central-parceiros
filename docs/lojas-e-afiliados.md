# Lojas e afiliados

Tudo já funciona sem conta de afiliado: o programa lê o link, limpa o afiliado de outra pessoa e mostra o que falta.
Quando vocês tiverem as contas, é só preencher **Configurações → Lojas e afiliados** (por perfil). Nada de código.

## O que cada loja pede

| Loja | O que preencher | Onde achar | Como sai o link |
|---|---|---|---|
| **Amazon** | Tag de associado (ex.: `suatag-20`). Opcional: uma tag por canal | Associados Amazon, no topo do site. Tags extras em "Gerenciar IDs de rastreamento" | **Direto** na Amazon: `amazon.com.br/dp/CODIGO?tag=SUA-TAG`. A Amazon pede que o público veja que vai para a Amazon, então não passa pelo link curto. Cliques e vendas por canal aparecem no relatório da Amazon (por isso a tag por canal) |
| **Mercado Livre** | Etiqueta (`matt_word`) e ID da ferramenta (`matt_tool`) | Gere um link no portal de afiliados e abra o link longo: copie o que vem depois de `matt_word=` e `matt_tool=` | Link curto do redirecionador → produto com os seus `matt_word`/`matt_tool` |
| **Magalu** | `promoter_id` e `partner_id` | Gere um link de produto no Parceiro Magalu e copie os dois valores | Link curto → produto no formato do portal, com os seus códigos |
| **Shopee** | App ID da API + senha da API (Secret) | Portal de afiliados da Shopee → Open API. O acesso é pedido à Shopee e pode levar alguns dias | Link curto → link oficial `s.shopee.com.br/...` gerado pela API, com o canal e o código do link curto nos sub_ids (aparecem no relatório de conversões da Shopee) |

A senha da API da Shopee fica **só no Cofre do Windows** do computador onde foi digitada (Gerenciador de Credenciais,
`com.centralparceiros.app` → `loja-shopee-<perfil>`). Ela não vai para o banco nem volta para a tela: quem fala com a
Shopee é o lado Rust do programa. Em outro computador, digite de novo.

## Enquanto a API da Shopee não sai

Gere o link no portal de afiliados da Shopee, cole na **Nova oferta**, clique em **Ler produto** e marque
"O link que colei já é o meu link de afiliado". O programa usa o link como está, dentro do link curto (os cliques
continuam contados por canal). Vale para qualquer loja.

## Link curto

Cada link curto tem 5 letras/números sorteados e o canal: `k7m2p-st` (Stories), `-wa` (WhatsApp), `-tg` (Telegram).
Sem `i`, `l`, `o`, `0` e `1`, que confundem. Um link por publicação: para outro post do mesmo produto, **Gerar outro link**.

Endereço atual: `https://central-parceiros-links.steep-hall-a84b.workers.dev/<código>`. Com domínio próprio, troca em
`apps/desktop/src/servicos/config.ts` (`ENDERECO_LINKS`).

## Segurança

- O banco só aceita link e oferta que levem a uma loja atendida (Shopee, Amazon, Mercado Livre, Magalu e os
  encurtadores oficiais delas). Mesmo com uma conta invadida, o redirecionador não vira atalho para site de golpe.
- Link encurtado (`amzn.to`, `meli.la`, `s.shopee.com.br`...) é aberto pelo programa só até descobrir a loja: segue os
  redirecionamentos e para no primeiro endereço de loja, sem baixar a página.
- Trocar a tag depois não muda links já gerados: a atribuição usada fica gravada em cada link.

## Como conferir

1. Configurações → Lojas e afiliados → **Editar** Mercado Livre → preencha qualquer etiqueta e ID de teste → **Salvar**.
2. Nova oferta → cole um link de produto do Mercado Livre → **Ler produto** → escreva o nome → **Gerar link do Stories**.
3. Abra o link curto no navegador: deve cair no produto com `matt_word`/`matt_tool` de teste.
4. Troque para a aba WhatsApp e gere de novo: outro código, terminado em `-wa`.
