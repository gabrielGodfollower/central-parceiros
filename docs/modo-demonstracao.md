> **Removido em 04/12/2026** (pedido do Pit): o programa abre só com login de verdade. O código dos dados de exemplo
> (`servicos/demonstracao.ts`) ficou só para a prévia visual de desenvolvimento (`previa.html`).

# Modo demonstração e números (Etapas 7 e 8, primeira parte)

Para apresentar o programa antes de existirem contas de afiliado, grupos e o primeiro acesso.

## Como abrir

1. Abra o programa. Na tela **Entrar**, embaixo do login, tem o quadro **Demonstração**.
2. Em "Nome que aparece na arte" escreva o @ que deve sair no cabeçalho da arte (ex.: `@ana.ofertas`). Pode
   deixar em branco: sai `@parceira`.
3. Clique em **Ver demonstração**. O programa abre com 7 ofertas, 4 canais, publicações e cliques de exemplo.
4. A faixa **Demonstração** fica no alto o tempo todo. **Sair da demonstração** volta para o login.

## O que é de verdade e o que é exemplo

| Parte | Na demonstração |
|---|---|
| Ofertas, canais, publicações e cliques | Exemplos fixos (os mesmos números toda vez), só na memória. Somem ao sair. |
| Nova oferta: ler link, gerar link, arte, texto | Funciona como no real, mas a oferta e o link ficam só na memória. |
| Salvar story/arte em PNG, copiar arte e texto | De verdade (o arquivo vai para Imagens › Vitrine Studio). |
| "Já publiquei" e "Marcar onde enviei" | Funcionam e aparecem em Publicações e nos números. |
| Dados de afiliado | Exemplos (Amazon, Mercado Livre e Magalu preenchidos; Shopee não). O que mudar nas Configurações vale só até sair. |
| API da Shopee, senhas no Cofre, Abrir no celular | Desligados, com aviso. Nada sai do computador. |

O link curto que aparece na demonstração tem o formato real, mas não existe no redirecionador: não divulgue.

## Telas de números (valem também no modo real)

- **Dashboard**: ofertas criadas, cliques medidos, publicações e canais no período (hoje, 7 ou 30 dias),
  cliques por dia, por canal, ofertas com mais cliques e publicações recentes.
- **Ofertas**: cada oferta com canais, cliques dos últimos 30 dias e última publicação. Amazon mostra "No
  relatório da Amazon": link direto, sem contador próprio.
- **Publicações**: uma linha por grupo ou canal onde a oferta saiu, com a situação e os cliques do link.
- **Relatórios**: cliques por dia, por oferta, por canal e por loja. Vendas e comissão continuam nos relatórios
  de cada loja.
- **Canais**: grupos do WhatsApp e canais do Telegram de cada perfil. Remover só desativa: as publicações
  antigas continuam com o nome.

Todas as contas saem de `apps/desktop/src/servicos/painel.ts` (funções puras, testadas), com o dia contado no
horário de Brasília. O modo real lê as mesmas linhas do Supabase (só cliques válidos, sem prévias e robôs).

## Marcar onde a oferta saiu

Depois de gerar o link do canal:

- **Stories → Já publiquei no Instagram**: registra no destino "Stories do Instagram" (criado sozinho na
  primeira vez).
- **WhatsApp → Marcar grupos onde enviei**: escolha os grupos (dá para adicionar um grupo novo ali mesmo). Cada
  grupo vira uma publicação.
- **Telegram → Marcar onde publiquei**: igual ao WhatsApp. O bot oficial do Telegram entra depois, quando o
  canal existir; até lá a publicação é manual.

A publicação fica como **Envio confirmado**, ligada ao link gerado. Gerou outro link: é outra publicação.
Nada é enviado para o WhatsApp ou para o Telegram pelo programa.

## Testes

- `apps/desktop/src/servicos/painel.test.ts`: períodos no fuso de Brasília, somas, ordem, nada inventado.
- `apps/desktop/src/servicos/demonstracao.test.ts`: dados repetíveis, regras do banco respeitadas, Amazon sem
  clique, o que fica desligado.
- `apps/desktop/src/App.test.tsx`: entrar e sair da demonstração, números no Dashboard, adicionar e remover
  grupo, "Já publiquei" e "Marcar onde enviei".
