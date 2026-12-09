import type { DadosArte, Imagem } from '@central/arte';
import { DA_LOJA, NOME_CANAL, NOME_LOJA, type CanalTipo } from '@central/contratos';
import { ADAPTADORES, lerPaginaProduto, linkComoEsta, lojaConfigurada, type DadosPorLoja, type ProdutoDaPagina } from '@central/lojas';
import { LINK_PENDENTE, REGRAS_LOJA, SELO_PUBLICIDADE, calcularOferta, lerPreco, nomeDeArquivo, textoTelegram, textoWhatsApp } from '@central/nucleo';
import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react';
import { Cabecalho } from '../componentes/Cabecalho.tsx';
import { Dialogo } from '../componentes/Dialogo.tsx';
import { LerLink } from '../componentes/LerLink.tsx';
import type { Pagina } from '../componentes/navegacao.ts';
import { QrCode } from '../componentes/QrCode.tsx';
import type { EnvioRegistro, Servicos } from '../servicos/afiliados.ts';
import type { Perfil } from '../servicos/autenticacao.ts';
import type { StoryNoCelular } from '../servicos/celular.ts';
import type { DestinoLinha } from '../servicos/painel.ts';
import { gerarLinkDoCanal, lerProduto, type Leitura, type LinkGerado } from '../servicos/gerarLink.ts';

// Ordem das abas: Stories primeiro (canal principal da parceira).
const ABAS: CanalTipo[] = ['stories', 'whatsapp', 'telegram'];
const NOME_ABA: Record<CanalTipo, string> = { ...NOME_CANAL, stories: 'Stories' };

const ACAO: Record<CanalTipo, { principal: string; confirmar: string; tamanho: string; formato: 'story' | 'feed' }> = {
  stories: { principal: 'Salvar story em PNG', confirmar: 'Já publiquei no Instagram', tamanho: '1080 × 1920', formato: 'story' },
  whatsapp: { principal: 'Salvar arte em PNG', confirmar: 'Marcar grupos onde enviei', tamanho: '1200 × 1000', formato: 'feed' },
  telegram: { principal: 'Salvar arte em PNG', confirmar: 'Marcar onde publiquei', tamanho: '1200 × 1000', formato: 'feed' },
};

type CanalTexto = 'whatsapp' | 'telegram';
const TEXTO_DO_CANAL: Record<CanalTexto, typeof textoWhatsApp> = { whatsapp: textoWhatsApp, telegram: textoTelegram };

type Aviso = { tipo: 'ok' | 'aviso' | 'erro'; texto: string };
type Salvo = { aba: CanalTipo; arquivo: string; caminho: string | null };
/** Publicação registrada com o link atual do canal (outro link gerado = outra publicação a marcar). */
type Registro = { linkId: string; nomes: string[]; publicado?: boolean };
/** Limite do Telegram para o texto que vai junto com a foto (contado como no JavaScript). */
const MAX_LEGENDA_TELEGRAM = 1024;
/** Nome do destino criado sozinho na primeira vez que a pessoa marca "Já publiquei no Instagram". */
const DESTINO_STORIES = 'Stories do Instagram';
/** Story já mandado para o celular: com a mesma arte e o mesmo link, o QR code reabre sem mandar de novo. */
type NoCelular = { dados: DadosArte; link: string; story: StoryNoCelular };
/** Reaproveita o envio anterior só se ainda faltar pelo menos 1 hora para a página expirar. */
const FOLGA_CELULAR_MS = 60 * 60 * 1000;

const dataEHora = (d: Date) => d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Baixa o PNG pelo navegador (fora do programa, onde não dá para gravar na pasta Imagens). */
function baixarArquivo(png: Uint8Array<ArrayBuffer>, arquivo: string) {
  const url = URL.createObjectURL(new Blob([png], { type: 'image/png' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = arquivo;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function NovaOferta(props: {
  perfil: Perfil | undefined;
  servicos: Servicos;
  link: string;
  aoMudarLink: (v: string) => void;
  irPara: (p: Pagina) => void;
}) {
  const { perfil, servicos } = props;
  const [aba, setAba] = useState<CanalTipo>('stories');
  const [frase, setFrase] = useState('');
  const [modelo, setModelo] = useState<'estudio' | 'editorial'>('estudio');

  const [leitura, setLeitura] = useState<Leitura | null>(null);
  const [lendo, setLendo] = useState(false);
  /** O que "Ler produto" conseguiu tirar da página da loja. */
  const [daPagina, setDaPagina] = useState<Aviso | null>(null);
  const [nome, setNome] = useState('');
  const [precoTexto, setPrecoTexto] = useState('');
  const [precoAntesTexto, setPrecoAntesTexto] = useState('');
  const [cupom, setCupom] = useState('');
  const [comoEsta, setComoEsta] = useState(false);
  const [ofertaId, setOfertaId] = useState<string | null>(null);
  const [gerados, setGerados] = useState<Partial<Record<CanalTipo, LinkGerado>>>({});
  const [gerando, setGerando] = useState(false);
  const [erroLink, setErroLink] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);

  const [imagem, setImagem] = useState<Imagem | null>(null);
  const [lendoFoto, setLendoFoto] = useState(false);
  const [erroFoto, setErroFoto] = useState<string | null>(null);
  const [arrastando, setArrastando] = useState(false);
  /** Texto do canal editado pela pessoa (sem edição, vale o texto automático). */
  const [textos, setTextos] = useState<Partial<Record<CanalTexto, string>>>({});
  const [textoCopiado, setTextoCopiado] = useState(false);
  const [previa, setPrevia] = useState<{ formato: 'story' | 'feed'; url: string } | null>(null);
  const [erroPrevia, setErroPrevia] = useState(false);
  const [ocupado, setOcupado] = useState<'salvar' | 'copiar' | 'celular' | 'telegram' | 'fila' | null>(null);
  /** Arte que já entrou na fila do celular (a mesma arte não entra duas vezes). */
  const [naFila, setNaFila] = useState<DadosArte | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [salvo, setSalvo] = useState<Salvo | null>(null);
  const [noCelular, setNoCelular] = useState<NoCelular | null>(null);
  const [qrAberto, setQrAberto] = useState(false);
  const [copiaParceira, setCopiaParceira] = useState<'ok' | 'erro' | null>(null);

  const [registros, setRegistros] = useState<Partial<Record<CanalTipo, Registro>>>({});
  const [registrando, setRegistrando] = useState(false);
  const [erroRegistro, setErroRegistro] = useState<string | null>(null);
  /** Diálogo "onde enviei" (WhatsApp e Telegram). */
  const [marcar, setMarcar] = useState<CanalTexto | null>(null);
  const [destinos, setDestinos] = useState<DestinoLinha[] | null>(null);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [novoDestino, setNovoDestino] = useState('');
  const [adicionando, setAdicionando] = useState(false);
  /** Bot do Telegram: token neste computador e canais com o bot ligado. */
  const [bot, setBot] = useState<{ token: boolean; canais: DestinoLinha[] } | null>(null);
  const [publicarAberto, setPublicarAberto] = useState(false);
  const [escolhidos, setEscolhidos] = useState<Set<string>>(new Set());
  const [resultadoTelegram, setResultadoTelegram] = useState<Aviso | null>(null);

  const [afiliados, setAfiliados] = useState<DadosPorLoja | null>(null);
  const [segredoShopee, setSegredoShopee] = useState(false);

  useEffect(() => {
    if (!perfil) return;
    let vivo = true;
    servicos.banco
      .carregarAfiliados(perfil.id)
      .then((d) => vivo && setAfiliados(d))
      .catch(() => vivo && setAfiliados({}));
    servicos.ponte
      .segredoExiste('shopee', perfil.id)
      .then((s) => vivo && setSegredoShopee(s))
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, [perfil, servicos]);

  // Bot do Telegram: confere ao abrir a aba (pode ter sido ligado em Canais).
  useEffect(() => {
    if (!perfil || aba !== 'telegram') return;
    let vivo = true;
    Promise.all([servicos.ponte.telegramTokenExiste(perfil.id), servicos.banco.listarDestinos(perfil.id)])
      .then(([token, todos]) => vivo && setBot({ token, canais: todos.filter((d) => d.tipo === 'telegram' && d.ativo && d.chat) }))
      .catch(() => vivo && setBot({ token: false, canais: [] }));
    return () => {
      vivo = false;
    };
  }, [perfil, servicos, aba]);

  const a = ACAO[aba];
  const story = aba === 'stories';
  const canalTexto: CanalTexto | null = aba === 'whatsapp' || aba === 'telegram' ? aba : null;
  const preco = lerPreco(precoTexto);
  const precoAntes = lerPreco(precoAntesTexto);
  const lido = leitura?.ok ? leitura : null;
  // O que foi divulgado: na Amazon o preço digitado não sai na arte nem no texto, então não é gravado como divulgado.
  const precoDivulgado = preco.ok && (!lido || REGRAS_LOJA[lido.loja].mostraPreco) ? preco.valor : null;
  // Shein: o link de afiliado só sai do painel da loja, então vale sempre o link colado.
  const usarColado = comoEsta || (!!lido && !!ADAPTADORES[lido.loja].soLinkColado);
  const gerado = gerados[aba];
  const cabecalhoArte = `Ofertas da ${perfil?.apelido?.trim() || perfil?.nome || 'parceira'}`;

  // Um cálculo só para arte, texto e selo: nunca discordam (desconto arredondado para baixo).
  const calculo = useMemo(
    () =>
      lido && preco.ok && precoAntes.ok
        ? calcularOferta({ nome: nome.trim() || 'Nome do produto', loja: lido.loja, preco: preco.valor, precoAnterior: precoAntes.valor, cupom: cupom || null })
        : null,
    // Depende do texto digitado: `preco` e `precoAntes` são objetos novos a cada desenho da tela.
    [lido, nome, precoTexto, precoAntesTexto, cupom],
  );

  const dadosArte = useMemo<DadosArte | null>(
    () => (calculo ? { formato: a.formato, modelo, cabecalho: cabecalhoArte, calculo, frase: a.formato === 'story' ? frase : null, imagem } : null),
    [calculo, a.formato, modelo, cabecalhoArte, frase, imagem],
  );

  // Prévia: o mesmo SVG que vira PNG, redesenhado um instante depois da última tecla.
  const urlAtual = useRef<string | null>(null);
  useEffect(() => {
    if (!dadosArte) return;
    let vivo = true;
    const espera = setTimeout(() => {
      servicos.arte
        .svg(dadosArte)
        .then((svg) => {
          if (!vivo) return;
          const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
          if (urlAtual.current) URL.revokeObjectURL(urlAtual.current);
          urlAtual.current = url;
          setPrevia({ formato: dadosArte.formato, url });
          setErroPrevia(false);
        })
        .catch(() => vivo && setErroPrevia(true));
    }, 150);
    return () => {
      vivo = false;
      clearTimeout(espera);
    };
  }, [dadosArte, servicos]);
  useEffect(
    () => () => {
      if (urlAtual.current) URL.revokeObjectURL(urlAtual.current);
    },
    [],
  );
  // A arte mudou: o aviso de "salvo" ou "copiada" era da arte anterior.
  useEffect(() => {
    setSalvo(null);
    setAviso(null);
    setResultadoTelegram(null);
  }, [dadosArte]);

  // Foto do produto: Ctrl+V em qualquer lugar da tela (menos texto colado dentro de um campo).
  const usarFotoRef = useRef<(arquivo: Blob) => void>(() => undefined);
  usarFotoRef.current = (arquivo: Blob) => {
    setLendoFoto(true);
    setErroFoto(null);
    servicos.arte
      .prepararFoto(arquivo)
      .then(setImagem)
      .catch((e: unknown) => setErroFoto(e instanceof Error ? e.message : 'Não consegui abrir essa imagem.'))
      .finally(() => setLendoFoto(false));
  };
  useEffect(() => {
    function colar(e: ClipboardEvent) {
      const dados = e.clipboardData;
      const arquivo = [...(dados?.files ?? [])].find((f) => f.type.startsWith('image/'));
      if (!arquivo) return;
      const alvo = e.target instanceof Element ? e.target : null;
      if (alvo?.closest('input, textarea') && dados?.types.includes('text/plain')) return;
      e.preventDefault();
      usarFotoRef.current(arquivo);
    }
    document.addEventListener('paste', colar);
    return () => document.removeEventListener('paste', colar);
  }, []);

  function temArquivo(e: DragEvent) {
    return [...e.dataTransfer.types].includes('Files');
  }

  function mudarLink(v: string) {
    props.aoMudarLink(v);
    setLeitura(null);
    setOfertaId(null);
    setGerados({});
    setComoEsta(false);
    setErroLink(null);
    setImagem(null);
    setDaPagina(null);
    setErroFoto(null);
    setTextos({});
    setSalvo(null);
    setAviso(null);
    setPrevia(null);
    setNoCelular(null);
    setRegistros({});
    setResultadoTelegram(null);
  }

  /** Mudou o produto depois de gerar um link: o próximo link vai para uma oferta nova, com os dados novos. */
  function mudarProduto(aplicar: () => void) {
    aplicar();
    setOfertaId(null);
  }

  async function ler() {
    setLendo(true);
    setErroLink(null);
    setDaPagina(null);
    try {
      const lida = await lerProduto(props.link, servicos.ponte);
      setLeitura(lida);
      if (lida.ok && servicos.ponte.disponivel) await preencherDaPagina(lida.loja, lida.url.toString());
    } finally {
      setLendo(false);
    }
  }

  /** Abre a página do produto e preenche o que estiver vazio: nome, preço, preço antes e foto. */
  async function preencherDaPagina(loja: Parameters<typeof lerPaginaProduto>[0], url: string) {
    let achado: ProdutoDaPagina;
    try {
      achado = lerPaginaProduto(loja, await servicos.ponte.lerPagina(url), url);
    } catch (e) {
      const motivo = e instanceof Error ? e.message : 'Não consegui abrir a página.';
      setDaPagina({ tipo: 'aviso', texto: `${motivo} Preencha o produto à mão.` });
      return;
    }
    const lidos: string[] = [];
    const reais = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (achado.nome) {
      setNome((n) => n.trim() ? n : achado.nome!);
      lidos.push('nome');
    }
    if (achado.preco !== null) {
      setPrecoTexto((t) => t.trim() ? t : reais(achado.preco!));
      lidos.push('preço');
    }
    if (achado.precoAnterior !== null) {
      setPrecoAntesTexto((t) => t.trim() ? t : reais(achado.precoAnterior!));
      lidos.push('preço antes');
    }
    if (achado.foto) {
      try {
        const foto = await servicos.ponte.baixarFoto(achado.foto);
        setImagem(await servicos.arte.prepararFoto(foto));
        lidos.push('foto');
      } catch {
        /* sem foto: a pessoa cola com Ctrl+V */
      }
    }
    const faltam = ['nome', 'preço', 'foto'].filter((c) => !lidos.includes(c));
    if (lidos.length === 0) setDaPagina({ tipo: 'aviso', texto: 'A página da loja não mostrou os dados do produto. Preencha à mão.' });
    else
      setDaPagina({
        tipo: faltam.length ? 'aviso' : 'ok',
        texto: `Peguei da página: ${lidos.join(', ')}.${faltam.length ? ` Falta: ${faltam.join(', ')}.` : ''} Confira antes de postar.`,
      });
  }

  // O que falta para gerar o link deste canal (null = pode gerar).
  let pendencia: { texto: string; config?: boolean } | null = null;
  if (lido) {
    const loja = lido.loja;
    if (!perfil) pendencia = { texto: 'Sua conta ainda não está ligada a nenhum perfil.' };
    else if (!usarColado && afiliados === null) pendencia = { texto: 'Carregando seus dados de afiliado…' };
    else if (!usarColado && !lojaConfigurada(loja, afiliados?.[loja]))
      pendencia = { texto: `Faltam seus dados de afiliado ${DA_LOJA[loja]}.`, config: true };
    else if (!usarColado && loja === 'shopee' && !servicos.ponte.disponivel)
      pendencia = { texto: 'A API da Shopee só funciona no programa instalado.' };
    else if (!usarColado && loja === 'shopee' && !segredoShopee)
      pendencia = { texto: 'A senha da API da Shopee não está guardada neste computador.', config: true };
    else if (!nome.trim()) pendencia = { texto: 'Escreva o nome do produto para gerar o link.' };
    else if (!preco.ok) pendencia = { texto: 'Confira o preço (ex.: 189,90).' };
    else if (!precoAntes.ok) pendencia = { texto: 'Confira o preço antes (ex.: 299,00) ou deixe em branco.' };
  }

  /** Gera o link de um canal. `oferta` evita criar duas ofertas quando gera mais de um canal seguido. */
  async function gerarLinkPara(canal: CanalTipo, oferta: { id: string | null }): Promise<LinkGerado> {
    if (!lido || !perfil || !preco.ok || !precoAntes.ok) throw new Error('Confira o produto antes de gerar o link.');
    const novo = await gerarLinkDoCanal(
      {
        perfil,
        canal,
        leitura: lido,
        produto: { nome, preco: preco.valor, precoAnterior: precoAntes.valor, cupom: cupom || null },
        dados: afiliados?.[lido.loja],
        comoEsta: usarColado,
        ofertaId: oferta.id,
      },
      {
        banco: servicos.banco,
        ponte: servicos.ponte,
        aoCriarOferta: (id) => {
          oferta.id = id;
          setOfertaId(id);
        },
      },
    );
    // Texto já editado: troca o "(gere o link do canal)" ou o link antigo pelo novo.
    if (canal === 'whatsapp' || canal === 'telegram') {
      const antigo = gerados[canal]?.publico;
      setTextos((t) => {
        const atual = t[canal];
        if (atual === undefined) return t;
        const trocado = atual.split(LINK_PENDENTE).join(novo.publico);
        return { ...t, [canal]: antigo ? trocado.split(antigo).join(novo.publico) : trocado };
      });
    }
    setGerados((g) => ({ ...g, [canal]: novo }));
    return novo;
  }

  async function gerar() {
    if (!lido || !perfil || pendencia || !preco.ok || !precoAntes.ok) return;
    setGerando(true);
    setErroLink(null);
    setCopiado(false);
    try {
      await gerarLinkPara(aba, { id: ofertaId });
    } catch (e) {
      setErroLink(e instanceof Error ? e.message : 'Não foi possível gerar o link.');
    } finally {
      setGerando(false);
    }
  }

  async function copiar(texto: string) {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
    } catch {
      setErroLink('Não consegui copiar. Selecione o link e use Ctrl+C.');
    }
  }

  const textoAuto = canalTexto && calculo ? TEXTO_DO_CANAL[canalTexto](calculo, gerados[canalTexto]?.publico ?? null) : '';
  const textoAtual = canalTexto ? (textos[canalTexto] ?? textoAuto) : '';
  const textoEditado = canalTexto ? textos[canalTexto] !== undefined : false;

  async function copiarTexto() {
    try {
      await navigator.clipboard.writeText(textoAtual);
      setTextoCopiado(true);
    } catch {
      setAviso({ tipo: 'erro', texto: 'Não consegui copiar. Selecione o texto e use Ctrl+C.' });
    }
  }

  // A arte só sai com nome e preço conferidos (a prévia aparece antes, para ir vendo).
  const arteBloqueio = !lido
    ? 'Leia o link do produto primeiro.'
    : !nome.trim()
      ? 'Escreva o nome do produto.'
      : !dadosArte
        ? 'Confira os preços.'
        : null;

  async function salvarArte() {
    if (!dadosArte || arteBloqueio) return;
    setOcupado('salvar');
    setAviso(null);
    setSalvo(null);
    try {
      const png = await servicos.arte.png(dadosArte);
      const nomeArquivo = `${nomeDeArquivo(nome)}-${a.formato}`;
      if (servicos.ponte.disponivel) {
        const r = await servicos.ponte.salvarArte(nomeArquivo, png);
        setSalvo({ aba, arquivo: r.arquivo, caminho: r.caminho });
      } else {
        baixarArquivo(png, `${nomeArquivo}.png`);
        setSalvo({ aba, arquivo: `${nomeArquivo}.png`, caminho: null });
      }
    } catch (e) {
      setAviso({ tipo: 'erro', texto: e instanceof Error ? e.message : 'Não consegui salvar a arte.' });
    } finally {
      setOcupado(null);
    }
  }

  async function copiarArte() {
    if (!dadosArte || arteBloqueio) return;
    setOcupado('copiar');
    setAviso(null);
    try {
      if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) throw new Error('sem suporte');
      // A promessa vai direto para a área de transferência: o clique continua valendo enquanto o PNG sai.
      const png = servicos.arte.png(dadosArte).then((b) => new Blob([b], { type: 'image/png' }));
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
      setAviso({ tipo: 'ok', texto: story ? 'Arte copiada.' : 'Arte copiada. No WhatsApp ou no Telegram, cole com Ctrl+V e depois cole o texto.' });
    } catch {
      setAviso({ tipo: 'erro', texto: `Não consegui copiar a arte. Use “${a.principal}” e anexe o arquivo.` });
    } finally {
      setOcupado(null);
    }
  }

  const linkStories = gerados.stories?.publico ?? null;

  async function abrirNoCelular() {
    if (!dadosArte || arteBloqueio || !linkStories) return;
    setCopiaParceira(null);
    if (noCelular && noCelular.dados === dadosArte && noCelular.link === linkStories && noCelular.story.expiraEm.getTime() - Date.now() > FOLGA_CELULAR_MS) {
      setQrAberto(true);
      return;
    }
    setOcupado('celular');
    setAviso(null);
    try {
      const png = await servicos.arte.png(dadosArte);
      const enviado = await servicos.celular.enviar({ png, link: linkStories, nome: `${nomeDeArquivo(nome)}-story` });
      setNoCelular({ dados: dadosArte, link: linkStories, story: enviado });
      setQrAberto(true);
    } catch (e) {
      setAviso({ tipo: 'erro', texto: e instanceof Error ? e.message : 'Não consegui mandar o story para o celular.' });
    } finally {
      setOcupado(null);
    }
  }

  async function copiarLinkParceira() {
    if (!noCelular) return;
    try {
      await navigator.clipboard.writeText(noCelular.story.endereco);
      setCopiaParceira('ok');
    } catch {
      setCopiaParceira('erro');
    }
  }

  /**
   * Fila do celular: gera os links do WhatsApp e do Telegram que faltarem, manda a arte para a nuvem
   * e guarda a oferta na fila deste computador. À noite, a página do celular mostra a fila inteira.
   */
  async function porNaFila() {
    if (!perfil || !lido || !calculo || !dadosArte || arteBloqueio || pendencia || naFila === dadosArte) return;
    setOcupado('fila');
    setAviso(null);
    try {
      const oferta = { id: ofertaId };
      const textoFinal: Record<CanalTexto, string> = { whatsapp: '', telegram: '' };
      for (const canal of ['whatsapp', 'telegram'] as const) {
        const link = gerados[canal] ?? (await gerarLinkPara(canal, oferta));
        const editado = textos[canal];
        textoFinal[canal] = editado !== undefined ? editado.split(LINK_PENDENTE).join(link.publico) : TEXTO_DO_CANAL[canal](calculo, link.publico);
      }
      const png = await servicos.arte.png(dadosArte);
      const imagemNaNuvem = await servicos.celular.enviarImagem(png);
      servicos.fila.adicionar({
        perfilId: perfil.id,
        loja: lido.loja,
        imagem: imagemNaNuvem.codigo,
        expiraEm: imagemNaNuvem.expiraEm.toISOString(),
        nome: nome.trim(),
        arquivo: `${nomeDeArquivo(nome)}-feed`,
        whatsapp: textoFinal.whatsapp,
        telegram: textoFinal.telegram,
      });
      setNaFila(dadosArte);
      const total = servicos.fila.listar(perfil.id).length;
      setAviso({ tipo: 'ok', texto: `Na fila do celular (${total} ${total === 1 ? 'oferta' : 'ofertas'}). Quando for postar, abra a Fila do celular e leia o QR code.` });
    } catch (e) {
      setAviso({ tipo: 'erro', texto: e instanceof Error ? e.message : 'Não consegui pôr a oferta na fila.' });
    } finally {
      setOcupado(null);
    }
  }

  function trocarAba(c: CanalTipo) {
    setAba(c);
    setErroLink(null);
    setCopiado(false);
    setTextoCopiado(false);
    setAviso(null);
    setErroRegistro(null);
  }

  const registro = gerado && registros[aba]?.linkId === gerado.id ? registros[aba] : null;

  async function registrar(canal: CanalTipo, alvos: DestinoLinha[]) {
    const link = gerados[canal];
    if (!perfil || !link || alvos.length === 0) return;
    const texto = canal === 'whatsapp' || canal === 'telegram' ? (textos[canal] ?? (calculo ? TEXTO_DO_CANAL[canal](calculo, link.publico) : null)) : null;
    await servicos.banco.registrarPublicacoes(perfil, {
      ofertaId: link.ofertaId,
      linkId: link.id,
      canal,
      destinoIds: alvos.map((d) => d.id),
      texto,
      preco: precoDivulgado,
      cupom: cupom.trim() || null,
    });
    setRegistros((r) => ({ ...r, [canal]: { linkId: link.id, nomes: alvos.map((d) => d.nome) } }));
  }

  /** Stories: um destino só. Na primeira vez ele é criado sozinho. */
  async function jaPubliquei() {
    if (!perfil || !gerados.stories) return;
    setRegistrando(true);
    setErroRegistro(null);
    try {
      const todos = await servicos.banco.listarDestinos(perfil.id);
      const destino = todos.find((d) => d.tipo === 'stories' && d.ativo) ?? (await servicos.banco.criarDestino(perfil, 'stories', DESTINO_STORIES));
      await registrar('stories', [destino]);
    } catch (e) {
      setErroRegistro(e instanceof Error ? e.message : 'Não consegui registrar a publicação.');
    } finally {
      setRegistrando(false);
    }
  }

  function abrirMarcar(canal: CanalTexto) {
    if (!perfil) return;
    setMarcar(canal);
    setDestinos(null);
    setMarcados(new Set());
    setNovoDestino('');
    setErroRegistro(null);
    servicos.banco
      .listarDestinos(perfil.id)
      .then((todos) => {
        const ativos = todos.filter((d) => d.tipo === canal && d.ativo);
        setDestinos(ativos);
        // Um destino só (o canal do Telegram, por exemplo): já vem marcado.
        const [unico] = ativos;
        if (unico && ativos.length === 1) setMarcados(new Set([unico.id]));
      })
      .catch((e: unknown) => {
        setDestinos([]);
        setErroRegistro(e instanceof Error ? e.message : 'Não consegui carregar seus grupos e canais.');
      });
  }

  async function adicionarDestino() {
    if (!perfil || !marcar || !novoDestino.trim()) return;
    setAdicionando(true);
    setErroRegistro(null);
    try {
      const d = await servicos.banco.criarDestino(perfil, marcar, novoDestino);
      setDestinos((atual) => [...(atual ?? []), d]);
      setMarcados((m) => new Set([...m, d.id]));
      setNovoDestino('');
    } catch (e) {
      setErroRegistro(e instanceof Error ? e.message : 'Não consegui salvar.');
    } finally {
      setAdicionando(false);
    }
  }

  async function confirmarMarcados() {
    if (!marcar || !destinos) return;
    setRegistrando(true);
    setErroRegistro(null);
    try {
      await registrar(
        marcar,
        destinos.filter((d) => marcados.has(d.id)),
      );
      setMarcar(null);
    } catch (e) {
      setErroRegistro(e instanceof Error ? e.message : 'Não consegui registrar a publicação.');
    } finally {
      setRegistrando(false);
    }
  }

  const botPronto = !!bot?.token && bot.canais.length > 0;
  const legendaTelegram = canalTexto === 'telegram' ? textoAtual : '';
  const tamanhoLegenda = legendaTelegram.length;
  const motivoPublicar = !servicos.ponte.disponivel
    ? 'O bot só funciona no programa instalado.'
    : !botPronto
      ? 'Ligue o bot do Telegram em Canais.'
      : !gerados.telegram
        ? 'Gere o link do Telegram antes: o texto leva o link.'
        : (arteBloqueio ??
          (!legendaTelegram.trim()
            ? 'Escreva o texto do Telegram.'
            : tamanhoLegenda > MAX_LEGENDA_TELEGRAM
              ? `O texto tem ${tamanhoLegenda.toLocaleString('pt-BR')} caracteres; com a foto o Telegram aceita até ${MAX_LEGENDA_TELEGRAM.toLocaleString('pt-BR')}.`
              : null));

  function abrirPublicar() {
    if (!bot) return;
    setEscolhidos(new Set(bot.canais.map((d) => d.id)));
    setResultadoTelegram(null);
    setPublicarAberto(true);
  }

  /** Publica pelo bot oficial e grava cada envio (publicado, incerto ou falhou) em Publicações. */
  async function publicarTelegram() {
    const link = gerados.telegram;
    if (!perfil || !link || !dadosArte || !bot || motivoPublicar) return;
    const alvos = bot.canais.filter((d) => escolhidos.has(d.id) && d.chat);
    if (alvos.length === 0) return;
    setOcupado('telegram');
    setAviso(null);
    const legenda = legendaTelegram;
    const base = { ofertaId: link.ofertaId, linkId: link.id, canal: 'telegram' as const, texto: legenda, preco: precoDivulgado, cupom: cupom.trim() || null };
    const saiu: string[] = [];
    const problemas: string[] = [];
    let incerto: string | null = null;
    try {
      const png = await servicos.arte.png(dadosArte);
      for (const d of alvos) {
        let envio: EnvioRegistro;
        try {
          const r = await servicos.ponte.telegramPublicar(perfil.id, d.chat ?? '', legenda, png);
          if (r.resultado === 'publicado') {
            envio = { ...base, destinoId: d.id, situacao: 'publicado', mensagemId: String(r.mensagem), erro: null };
            saiu.push(d.nome);
          } else {
            envio = { ...base, destinoId: d.id, situacao: 'envio_incerto', mensagemId: null, erro: r.motivo };
            incerto = alvos.length > 1 ? `${d.nome}: ${r.motivo}` : r.motivo;
          }
        } catch (e) {
          const msg = e instanceof Error ? e.message : 'Não consegui publicar no Telegram.';
          envio = { ...base, destinoId: d.id, situacao: 'falhou', mensagemId: null, erro: msg };
          problemas.push(alvos.length > 1 ? `${d.nome}: ${msg}` : msg);
        }
        try {
          await servicos.banco.registrarEnvio(perfil, envio);
        } catch (e) {
          const msg = e instanceof Error ? e.message : 'erro no banco';
          problemas.push(
            envio.situacao === 'publicado'
              ? `Saiu em ${d.nome}, mas não consegui registrar em Publicações (${msg}). Não publique de novo.`
              : `Também não consegui registrar a tentativa em Publicações (${msg}).`,
          );
        }
      }
    } catch (e) {
      problemas.push(e instanceof Error ? e.message : 'Não consegui gerar a arte.');
    } finally {
      setOcupado(null);
      setPublicarAberto(false);
    }
    if (saiu.length) setRegistros((r) => ({ ...r, telegram: { linkId: link.id, nomes: saiu, publicado: true } }));
    if (problemas.length) setResultadoTelegram({ tipo: 'erro', texto: problemas.join(' ') });
    else if (incerto) setResultadoTelegram({ tipo: 'aviso', texto: incerto });
  }

  const urlPrevia = previa && previa.formato === a.formato ? previa.url : null;
  const salvoAqui = salvo && ACAO[salvo.aba].formato === a.formato ? salvo : null;
  const descricaoArte = calculo
    ? `Arte ${story ? 'do story' : 'da publicação'}: ${calculo.nome}${calculo.linhaPreco ? `, ${calculo.linhaPreco}` : ''}${calculo.desconto ? `, ${calculo.desconto}% OFF` : ''}. ${SELO_PUBLICIDADE}.`
    : '';

  return (
    <div
      className={`pilha${arrastando ? ' arrastando' : ''}`}
      onDragOver={(e) => {
        if (!temArquivo(e)) return;
        e.preventDefault();
        setArrastando(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target || !e.currentTarget.contains(e.relatedTarget as Node | null)) setArrastando(false);
      }}
      onDrop={(e) => {
        if (!temArquivo(e)) return;
        e.preventDefault();
        setArrastando(false);
        const arquivo = e.dataTransfer.files[0];
        if (arquivo) usarFotoRef.current(arquivo);
      }}
    >
      <Cabecalho titulo="Nova oferta" />
      <LerLink valor={props.link} aoMudar={mudarLink} aoLer={() => void ler()} lendo={lendo} leitura={leitura}>
        {lido && (
          <div className="campos-produto">
            <label className="campo-rotulo">
              Nome do produto
              <input value={nome} maxLength={200} placeholder="Como vai aparecer na arte e no texto" onChange={(e) => mudarProduto(() => setNome(e.target.value))} />
            </label>
            <label className="campo-rotulo">
              Preço
              <input
                value={precoTexto}
                inputMode="decimal"
                placeholder="189,90"
                aria-invalid={!preco.ok}
                onChange={(e) => mudarProduto(() => setPrecoTexto(e.target.value))}
              />
            </label>
            <label className="campo-rotulo">
              Preço antes
              <input
                value={precoAntesTexto}
                inputMode="decimal"
                placeholder="Opcional"
                aria-invalid={!precoAntes.ok}
                onChange={(e) => mudarProduto(() => setPrecoAntesTexto(e.target.value))}
              />
            </label>
            <label className="campo-rotulo">
              Cupom
              <input value={cupom} maxLength={60} spellCheck={false} placeholder="Opcional" onChange={(e) => mudarProduto(() => setCupom(e.target.value))} />
            </label>
            {daPagina && (
              <small className={`resultado ${daPagina.tipo} aviso-regra`} role="status" aria-label="Dados da página">
                {daPagina.texto}
              </small>
            )}
            {REGRAS_LOJA[lido.loja].avisoCupom && (
              <small className="resultado aviso aviso-regra" role="note">
                {REGRAS_LOJA[lido.loja].avisoCupom}
              </small>
            )}
            {!REGRAS_LOJA[lido.loja].mostraPreco && (
              <small className="resultado aviso aviso-regra" role="note">
                Regra da {NOME_LOJA[lido.loja]}: preço digitado não pode ir para a arte nem para o texto (o preço muda e só vale o
                que a própria loja mostra). No lugar entra "{REGRAS_LOJA[lido.loja].verPreco}". O preço fica guardado só para os seus números.
              </small>
            )}
          </div>
        )}
      </LerLink>
      <div className="compositor">
        <section className="painel">
          <div className="abas" role="tablist" aria-label="Canais">
            {ABAS.map((c) => (
              <button
                key={c}
                type="button"
                role="tab"
                id={`aba-${c}`}
                aria-selected={aba === c}
                aria-controls="painel-canal"
                className="aba"
                onClick={() => trocarAba(c)}
              >
                {NOME_ABA[c]}
              </button>
            ))}
          </div>
          <div className="pilha" id="painel-canal" role="tabpanel" aria-labelledby={`aba-${aba}`}>
            <div className="resumo-produto">
              <div className="miniatura" aria-hidden>
                {imagem && <img src={imagem.src} alt="" />}
              </div>
              <div>
                <small>Confira antes de postar</small>
                <div className="nome-produto">{nome.trim() || 'Produto, preço e cupom'}</div>
                <small>
                  {!lido
                    ? 'Aparecem aqui depois de ler o link.'
                    : [calculo?.linhaPreco, calculo?.desconto ? `${calculo.desconto}% OFF` : null, NOME_LOJA[lido.loja]].filter(Boolean).join(' · ')}
                </small>
              </div>
            </div>
            {lido && (
              <FotoProduto
                fotoPropria={REGRAS_LOJA[lido.loja].fotoPropria ? NOME_LOJA[lido.loja] : null}
                temFoto={!!imagem}
                lendo={lendoFoto}
                erro={erroFoto}
                aoEscolher={(f) => usarFotoRef.current(f)}
                aoRemover={() => {
                  setImagem(null);
                  setErroFoto(null);
                }}
              />
            )}
            <hr className="divisoria" />
            <BlocoLink
              aba={aba}
              lido={lido}
              gerado={gerado}
              gerando={gerando}
              pendencia={pendencia}
              comoEsta={comoEsta}
              aoMudarComoEsta={(v) => {
                setComoEsta(v);
                setOfertaId(null);
              }}
              erro={erroLink}
              copiado={copiado}
              aoGerar={() => void gerar()}
              aoCopiar={(t) => void copiar(t)}
              abrirConfiguracoes={() => props.irPara('configuracoes')}
            />
            <hr className="divisoria" />
            {canalTexto ? (
              <div className="pilha-compacta">
                <label className="campo-rotulo">
                  Texto do {NOME_ABA[canalTexto]}
                  <textarea
                    className="texto-canal"
                    rows={9}
                    maxLength={2000}
                    disabled={!calculo}
                    placeholder="O texto pronto aparece aqui depois de ler o produto."
                    value={textoAtual}
                    onChange={(e) => {
                      setTextos((t) => ({ ...t, [canalTexto]: e.target.value }));
                      setTextoCopiado(false);
                    }}
                  />
                </label>
                <div className="linha linha-texto">
                  <small>
                    {canalTexto === 'whatsapp'
                      ? '*negrito*, ~riscado~ e _itálico_ são do próprio WhatsApp.'
                      : `Preço, cupom e selo saem da mesma conta da arte. ${tamanhoLegenda.toLocaleString('pt-BR')} de ${MAX_LEGENDA_TELEGRAM.toLocaleString('pt-BR')} caracteres com a foto.`}
                  </small>
                  {textoEditado && (
                    <button
                      type="button"
                      className="link"
                      onClick={() => {
                        setTextos((t) => ({ ...t, [canalTexto]: undefined }));
                        setTextoCopiado(false);
                      }}
                    >
                      Voltar ao texto automático
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <label className="campo-rotulo">
                Sua frase (opcional)
                <textarea maxLength={120} placeholder="Escreva com a sua voz: vai na arte, embaixo do nome" value={frase} onChange={(e) => setFrase(e.target.value)} />
              </label>
            )}
            <div className="linha">
              <span>Modelo</span>
              <div className="segmentado">
                <button type="button" aria-pressed={modelo === 'estudio'} onClick={() => setModelo('estudio')}>
                  Estúdio
                </button>
                <button type="button" aria-pressed={modelo === 'editorial'} onClick={() => setModelo('editorial')}>
                  Editorial
                </button>
              </div>
            </div>
            <hr className="divisoria" />
            <div className="acoes">
              <button
                type="button"
                className={gerado && !(aba === 'telegram' && botPronto) ? 'principal' : undefined}
                disabled={!!arteBloqueio || !!ocupado}
                title={arteBloqueio ?? undefined}
                onClick={() => void salvarArte()}
              >
                {ocupado === 'salvar' ? 'Salvando…' : a.principal}
              </button>
              <button type="button" disabled={!!arteBloqueio || !!ocupado} title={arteBloqueio ?? undefined} onClick={() => void copiarArte()}>
                {ocupado === 'copiar' ? 'Copiando…' : 'Copiar arte'}
              </button>
              {story && (
                <button
                  type="button"
                  disabled={!!arteBloqueio || !!ocupado || !linkStories}
                  title={arteBloqueio ?? (linkStories ? 'Mostra um QR code: o celular abre o story e o link do adesivo' : 'Gere o link do Stories antes: a página do celular leva o link do adesivo.')}
                  onClick={() => void abrirNoCelular()}
                >
                  {ocupado === 'celular' ? 'Mandando para o celular…' : 'Abrir no celular'}
                </button>
              )}
              {canalTexto && (
                <button
                  type="button"
                  disabled={!gerados[canalTexto] || !textoAtual.trim()}
                  title={gerados[canalTexto] ? undefined : `Gere o link do ${NOME_ABA[canalTexto]} antes: o texto leva o link.`}
                  onClick={() => void copiarTexto()}
                >
                  {textoCopiado ? 'Texto copiado' : 'Copiar texto'}
                </button>
              )}
              {canalTexto && (
                <button
                  type="button"
                  disabled={!!arteBloqueio || !!pendencia || !!ocupado || gerando || naFila === dadosArte}
                  title={
                    arteBloqueio ??
                    pendencia?.texto ??
                    (naFila === dadosArte ? 'Esta arte já está na fila do celular.' : 'Gera os links do WhatsApp e do Telegram e guarda a oferta para postar depois pelo celular.')
                  }
                  onClick={() => void porNaFila()}
                >
                  {ocupado === 'fila' ? 'Pondo na fila…' : naFila === dadosArte ? 'Na fila do celular' : 'Pôr na fila do celular'}
                </button>
              )}
              {aba === 'telegram' && (
                <button
                  type="button"
                  className={botPronto && gerado ? 'principal' : undefined}
                  disabled={!!motivoPublicar || !!ocupado || !!registro}
                  title={motivoPublicar ?? (registro ? 'Já publicado com este link. Para outro post, gere outro link.' : undefined)}
                  onClick={abrirPublicar}
                >
                  {ocupado === 'telegram' ? 'Publicando…' : 'Publicar no Telegram'}
                </button>
              )}
            </div>
            {aba === 'telegram' && lido && bot && !botPronto && servicos.ponte.disponivel && (
              <small>
                Para publicar direto no canal,{' '}
                <button type="button" className="link" onClick={() => props.irPara('canais')}>
                  ligue o bot em Canais
                </button>
                . Sem o bot, copie a arte e o texto e marque onde publicou.
              </small>
            )}
            {aba === 'telegram' && tamanhoLegenda > MAX_LEGENDA_TELEGRAM && (
              <small className="resultado erro" role="alert">
                O texto tem {tamanhoLegenda.toLocaleString('pt-BR')} caracteres. Com a foto, o Telegram aceita até{' '}
                {MAX_LEGENDA_TELEGRAM.toLocaleString('pt-BR')}: encurte para publicar pelo bot.
              </small>
            )}
            {aba === 'telegram' && resultadoTelegram && (
              <p className={`resultado ${resultadoTelegram.tipo}`} role={resultadoTelegram.tipo === 'erro' ? 'alert' : 'status'}>
                {resultadoTelegram.texto}
              </p>
            )}
            {canalTexto && lido && !gerados[canalTexto] && <small>Gere o link do {NOME_ABA[canalTexto]} para copiar o texto com o link.</small>}
            {story && lido && !linkStories && <small>Gere o link do Stories para abrir o story no celular junto com o link do adesivo.</small>}
            {salvoAqui && (
              <div className="resultado ok salvo" role="status">
                <span>
                  {salvoAqui.caminho ? (
                    <>
                      Salvo em Imagens › Vitrine Studio › <strong>{salvoAqui.arquivo}</strong>
                    </>
                  ) : (
                    <>
                      Baixado como <strong>{salvoAqui.arquivo}</strong>
                    </>
                  )}
                </span>
                {salvoAqui.caminho && (
                  <button
                    type="button"
                    className="link"
                    onClick={() =>
                      void servicos.ponte.mostrarArte(salvoAqui.arquivo).catch((e: unknown) =>
                        setAviso({ tipo: 'erro', texto: e instanceof Error ? e.message : 'Não consegui abrir a pasta.' }),
                      )
                    }
                  >
                    Mostrar na pasta
                  </button>
                )}
              </div>
            )}
            {aviso && (
              <p className={`resultado ${aviso.tipo}`} role={aviso.tipo === 'erro' ? 'alert' : 'status'}>
                {aviso.texto}
              </p>
            )}
            {registro ? (
              <div className="resultado ok salvo" role="status">
                <span>
                  {registro.publicado ? 'Publicado no Telegram e registrado em Publicações: ' : 'Registrado em Publicações: '}
                  <strong>{registro.nomes.join(', ')}</strong>
                </span>
                <button type="button" className="link" onClick={() => props.irPara('publicacoes')}>
                  Ver publicações
                </button>
              </div>
            ) : (
              <div className="linha-confirmar">
                <button
                  type="button"
                  disabled={!gerado || registrando || !perfil}
                  title={gerado ? undefined : `Gere o link do ${NOME_ABA[aba]} antes: a publicação fica ligada ao link.`}
                  onClick={() => (canalTexto ? abrirMarcar(canalTexto) : void jaPubliquei())}
                >
                  {registrando && !marcar ? 'Registrando…' : a.confirmar}
                </button>
                <small className="apoio">
                  {story ? 'Depois de postar, marque aqui: a publicação entra em Publicações.' : 'Depois de colar, marque onde enviou: cada grupo conta separado.'}
                </small>
              </div>
            )}
            {erroRegistro && !marcar && (
              <p className="resultado erro" role="alert">
                {erroRegistro}
              </p>
            )}
          </div>
        </section>
        <section className="previa" aria-label={story ? 'Prévia do story' : 'Prévia da arte'}>
          <div className="linha">
            <strong>{story ? 'Prévia do story' : 'Prévia da arte'}</strong>
            <span className="apoio">{a.tamanho}</span>
          </div>
          <div className={`moldura ${a.formato}${urlPrevia ? ' com-arte' : ''}`}>
            {urlPrevia ? (
              <img src={urlPrevia} alt={descricaoArte} />
            ) : (
              <>
                {story && <span className="area-adesivo">Área livre para o adesivo do link</span>}
                <span className="moldura-texto">
                  {!lido ? 'A arte aparece aqui depois de ler o produto.' : !calculo ? 'Confira os preços para desenhar a arte.' : 'Desenhando a arte…'}
                </span>
                <span className="selo-publicidade">{SELO_PUBLICIDADE}</span>
              </>
            )}
          </div>
          {urlPrevia && story && <small className="apoio">O espaço vazio entre o cupom e o rodapé fica para o adesivo do link.</small>}
          {erroPrevia && (
            <small className="resultado erro" role="alert">
              Não consegui desenhar a prévia. Tente mudar algum campo ou reabrir o programa.
            </small>
          )}
        </section>
      </div>
      <Dialogo
        aberto={qrAberto && !!noCelular}
        titulo="Abrir no celular"
        aoFechar={() => setQrAberto(false)}
        acoes={
          <>
            <button type="button" onClick={() => void copiarLinkParceira()}>
              {copiaParceira === 'ok' ? 'Link copiado' : 'Copiar link para a parceira'}
            </button>
            <button type="button" className="principal" onClick={() => setQrAberto(false)}>
              Pronto
            </button>
          </>
        }
      >
        {noCelular && (
          <div className="celular">
            <QrCode texto={noCelular.story.endereco} rotulo="QR code da página do story no celular" />
            <p>Aponte a câmera do celular para o QR code. A página tem o story para salvar e o link do adesivo para copiar.</p>
            <textarea
              readOnly
              rows={2}
              className="link-gerado endereco-celular"
              value={noCelular.story.endereco}
              aria-label="Endereço da página no celular"
              onFocus={(e) => e.target.select()}
            />
            {copiaParceira === 'erro' ? (
              <small className="resultado erro" role="alert">
                Não consegui copiar. Selecione o endereço e use Ctrl+C.
              </small>
            ) : (
              <small>
                Para a parceira abrir no celular dela, copie o link e mande pelo WhatsApp. Vale por 24 horas, até {dataEHora(noCelular.story.expiraEm)}.
              </small>
            )}
          </div>
        )}
      </Dialogo>
      <Dialogo
        aberto={publicarAberto}
        titulo="Publicar no Telegram"
        aoFechar={() => ocupado !== 'telegram' && setPublicarAberto(false)}
        acoes={
          <>
            <button type="button" disabled={ocupado === 'telegram'} onClick={() => setPublicarAberto(false)}>
              Cancelar
            </button>
            <button type="button" className="principal" disabled={ocupado === 'telegram' || escolhidos.size === 0} onClick={() => void publicarTelegram()}>
              {ocupado === 'telegram' ? 'Publicando…' : 'Publicar agora'}
            </button>
          </>
        }
      >
        <div className="pilha-compacta">
          {bot && bot.canais.length > 1 ? (
            <fieldset className="lista-marcar">
              <legend className="so-leitor">Canais</legend>
              {bot.canais.map((d) => (
                <label className="marcar" key={d.id}>
                  <input
                    type="checkbox"
                    checked={escolhidos.has(d.id)}
                    onChange={(e) =>
                      setEscolhidos((m) => {
                        const novo = new Set(m);
                        if (e.target.checked) novo.add(d.id);
                        else novo.delete(d.id);
                        return novo;
                      })
                    }
                  />
                  {d.nome} ({d.chat})
                </label>
              ))}
            </fieldset>
          ) : (
            <p>
              Canal: <strong>{bot?.canais[0]?.nome}</strong> ({bot?.canais[0]?.chat})
            </p>
          )}
          <div className="publicar-previa">
            {urlPrevia && <img src={urlPrevia} alt={descricaoArte} />}
            <pre className="legenda-previa">{legendaTelegram}</pre>
          </div>
          <small>Sai na hora para todo mundo do canal. Confira preço, cupom e link antes.</small>
        </div>
      </Dialogo>
      <Dialogo
        aberto={!!marcar}
        titulo={marcar === 'telegram' ? 'Onde você publicou?' : 'Em quais grupos você enviou?'}
        aoFechar={() => setMarcar(null)}
        acoes={
          <>
            <button type="button" onClick={() => setMarcar(null)}>
              Cancelar
            </button>
            <button type="submit" form="form-marcar" className="principal" disabled={registrando || marcados.size === 0}>
              {registrando ? 'Registrando…' : marcados.size > 1 ? `Registrar ${marcados.size} envios` : 'Registrar envio'}
            </button>
          </>
        }
      >
        <form
          id="form-marcar"
          className="pilha-compacta"
          onSubmit={(e) => {
            e.preventDefault();
            void confirmarMarcados();
          }}
        >
          {destinos === null ? (
            <p className="apoio" role="status">
              Carregando…
            </p>
          ) : destinos.length === 0 ? (
            <p className="apoio">{marcar === 'telegram' ? 'Nenhum canal cadastrado ainda.' : 'Nenhum grupo cadastrado ainda.'} Escreva o nome abaixo para adicionar.</p>
          ) : (
            <fieldset className="lista-marcar">
              <legend className="so-leitor">{marcar === 'telegram' ? 'Canais' : 'Grupos'}</legend>
              {destinos.map((d) => (
                <label className="marcar" key={d.id}>
                  <input
                    type="checkbox"
                    checked={marcados.has(d.id)}
                    onChange={(e) =>
                      setMarcados((m) => {
                        const novo = new Set(m);
                        if (e.target.checked) novo.add(d.id);
                        else novo.delete(d.id);
                        return novo;
                      })
                    }
                  />
                  {d.nome}
                </label>
              ))}
            </fieldset>
          )}
          <div className="linha-url">
            <input
              value={novoDestino}
              maxLength={80}
              aria-label={marcar === 'telegram' ? 'Nome do novo canal' : 'Nome do novo grupo'}
              placeholder={marcar === 'telegram' ? 'Outro canal: escreva o nome' : 'Outro grupo: escreva o nome'}
              onChange={(e) => setNovoDestino(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                e.preventDefault();
                void adicionarDestino();
              }}
            />
            <button type="button" disabled={!novoDestino.trim() || adicionando} onClick={() => void adicionarDestino()}>
              {adicionando ? 'Adicionando…' : 'Adicionar'}
            </button>
          </div>
          <small>O nome é só para você reconhecer. Nada é enviado para o grupo: aqui só fica anotado onde a oferta saiu.</small>
          {erroRegistro && (
            <small className="resultado erro" role="alert">
              {erroRegistro}
            </small>
          )}
        </form>
      </Dialogo>
    </div>
  );
}

function FotoProduto(props: { fotoPropria: string | null; temFoto: boolean; lendo: boolean; erro: string | null; aoEscolher: (f: File) => void; aoRemover: () => void }) {
  const entrada = useRef<HTMLInputElement>(null);
  return (
    <div className="foto-produto">
      <div className="linha-foto">
        <button type="button" disabled={props.lendo} onClick={() => entrada.current?.click()}>
          {props.lendo ? 'Abrindo foto…' : props.temFoto ? 'Trocar foto' : 'Escolher foto'}
        </button>
        {props.temFoto && (
          <button type="button" className="link" onClick={props.aoRemover}>
            Remover foto
          </button>
        )}
      </div>
      {props.fotoPropria ? (
        <small className="resultado aviso" role="note">
          Regra da {props.fotoPropria}: não use foto copiada do site ou do app da loja. Use uma foto sua do produto (cole com
          Ctrl+V, arraste o arquivo ou escolha) ou publique sem foto.
        </small>
      ) : (
        <small>Ou copie a foto na página da loja e cole aqui com Ctrl+V, ou arraste o arquivo para esta tela.</small>
      )}
      <input
        ref={entrada}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/avif,image/gif,image/bmp"
        hidden
        aria-label="Foto do produto"
        onChange={(e) => {
          const arquivo = e.target.files?.[0];
          if (arquivo) props.aoEscolher(arquivo);
          e.target.value = '';
        }}
      />
      {props.erro && (
        <small className="resultado erro" role="alert">
          {props.erro}
        </small>
      )}
    </div>
  );
}

function BlocoLink(props: {
  aba: CanalTipo;
  lido: Extract<Leitura, { ok: true }> | null;
  gerado: LinkGerado | undefined;
  gerando: boolean;
  pendencia: { texto: string; config?: boolean } | null;
  comoEsta: boolean;
  aoMudarComoEsta: (v: boolean) => void;
  erro: string | null;
  copiado: boolean;
  aoGerar: () => void;
  aoCopiar: (texto: string) => void;
  abrirConfiguracoes: () => void;
}) {
  const nomeAba = NOME_ABA[props.aba];
  const { lido, gerado } = props;
  const adaptador = lido ? ADAPTADORES[lido.loja] : null;
  const direto = adaptador?.modo === 'direto';
  const soColado = !!adaptador?.soLinkColado;
  const colado = lido && soColado ? linkComoEsta(lido.colado, lido.loja) : null;
  const avisoColado = colado ? (adaptador?.avisoDoLinkColado?.(new URL(colado)) ?? null) : null;

  return (
    <div className="bloco-link">
      <div className="linha">
        <strong>Link do {nomeAba}</strong>
        {lido && <span className="apoio">{direto ? 'Vai direto para a loja' : 'Conta os cliques deste canal'}</span>}
      </div>
      {!lido ? (
        <small>Leia o link do produto para gerar o link deste canal.</small>
      ) : gerado ? (
        <>
          <div className="linha-url">
            <textarea
              readOnly
              rows={2}
              className="link-gerado"
              value={gerado.publico}
              aria-label={`Link do ${nomeAba}`}
              onFocus={(e) => e.target.select()}
            />
            <button type="button" onClick={() => props.aoCopiar(gerado.publico)}>
              {props.copiado ? 'Copiado' : 'Copiar'}
            </button>
          </div>
          <small>
            {gerado.modo === 'direto'
              ? `As regras ${DA_LOJA[lido.loja]} não deixam o link passar pelo link curto: este link é direto, e cliques e vendas de cada canal aparecem no relatório ${DA_LOJA[lido.loja]}.`
              : 'Cada link curto conta os cliques separados. Para outro post do mesmo produto, gere outro link.'}
          </small>
          {gerado.aviso && <small className="resultado aviso">{gerado.aviso}</small>}
          <button type="button" className="link" disabled={props.gerando} onClick={props.aoGerar}>
            Gerar outro link para {nomeAba}
          </button>
        </>
      ) : (
        <>
          {soColado ? (
            <small>
              Na {NOME_LOJA[lido.loja]}, o link de afiliado só sai do painel da loja (Ferramentas › Gerador de link). O programa usa o link
              colado como está, dentro do link curto que conta os cliques.
            </small>
          ) : (
            <label className="marcar">
              <input type="checkbox" checked={props.comoEsta} onChange={(e) => props.aoMudarComoEsta(e.target.checked)} />
              O link que colei já é o meu link de afiliado (usar como está)
            </label>
          )}
          {avisoColado && <small className="resultado aviso">{avisoColado}</small>}
          {props.pendencia && (
            <small className="resultado aviso">
              {props.pendencia.texto}{' '}
              {props.pendencia.config && (
                <button type="button" className="link" onClick={props.abrirConfiguracoes}>
                  Abrir Configurações
                </button>
              )}
            </small>
          )}
          <div className="acoes">
            <button type="button" className="principal" disabled={!!props.pendencia || props.gerando} onClick={props.aoGerar}>
              {props.gerando ? 'Gerando…' : `Gerar link do ${nomeAba}`}
            </button>
          </div>
        </>
      )}
      {props.erro && (
        <p className="resultado erro" role="alert">
          {props.erro}
        </p>
      )}
    </div>
  );
}
