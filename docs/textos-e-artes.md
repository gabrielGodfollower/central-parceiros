# Textos e artes (Etapa 6)

Na tela **Nova oferta**, depois de ler o link do produto, o programa monta a arte e o texto de cada canal.
Preço, cupom e selo de desconto saem de **uma conta só** (`calcularOferta`, em `packages/nucleo`): a arte,
o texto e o resumo da tela nunca discordam. O desconto é arredondado para baixo (36,49% vira 36%).

## O que a pessoa faz

1. **Nome, Preço, Preço antes e Cupom.** "Preço antes" é opcional: o selo "36% OFF" e o preço riscado só
   aparecem quando ele é maior que o preço.
2. **Foto do produto.** Três jeitos: copiar a foto na página da loja (botão direito → Copiar imagem) e colar
   com **Ctrl+V** na tela; arrastar o arquivo para a janela; ou **Escolher foto**. A foto é reduzida para no
   máximo 1.200 px e fica só no computador (não vai para a nuvem). Sem foto, o cartão mostra "Foto do produto".
3. **Modelo:** Estúdio (fundo azul-escuro) ou Editorial (claro). Vale para as três abas.
4. **Stories:** "Sua frase (opcional)" entra na arte, embaixo do nome. O espaço vazio entre o cupom e o
   rodapé é para o adesivo do link, que se coloca no Instagram.
5. **WhatsApp e Telegram:** o texto já vem pronto e pode ser editado. Quando o link do canal é gerado, ele
   entra sozinho no texto (também no texto editado). "Voltar ao texto automático" desfaz a edição.
   "Copiar texto" só liga depois de gerar o link, para nunca sair texto com "(gere o link do canal)".
6. **Salvar ... em PNG** grava em **Imagens › Vitrine Studio** (story 1080×1920, arte 1200×1000).
   Nunca apaga arte antiga: se o nome já existe, vira `nome-2.png`. "Mostrar na pasta" abre o Explorador
   com o arquivo selecionado.
7. **Copiar arte** põe o PNG na área de transferência: no WhatsApp ou no Telegram, cole a imagem com Ctrl+V
   e depois cole o texto.

"Publicidade · link de afiliada" vai sempre na arte (com o nome da loja) e no texto.

**Amazon** (regra da loja, ver `docs/regras-das-lojas.md`): preço, "preço antes" e selo não vão para a arte nem para o
texto; no lugar entra "Veja o preço na Amazon". A declaração de associado entra no rodapé da arte e no fim do texto. A
tela avisa para usar foto própria do produto. As regras ficam em `REGRAS_LOJA` (`packages/nucleo/src/oferta.ts`).

## Como funciona por dentro

| Parte | Onde | O que faz |
|---|---|---|
| Moldes | `packages/arte/src/moldes.ts` | Desenho do story e do feed (objetos no formato do Satori) |
| SVG | Satori (`satori/standalone`) | Prévia na tela: sai em milissegundos |
| PNG | resvg (WebAssembly) | O mesmo SVG vira PNG no tamanho exato (~0,4 s) |
| Fontes | `packages/arte/fontes` | Teko e Outfit (licença OFL), vão junto com o programa |
| Yoga | `packages/arte/wasm/yoga.wasm` | Motor de layout do Satori, carregado como arquivo (ver `LEIA-ME.txt`) |
| Foto | `apps/desktop/src/servicos/arte.ts` | Converte a imagem colada em JPEG com fundo branco |
| Salvar | `apps/desktop/src-tauri/src/arte.rs` | Grava em Imagens › Vitrine Studio; a tela só manda o nome e o PNG |

O desenhista só carrega quando a primeira prévia é pedida, para o programa abrir rápido.

**Segurança.** A tela não escolhe caminho: manda um nome com letras minúsculas, números e hífen, e o lado
Rust monta o caminho dentro da pasta das artes, confere que os bytes são PNG (até 25 MB) e grava sem
sobrescrever. "Mostrar na pasta" só aceita arquivos dessa pasta. A regra de segurança da janela (CSP) ganhou
só `'wasm-unsafe-eval'`, que libera WebAssembly e **não** libera `eval` de JavaScript.

## Testes

- `packages/nucleo/tests/oferta.test.ts`: conta do desconto, textos do WhatsApp e do Telegram.
- `packages/arte/tests/arte.test.ts`: PNG no tamanho certo nos 4 formatos e modelos, identificação de
  publicidade sempre presente, preço e selo iguais aos da conta, e o Yoga igual ao do satori instalado.
- `apps/desktop/src/App.test.tsx`: prévia, preço antes, textos com o link, salvar, copiar, foto (escolher,
  Ctrl+V, arrastar) e mensagens de erro.
- `apps/desktop/src-tauri/src/arte.rs`: nomes aceitos e recusados, só PNG, não sobrescreve.

## Fica para depois

O "Abrir no celular" (QR code) está em `docs/abrir-no-celular.md`.

- Buscar a foto e o preço sozinhos pelo link: depende de API oficial de cada loja.
