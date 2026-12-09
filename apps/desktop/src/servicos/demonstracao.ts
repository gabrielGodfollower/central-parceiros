// Modo demonstração: o programa inteiro funcionando com dados de exemplo, para apresentar antes de existirem
// contas de afiliado, canais e o primeiro acesso. Tudo fica na memória do programa e some ao sair:
// nada vai para o Supabase nem para a nuvem. A tela mostra uma faixa "Demonstração" o tempo todo.
// Arte e "Salvar em PNG" são os de verdade (o arquivo é gravado no computador).

import { criarFila } from './fila.ts';
import type { CanalTipo, LojaId } from '@central/contratos';
import { ADAPTADORES, type DadosLoja, type DadosPorLoja } from '@central/lojas';
import { gerarSlug } from '@central/nucleo';
import type { Banco, Ponte, Servicos } from './afiliados.ts';
import type { Arte } from './arte.ts';
import type { Acesso, Autenticacao, Perfil, Usuario } from './autenticacao.ts';
import type { Celular } from './celular.ts';
import type { CliqueLinha, DadosPerfil, DestinoLinha, LinkLinha, OfertaLinha, PublicacaoLinha } from './painel.ts';

export const PERFIL_DEMO_ID = '00000000-0000-4000-8000-00000000d3e0';
const ORGANIZACAO_DEMO = '00000000-0000-4000-8000-00000000d3e1';
const USUARIO_DEMO: Usuario = { id: '00000000-0000-4000-8000-00000000d3e2', email: 'demonstracao@exemplo.local' };
const DIA = 24 * 60 * 60 * 1000;
const HORA = 60 * 60 * 1000;

export function perfilDemo(apelido: string): Perfil {
  const limpo = apelido.trim().slice(0, 40);
  return { id: PERFIL_DEMO_ID, nome: 'Parceira (demonstração)', apelido: limpo || '@parceira', organizacaoId: ORGANIZACAO_DEMO };
}

/** Sorteio repetível: a demonstração mostra os mesmos números toda vez. */
function sorteador(semente: number) {
  let s = semente >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

interface OfertaExemplo {
  nome: string;
  loja: LojaId;
  preco: number;
  antes: number | null;
  cupom: string | null;
  /** Há quantos dias saiu. */
  dias: number;
  /** Interesse: multiplica os cliques. */
  forca: number;
  canais: CanalTipo[];
}

const EXEMPLOS: OfertaExemplo[] = [
  { nome: 'Fone de ouvido Bluetooth com cancelamento de ruído', loja: 'mercadolivre', preco: 189.9, antes: 299, cupom: 'PARCEIRA10', dias: 1, forca: 1.4, canais: ['stories', 'whatsapp', 'telegram'] },
  { nome: 'Air fryer 4 litros antiaderente', loja: 'amazon', preco: 279.9, antes: 399.9, cupom: null, dias: 2, forca: 1, canais: ['stories', 'whatsapp', 'telegram'] },
  { nome: 'Kit 3 camisetas básicas de algodão', loja: 'shein', preco: 59.9, antes: 89.9, cupom: null, dias: 4, forca: 1.2, canais: ['stories', 'whatsapp'] },
  { nome: 'Smartwatch com GPS e monitor cardíaco', loja: 'mercadolivre', preco: 289, antes: 399, cupom: null, dias: 6, forca: 0.9, canais: ['stories', 'telegram'] },
  { nome: 'Protetor solar facial FPS 50', loja: 'magalu', preco: 49.9, antes: 69.9, cupom: 'SOL15', dias: 9, forca: 0.8, canais: ['stories', 'whatsapp', 'telegram'] },
  { nome: 'Garrafa térmica de inox 1 litro', loja: 'shopee', preco: 74.9, antes: null, cupom: null, dias: 13, forca: 0.6, canais: ['whatsapp', 'telegram'] },
  { nome: 'Vestido midi canelado com fenda', loja: 'shein', preco: 79.9, antes: 119.9, cupom: null, dias: 20, forca: 0.5, canais: ['stories', 'whatsapp'] },
];

/** Cliques médios no primeiro dia, por canal (o story é o canal principal da parceira). */
const BASE_CANAL: Record<CanalTipo, number> = { stories: 60, whatsapp: 26, telegram: 14 };

export function dadosDeExemplo(agora: Date): DadosPerfil {
  const r = sorteador(20261203);
  const id = (() => {
    let n = 0;
    return (prefixo: string) => `${prefixo}-${String(++n).padStart(4, '0')}`;
  })();
  // Mesmo formato dos links de verdade ("abcde-st"), sorteado de forma repetível.
  const slug = (canal: CanalTipo) => gerarSlug(canal, (n) => Uint8Array.from({ length: n }, () => Math.floor(r() * 256)));
  const quando = (ms: number) => new Date(ms).toISOString();

  const destinos: DestinoLinha[] = [
    { id: 'destino-stories', tipo: 'stories', nome: 'Stories do Instagram', ativo: true },
    { id: 'destino-wa-1', tipo: 'whatsapp', nome: 'Grupo de ofertas 1', ativo: true },
    { id: 'destino-wa-2', tipo: 'whatsapp', nome: 'Grupo de ofertas 2', ativo: true },
    { id: 'destino-tg', tipo: 'telegram', nome: 'Canal de ofertas no Telegram', ativo: true },
  ];
  const ofertas: OfertaLinha[] = [];
  const links: LinkLinha[] = [];
  const publicacoes: PublicacaoLinha[] = [];
  const cliques: CliqueLinha[] = [];

  for (const ex of EXEMPLOS) {
    const criada = agora.getTime() - ex.dias * DIA - (2 + r() * 6) * HORA;
    const oferta: OfertaLinha = { id: id('oferta'), nome: ex.nome, loja: ex.loja, preco: ex.preco, precoAnterior: ex.antes, cupom: ex.cupom, criadoEm: quando(criada) };
    ofertas.push(oferta);
    for (const canal of ex.canais) {
      // Amazon e Mercado Livre vão com link direto (regra das lojas): sem link curto, sem clique medido.
      const direto = ADAPTADORES[ex.loja].modo === 'direto';
      const link: LinkLinha = {
        id: id('link'),
        ofertaId: oferta.id,
        canal,
        modo: direto ? 'direto' : 'redirecionado',
        slug: direto ? null : slug(canal),
        urlAfiliada: '',
        criadoEm: quando(criada + 5 * 60 * 1000),
      };
      links.push(link);
      const publicado = criada + (10 + r() * 50) * 60 * 1000;
      const alvos = destinos.filter((d) => d.tipo === canal).slice(0, canal === 'whatsapp' ? (r() < 0.6 ? 2 : 1) : 1);
      for (const d of alvos) {
        publicacoes.push({
          id: id('pub'),
          ofertaId: oferta.id,
          destinoId: d.id,
          linkId: link.id,
          canal,
          situacao: 'envio_confirmado',
          publicadoEm: quando(publicado + r() * 20 * 60 * 1000),
          criadoEm: quando(publicado),
          erro: null,
        });
      }
      if (direto) continue;
      // Cliques caem dia a dia depois da publicação.
      for (let dia = 0; publicado + dia * DIA < agora.getTime() && dia < 30; dia++) {
        const media = BASE_CANAL[canal] * ex.forca * alvos.length ** 0.6 * Math.exp(-dia / (canal === 'stories' ? 0.7 : 2.2));
        const total = Math.round(media * (0.7 + r() * 0.6));
        for (let k = 0; k < total; k++) {
          const t = publicado + dia * DIA + r() * (dia === 0 ? 14 : 24) * HORA;
          if (t < agora.getTime()) cliques.push({ linkId: link.id, ocorridoEm: quando(t) });
        }
      }
    }
  }
  return { ofertas, links, destinos, publicacoes, cliques };
}

const AFILIADOS_DEMO: DadosPorLoja = {
  amazon: { tag: 'suaparceira-20' },
  mercadolivre: { etiqueta: 'suaparceira', ferramenta: '12345678' },
  magalu: { promoter: '1234567', partner: '3440' },
};

/** Banco de mentira, na memória. Começa com os dados de exemplo e recebe o que for criado na apresentação. */
export function bancoDemo(agora: () => Date = () => new Date()): Banco {
  const d = dadosDeExemplo(agora());
  const afiliados: DadosPorLoja = structuredClone(AFILIADOS_DEMO);
  let n = 0;
  const novoId = (p: string) => `${p}-novo-${++n}`;
  const pausa = () => new Promise((ok) => setTimeout(ok, 150));

  return {
    async carregarAfiliados() {
      return structuredClone(afiliados);
    },
    async salvarAfiliados(_perfil, loja, dados: DadosLoja) {
      afiliados[loja] = { ...dados };
    },
    async criarOferta(_perfil, o) {
      await pausa();
      const oferta: OfertaLinha = { id: novoId('oferta'), nome: o.nome, loja: o.loja, preco: o.preco, precoAnterior: o.precoAnterior, cupom: o.cupom, criadoEm: agora().toISOString() };
      d.ofertas.push(oferta);
      return oferta.id;
    },
    async criarLink(_perfil, l) {
      if (l.slug && d.links.some((x) => x.slug === l.slug)) return 'slug-repetido';
      const link: LinkLinha = { id: novoId('link'), ofertaId: l.ofertaId, canal: l.canal, modo: l.modo, slug: l.slug, urlAfiliada: l.urlAfiliada, criadoEm: agora().toISOString() };
      d.links.push(link);
      return { id: link.id };
    },
    async carregarDados(_perfilId, desde) {
      await pausa();
      return structuredClone({ ...d, cliques: d.cliques.filter((c) => c.ocorridoEm >= desde.toISOString()) });
    },
    async listarDestinos() {
      return structuredClone(d.destinos);
    },
    async criarDestino(_perfil, tipo, nome) {
      const destino: DestinoLinha = { id: novoId('destino'), tipo, nome: nome.trim(), ativo: true };
      d.destinos.push(destino);
      return { ...destino };
    },
    async desativarDestino(_perfil, idDestino) {
      const x = d.destinos.find((y) => y.id === idDestino);
      if (x) x.ativo = false;
    },
    async ligarBot(_perfil, idDestino, chat) {
      const x = d.destinos.find((y) => y.id === idDestino && y.tipo === 'telegram');
      if (x) x.chat = chat;
    },
    async registrarEnvio(_perfil, e) {
      const instante = agora().toISOString();
      d.publicacoes.push({
        id: novoId('pub'),
        ofertaId: e.ofertaId,
        destinoId: e.destinoId,
        linkId: e.linkId,
        canal: e.canal,
        situacao: e.situacao,
        publicadoEm: e.situacao === 'falhou' ? null : instante,
        criadoEm: instante,
        erro: e.erro,
      });
    },
    async registrarPublicacoes(_perfil, p) {
      const instante = agora().toISOString();
      for (const destinoId of p.destinoIds) {
        d.publicacoes.push({ id: novoId('pub'), ofertaId: p.ofertaId, destinoId, linkId: p.linkId, canal: p.canal, situacao: 'envio_confirmado', publicadoEm: instante, criadoEm: instante, erro: null });
      }
    },
  };
}

const SO_NO_REAL = 'Na demonstração isso fica desligado: funciona depois do primeiro acesso.';

/** Ponte da demonstração: salvar e mostrar a arte são os de verdade; nada de senha de loja nem API. */
export function ponteDemo(real: Ponte): Ponte {
  return {
    get disponivel() {
      return real.disponivel;
    },
    abrirEncurtado: (url) => real.abrirEncurtado(url),
    lerPagina: (url) => real.lerPagina(url),
    baixarFoto: (url) => real.baixarFoto(url),
    shopeeLinkCurto: async () => {
      throw new Error(SO_NO_REAL);
    },
    segredoExiste: async () => false,
    gravarSegredo: async () => {
      throw new Error(SO_NO_REAL);
    },
    apagarSegredo: async () => {},
    salvarArte: (nome, png) => real.salvarArte(nome, png),
    mostrarArte: (arquivo) => real.mostrarArte(arquivo),
    // Bot do Telegram: nada de simular envio. Na demonstração ele fica desligado.
    telegramGravarToken: async () => {
      throw new Error(SO_NO_REAL);
    },
    telegramTokenExiste: async () => false,
    telegramApagarToken: async () => {},
    telegramConferir: async () => {
      throw new Error(SO_NO_REAL);
    },
    telegramPublicar: async () => {
      throw new Error(SO_NO_REAL);
    },
  };
}

export const celularDemo: Celular = {
  async enviar() {
    throw new Error('Na demonstração o story não vai para a nuvem. Use "Salvar story em PNG".');
  },
  async enviarImagem() {
    throw new Error('Na demonstração nada vai para a nuvem.');
  },
  async enviarFila() {
    throw new Error('Na demonstração nada vai para a nuvem.');
  },
};

export function servicosDemo(real: { ponte: Ponte; arte: Arte }, agora?: () => Date): Servicos {
  return { banco: bancoDemo(agora), ponte: ponteDemo(real.ponte), arte: real.arte, celular: celularDemo, fila: criarFila(() => null) };
}

export function autenticacaoDemo(apelido: string): Autenticacao {
  const acesso: Acesso = { perfis: [perfilDemo(apelido)] };
  return {
    usuarioAtual: async () => USUARIO_DEMO,
    entrar: async () => USUARIO_DEMO,
    sair: async () => {},
    carregarAcesso: async () => acesso,
  };
}
