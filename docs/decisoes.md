# Decisões de arquitetura

Registro curto do que foi decidido e por quê. Mudança de stack só com nova entrada aqui, aprovada.

| Data | Decisão | Motivo |
|---|---|---|
| 02/12/2026 | Programa Windows em **Tauri 2 + React + TypeScript + Vite** | Instalador leve, telas modernas, acesso ao Cofre do Windows. Mesmo stack do PIT Studio. |
| 02/12/2026 | Operação só no programa; nuvem só para links e cliques | Não depender de site para operar; contar cliques com o PC desligado. |
| 02/12/2026 | **Supabase** exclusivo (separado do PIT PROMOS) | Postgres + Auth + RLS + Realtime no plano grátis; nada misturado com o PIT. |
| 02/12/2026 | **Cloudflare Workers** para o redirecionador | Grátis até 100 mil requisições/dia, domínio próprio, rápido no Brasil. |
| 02/12/2026 | Canais do MVP: **Telegram, WhatsApp (copiar), Stories** | Discord fora por decisão do Pit. WhatsApp sem automação: API oficial de grupos só cria grupos de até 8 pessoas; automação não oficial dá ban. |
| 02/12/2026 | Multi-organização desde o início (`organizacoes`, `membros`) | Barato agora, caro depois; prepara outras influencers. Sem cobrança no MVP. |
| 02/12/2026 | Regras das lojas num **arquivo versionado com testes e fonte**, não em tabela | Uma única fonte da verdade. |
| 02/12/2026 | Sem `eventos_clique`, `estatisticas_diarias` e `tarefas_publicacao` no MVP | Views resolvem no volume inicial; entram quando o volume pedir. |
| 02/12/2026 | Fila (Cloudflare Queues) decidida na etapa 3 | Depende de caber no plano grátis. Ver 03/12: KV + agendamento. |
| 02/12/2026 | **pnpm** workspaces, TypeScript 6, Vitest 5 | Monorepo sem duplicar dependências; um `pnpm test` roda tudo. |
| 03/12/2026 | Nova oferta abre no canal principal do perfil (Stories para a parceira), com abas por canal | O story é onde ela vende; cada aba já leva o link certo do canal. |
| 03/12/2026 | "Abrir no celular" por QR code (página temporária no redirecionador) | O story é postado do celular; evita improviso para passar arte e link do PC. Não é site para operar. |
| 03/12/2026 | Links com modo `direto` ou `redirecionado` | Amazon exige que o público saiba que vai para a Amazon; nela o link é direto e o clique é medido no relatório da loja. |
| 03/12/2026 | `membro_perfil`, `destinos` separado de `canais`, `publicacoes` com o que foi divulgado | Quem vê cada perfil, cada grupo como destino próprio, histórico fiel. |
| 03/12/2026 | Situações honestas: "Texto copiado" ≠ "Envio confirmado"; "Envio incerto" no Telegram | O painel não mostra sucesso que não aconteceu e evita post duplicado. |
| 03/12/2026 | Cliques com ID único e filtro de prévia automática | Telegram e WhatsApp abrem o link sozinhos para montar a prévia; isso não pode inflar o dashboard. |
| 03/12/2026 | Worker com cópia dos links ativos (KV) | Link já divulgado não pode parar se o Supabase falhar. Limites grátis: Workers 100 mil req/dia, KV 100 mil leituras/dia, Queues 10 mil operações/dia, Supabase 500 MB e pausa por inatividade. |
| 03/12/2026 | Preço, selo e texto saem do mesmo cálculo; "Publicidade · link de afiliada" na arte | Evita selo errado (ex.: 36%, não 37%) e segue a orientação da Senacon de identificação clara. |
| 03/12/2026 | Um link por publicação a medir (não por oferta + canal) | Dois stories do mesmo produto em dias diferentes precisam de números separados. |
| 03/12/2026 | Sem tabela `canais`: `destinos.tipo` (stories, whatsapp, telegram) | Os três canais são fixos; menos uma tabela. |
| 03/12/2026 | Integridade por chaves compostas (perfil/organização, destino/link/canal) | O banco recusa publicação com destino ou link de outro perfil, mesmo se o programa errar. |
| 03/12/2026 | Funções `pode_ver_perfil`, `eh_membro`, `eh_admin` (security definer) nas políticas | Regras curtas, iguais em todas as tabelas, sem recursão de RLS. |
| 03/12/2026 | Só admin concede acesso a perfis (`membro_perfil`) | A parceira não consegue se dar acesso a outro perfil. |
| 03/12/2026 | Imagens do QR no Supabase Storage (não R2) | R2 pede cartão mesmo no plano grátis. Entra na etapa 6. |
| 03/12/2026 | "Copiar link para a parceira" ao lado do QR; envio da peça pelo bot do Telegram como opcional; PWA só quando ela montar ofertas pelo celular | Revisão da escolha de plataforma (Tauri + nuvem + página temporária mantida). |
| 03/12/2026 | Worker fala com o banco por **uma função** (`registrar_clique`) com chave pública + segredo próprio (só o hash no banco) | Sem chave administrativa na Cloudflare. A função registra o clique e devolve o destino numa ida só; sem o segredo, recusa. Aviso do Security Advisor sobre função `security definer` para `anon` é esperado. |
| 03/12/2026 | Sem Cloudflare Queues: fila de cliques no próprio KV (`P:<evento>`) + agendamento a cada 10 min | Uma peça a menos. O clique só vai para a fila quando o Supabase falha; cabe no limite grátis (1 mil gravações/dia). Se o volume crescer, Workers Paid (US$ 5/mês) ou Queues. |
| 03/12/2026 | Cópia do link no KV só é regravada quando o destino muda | KV grátis aceita 1 mil gravações/dia, e cada clique já confere o destino atual no banco. |
| 03/12/2026 | Clique em link desativado não é gravado (página "Essa oferta acabou") | O número no dashboard é de quem chegou na loja. |
| 03/12/2026 | Publicação do Worker pelo GitHub Actions (botão "Run workflow") | Sem terminal nem instalação no PC; os 3 secrets ficam no GitHub e na Cloudflare, nunca no código. |
| 03/12/2026 | Teste ponta a ponta no CI: Worker no runtime da Cloudflare (`wrangler dev`) + função SQL num Postgres | Pegou um erro que os testes de unidade não pegavam (o runtime recusa exports que não sejam handlers). |
| 03/12/2026 | Nome de apresentação **Vitrine Studio** (monograma VS) e visual aprovado pelo Pit (prévia do ChatGPT) | Só o que a pessoa vê muda; repositório, identificador do app (`com.centralparceiros.app`) e chaves internas continuam. |
| 03/12/2026 | Programa sem números de demonstração: telas vazias explicam o que vai aparecer | Número inventado no dashboard confunde e pode virar argumento errado com a parceira. |
| 03/12/2026 | Login por e-mail e senha (Supabase Auth) com sessão no Cofre do Windows, em pedaços de 1.000 caracteres | O Cofre aceita no máximo 2.560 bytes por credencial; a sessão do Supabase pode passar disso. Contas criadas pelo admin, cadastro aberto desligado. |
| 03/12/2026 | Diálogo único (`<dialog>` nativo) com cores do tema | Corrige o modal preto com texto escuro da prévia e dá Esc, foco preso e volta do foco de graça. |
| 03/12/2026 | Shopee pela API oficial chamada **do lado Rust**; senha da API no Cofre, por perfil, sem caminho de volta para a tela | A tela grava e pergunta se existe, mas não lê a senha. Os comandos `cofre_*` da tela só aceitam a sessão do login (`sb-...`). |
| 03/12/2026 | Link curto `xxxxx-st/wa/tg`: 5 caracteres sorteados (sem i, l, o, 0, 1) + canal | Fácil de ler e conferir; o canal aparece no próprio link. Sorteio criptográfico, sem viés. |
| 03/12/2026 | Banco só aceita link e oferta de loja atendida (regra no próprio banco) | O redirecionador é público: conta invadida não pode criar atalho para site de golpe. |
| 03/12/2026 | "O link que colei já é o meu link de afiliado" | Usar o link do portal da loja enquanto a API não é liberada (Shopee pode levar dias). |
| 03/12/2026 | Link encurtado aberto pelo programa só até achar a loja | Descobre o produto sem baixar a página da loja nem simular navegador. |
| 03/12/2026 | Mudou nome, preço ou cupom depois de gerar um link: o próximo link vai para uma oferta nova | Os links já divulgados continuam ligados aos dados que estavam valendo quando foram gerados. |
| 03/12/2026 | Arte desenhada no próprio programa: Satori gera o SVG da prévia e o resvg (WebAssembly) transforma o mesmo SVG em PNG | Prévia em milissegundos, PNG igual ao que a prévia mostra, funciona sem internet e é testada em Node. |
| 03/12/2026 | Foto do produto por Ctrl+V, arrastar ou escolher arquivo; reduzida a 1.200 px, JPEG com fundo branco, só no PC | Sem baixar a página da loja (nada de raspagem) e sem problema de CORS ou WebP. A foto não vai para a nuvem. |
| 03/12/2026 | PNG salvo em Imagens › Vitrine Studio pelo lado Rust, sem sobrescrever; a tela manda só nome (`a-z0-9-`) e bytes PNG | A tela não consegue gravar nem abrir nada fora dessa pasta. |
| 03/12/2026 | CSP ganha só `'wasm-unsafe-eval'`; Yoga do Satori carregado como arquivo (cópia do que o satori embute) | Libera WebAssembly sem liberar `eval`. O satori, sozinho, faz `fetch` de `data:` (bloqueado pela CSP) e o `yoga.wasm` solto no pacote 0.18.3 veio corrompido; um teste confere a cópia. |
| 03/12/2026 | Texto de cada canal editável; o link entra sozinho (também no texto editado); "Copiar texto" só depois do link | Nunca sai texto com "(gere o link do canal)" ou com link de outro canal. |
| 03/12/2026 | "Preço antes" opcional; selo e preço riscado só quando ele é maior que o preço | Não mostra desconto que não existe. |
| 03/12/2026 | Cabeçalho da arte "Ofertas da <apelido do perfil>" | Cada perfil sai com o próprio nome, sem configurar nada. |
| 03/12/2026 | Janela com `dragDropEnabled: false` | Sem isso o Tauri segura o arquivo arrastado e a tela não recebe a foto. |
| 03/12/2026 | "Abrir no celular" (QR) em PR separado, depois da Etapa 6 | Precisa de Storage, página temporária no Worker e migração; PR menor para revisar. |
| 03/12/2026 | Story no celular por pasta pública do Storage com nome sorteado (128 bits), sem listagem; só o dono vê e apaga | Sem chave no Worker e sem página de login no celular. A imagem e o link vão ser públicos no Instagram de qualquer jeito. |
| 03/12/2026 | Página `/c/<código>` no próprio redirecionador, imagem servida pelo Worker | Mesmo endereço da página: "Salvar imagem" (compartilhar com arquivo) funciona sem liberar outro site na CSP. |
| 03/12/2026 | Validade de 24 h pela data de gravação do Storage; o programa apaga os vencidos da conta a cada envio | Data que o programa não controla. Sem agendamento novo na nuvem. |
| 03/12/2026 | Link do adesivo só aparece se for link curto do próprio redirecionador ou `https` de loja atendida | Conta invadida não transforma a página em atalho para golpe. |
| 03/12/2026 | "Abrir no celular" só liga depois de gerar o link do Stories; mesma arte e mesmo link reabrem o mesmo QR | A página sempre leva o link certo, e clicar de novo não enche a pasta. |
| 03/12/2026 | QR code pela biblioteca `uqr`, desenhado como SVG na tela, preto no branco também no tema escuro | Biblioteca pequena e sem dependências; câmera lê melhor preto no branco. |
| 03/12/2026 | Modo demonstração separado, aberto pela tela de entrar, com faixa fixa "Demonstração" | Apresentar antes de existirem contas e grupos. A regra de não inventar número continua no modo real: os exemplos só existem na demonstração, na memória, e somem ao sair. |
| 03/12/2026 | Na demonstração ficam desligados Shopee, senhas no Cofre e "Abrir no celular"; salvar e copiar a arte são de verdade | Nada sai do computador e nenhuma integração é simulada. |
| 03/12/2026 | Números calculados no programa a partir das linhas cruas (`painel.ts`), não por views novas | O modo real e a demonstração mostram exatamente as mesmas contas, testadas sem banco. Limite: 30 dias de cliques por leitura. |
| 03/12/2026 | Dia contado no horário de Brasília | Clique às 23h30 de Brasília é do dia certo, não do dia seguinte em UTC. |
| 03/12/2026 | "Já publiquei" / "Marcar onde enviei" gravam `envio_confirmado` por destino, ligados ao link gerado | Cada grupo conta separado. O programa não envia nada para WhatsApp ou Telegram: é anotação de quem publicou. Bot oficial do Telegram fica para quando o canal existir. |
| 03/12/2026 | Remover grupo ou canal só desativa | As publicações antigas continuam com o nome e o banco não perde a ligação. |
| 04/12/2026 | Telegram pela Bot API oficial, chamada do lado Rust; token no Cofre por perfil, sem caminho de volta para a tela | Mesmo cuidado da senha da Shopee. O banco guarda só o @ do canal. |
| 04/12/2026 | Texto do Telegram vai como legenda da foto, sem formatação (`parse_mode`) e com limite de 1.024 caracteres conferido antes | Uma mensagem só por oferta; sem risco de o Telegram recusar por marcação quebrada. |
| 04/12/2026 | Queda de rede depois de mandar vira "Envio incerto", não "Falhou" | Evita publicar duas vezes sem conferir o canal. |
| 04/12/2026 | Publicar pelo bot pede confirmação e não repete com o mesmo link | Sai na hora para todo mundo; cada post tem o próprio link curto para os cliques. |
| 04/12/2026 | Shein entra como loja, com o link colado do painel dela dentro do link curto | Ela já tem conta na Shein e o público é de moda. A Shein não tem API nem código para pôr num link comum: só o painel gera link que dá comissão. O link curto só redireciona, então os parâmetros dela chegam intactos. |
| 04/12/2026 | `shein.top` não é aberto pelo programa como os outros encurtadores | É o link de afiliado dela: abrir pelo programa pode contar como clique na Shein, e o endereço final não muda nada no link gerado. |
| 04/12/2026 | Mercado Livre com link direto, como a Amazon, e etiqueta opcional por canal | Guias dos termos do programa dizem que é proibido encurtar o link ou esconder que ele leva ao Mercado Livre. Perder o clique no nosso painel custa menos que perder comissão; o painel do Mercado Livre separa os canais pela etiqueta. |
| 04/12/2026 | Link da Shein que parece o comum do site só gera aviso, não bloqueia | Não há lista oficial dos formatos do painel; bloquear um formato desconhecido travaria o trabalho dela. |
| 04/12/2026 | Shopee com link **direto** (sem o link curto), código da publicação nos sub_ids | Termos da Shopee 2.2 e 4.4: link de afiliado sem alteração e visível. Pit escolheu no card. Cliques da Shopee ficam só no relatório da Shopee. |
| 04/12/2026 | Modo demonstração tirado do login | O programa já está em uso de verdade; os dados de exemplo ficam só na prévia visual de desenvolvimento. |
| 04/12/2026 | Sem restrições de regra na tela: Amazon com preço e foto, Shopee com nome na arte, sem avisos | Pit: "vamos fazer tudo com base no trabalho normal"; se der problema, conversam com a loja. Ficam: link direto (Amazon, ML, Shopee) e a declaração da Amazon. |
