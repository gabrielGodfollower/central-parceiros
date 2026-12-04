// Números das telas Dashboard, Ofertas, Publicações, Relatórios e Canais.
// O banco (ou a demonstração) entrega as linhas cruas do perfil; as contas são feitas aqui, em funções puras
// e testadas. Assim o modo real e o modo demonstração mostram exatamente o mesmo tipo de número.

import type { CanalTipo, LojaId } from '@central/contratos';

export type Situacao =
  | 'rascunho'
  | 'publicado'
  | 'envio_incerto'
  | 'texto_copiado'
  | 'envio_confirmado'
  | 'arte_salva'
  | 'falhou';

export const NOME_SITUACAO: Record<Situacao, string> = {
  rascunho: 'Rascunho',
  publicado: 'Publicado',
  envio_incerto: 'Envio incerto',
  texto_copiado: 'Texto copiado',
  envio_confirmado: 'Envio confirmado',
  arte_salva: 'Arte salva',
  falhou: 'Falhou',
};

/** Situações que contam como "saiu" (as mesmas da view do banco). */
export const SAIU: readonly Situacao[] = ['publicado', 'envio_confirmado', 'arte_salva'];

export interface OfertaLinha {
  id: string;
  nome: string;
  loja: LojaId;
  preco: number | null;
  precoAnterior: number | null;
  cupom: string | null;
  criadoEm: string;
}

export interface LinkLinha {
  id: string;
  ofertaId: string;
  canal: CanalTipo;
  modo: 'direto' | 'redirecionado';
  slug: string | null;
  urlAfiliada: string;
  criadoEm: string;
}

export interface DestinoLinha {
  id: string;
  tipo: CanalTipo;
  nome: string;
  ativo: boolean;
  /** Telegram: @ ou id do canal onde o bot publica (null = publicação manual). */
  chat?: string | null;
}

export interface PublicacaoLinha {
  id: string;
  ofertaId: string;
  destinoId: string;
  linkId: string;
  canal: CanalTipo;
  situacao: Situacao;
  publicadoEm: string | null;
  criadoEm: string;
  erro: string | null;
}

/** Só cliques válidos (sem prévias e robôs). */
export interface CliqueLinha {
  linkId: string;
  ocorridoEm: string;
}

export interface DadosPerfil {
  ofertas: OfertaLinha[];
  links: LinkLinha[];
  destinos: DestinoLinha[];
  publicacoes: PublicacaoLinha[];
  cliques: CliqueLinha[];
}

export const DADOS_VAZIOS: DadosPerfil = { ofertas: [], links: [], destinos: [], publicacoes: [], cliques: [] };

export const CANAIS_ORDEM: readonly CanalTipo[] = ['stories', 'whatsapp', 'telegram'];
const FUSO = 'America/Sao_Paulo';
const DIA_MS = 24 * 60 * 60 * 1000;

/** "2026-12-03" no horário de Brasília. */
export function diaLocal(instante: Date | string): string {
  const d = typeof instante === 'string' ? new Date(instante) : instante;
  return new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

/** Os `dias` dias que terminam hoje (Brasília), do mais antigo para hoje. */
export function diasDoPeriodo(dias: number, agora: Date): string[] {
  const saida: string[] = [];
  for (let i = dias - 1; i >= 0; i--) saida.push(diaLocal(new Date(agora.getTime() - i * DIA_MS)));
  return [...new Set(saida)];
}

export interface OfertaResumo extends OfertaLinha {
  cliques: number;
  cliquesPeriodo: number;
  canais: CanalTipo[];
  medicaoPropria: boolean;
  ultimaPublicacao: string | null;
  publicacoes: number;
}

export interface PublicacaoResumo extends PublicacaoLinha {
  destino: string;
  oferta: string;
  slug: string | null;
  cliquesDoLink: number;
}

export interface Painel {
  dias: string[];
  resumo: { ofertas: number; cliques: number; publicacoes: number; canais: number };
  porDia: { dia: string; cliques: number }[];
  porCanal: { canal: CanalTipo; cliques: number }[];
  ofertas: OfertaResumo[];
  publicacoes: PublicacaoResumo[];
}

export function montarPainel(d: DadosPerfil, dias: number, agora: Date): Painel {
  const periodo = diasDoPeriodo(dias, agora);
  const noPeriodo = new Set(periodo);
  const linkPorId = new Map(d.links.map((l) => [l.id, l]));
  const ofertaPorId = new Map(d.ofertas.map((o) => [o.id, o]));
  const destinoPorId = new Map(d.destinos.map((x) => [x.id, x]));

  const cliquesPorLink = new Map<string, number>();
  const cliquesPeriodoPorLink = new Map<string, number>();
  const porDia = new Map(periodo.map((dia) => [dia, 0]));
  const porCanal = new Map<CanalTipo, number>(CANAIS_ORDEM.map((c) => [c, 0]));
  let cliquesPeriodo = 0;
  for (const c of d.cliques) {
    const link = linkPorId.get(c.linkId);
    if (!link) continue;
    cliquesPorLink.set(c.linkId, (cliquesPorLink.get(c.linkId) ?? 0) + 1);
    const dia = diaLocal(c.ocorridoEm);
    if (!noPeriodo.has(dia)) continue;
    cliquesPeriodo++;
    cliquesPeriodoPorLink.set(c.linkId, (cliquesPeriodoPorLink.get(c.linkId) ?? 0) + 1);
    porDia.set(dia, (porDia.get(dia) ?? 0) + 1);
    porCanal.set(link.canal, (porCanal.get(link.canal) ?? 0) + 1);
  }

  const publicacoesPeriodo = d.publicacoes.filter((p) => SAIU.includes(p.situacao) && p.publicadoEm && noPeriodo.has(diaLocal(p.publicadoEm)));
  const ofertasPeriodo = d.ofertas.filter((o) => noPeriodo.has(diaLocal(o.criadoEm)));

  const ofertas: OfertaResumo[] = d.ofertas
    .map((o) => {
      const links = d.links.filter((l) => l.ofertaId === o.id);
      const pubs = d.publicacoes.filter((p) => p.ofertaId === o.id && SAIU.includes(p.situacao));
      const ultima = pubs.map((p) => p.publicadoEm).filter((x): x is string => !!x).sort().at(-1) ?? null;
      return {
        ...o,
        cliques: links.reduce((s, l) => s + (cliquesPorLink.get(l.id) ?? 0), 0),
        cliquesPeriodo: links.reduce((s, l) => s + (cliquesPeriodoPorLink.get(l.id) ?? 0), 0),
        canais: CANAIS_ORDEM.filter((c) => links.some((l) => l.canal === c)),
        medicaoPropria: links.some((l) => l.modo === 'redirecionado'),
        ultimaPublicacao: ultima,
        publicacoes: pubs.length,
      };
    })
    .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));

  const publicacoes: PublicacaoResumo[] = d.publicacoes
    .map((p) => {
      const link = linkPorId.get(p.linkId);
      return {
        ...p,
        destino: destinoPorId.get(p.destinoId)?.nome ?? '—',
        oferta: ofertaPorId.get(p.ofertaId)?.nome ?? '—',
        slug: link?.slug ?? null,
        cliquesDoLink: cliquesPorLink.get(p.linkId) ?? 0,
      };
    })
    .sort((a, b) => (b.publicadoEm ?? b.criadoEm).localeCompare(a.publicadoEm ?? a.criadoEm));

  return {
    dias: periodo,
    resumo: {
      ofertas: ofertasPeriodo.length,
      cliques: cliquesPeriodo,
      publicacoes: publicacoesPeriodo.length,
      canais: d.destinos.filter((x) => x.ativo).length,
    },
    porDia: periodo.map((dia) => ({ dia, cliques: porDia.get(dia) ?? 0 })),
    porCanal: CANAIS_ORDEM.map((canal) => ({ canal, cliques: porCanal.get(canal) ?? 0 })),
    ofertas,
    publicacoes,
  };
}

/** "R$ 189,90" */
export function reais(valor: number | null): string {
  return valor === null ? '—' : valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/** "03/12 14:05" no horário de Brasília. */
export function dataCurta(instante: string | null): string {
  if (!instante) return '—';
  return new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
    .format(new Date(instante))
    .replace(',', '');
}

/** "03/12" a partir de "2026-12-03". */
export function diaCurto(dia: string): string {
  return `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
}

export function numero(n: number): string {
  return n.toLocaleString('pt-BR');
}
