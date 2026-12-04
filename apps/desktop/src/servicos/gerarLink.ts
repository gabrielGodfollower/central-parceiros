// Do link colado ao link do canal: abre encurtado, gera o link de afiliado, sorteia o código curto e grava.

import type { CanalTipo, LojaId } from '@central/contratos';
import { ADAPTADORES, lerLinkDeLoja, linkComoEsta, montarLink, type DadosLoja, type ModoLink } from '@central/lojas';
import { gerarSlug, linkCurto, type Sorteio } from '@central/nucleo';
import type { Perfil } from './autenticacao.ts';
import type { Banco, Ponte } from './afiliados.ts';
import { ENDERECO_LINKS } from './config.ts';

export type Leitura =
  | { ok: true; loja: LojaId; url: URL; produto: string | null; colado: string; abertoDe: string | null }
  | { ok: false; mensagem: string };

/** Lê o link colado; se for encurtado (amzn.to, meli.la...), pede ao programa para abrir antes. */
export async function lerProduto(texto: string, ponte: Ponte): Promise<Leitura> {
  const colado = texto.trim();
  let r = lerLinkDeLoja(colado);
  let abertoDe: string | null = null;
  if (!r.ok && r.motivo === 'encurtado') {
    if (!ponte.disponivel) return { ok: false, mensagem: 'Link encurtado só abre dentro do programa. Abra no navegador e cole o endereço da loja.' };
    try {
      const final = await ponte.abrirEncurtado(colado);
      r = lerLinkDeLoja(final);
      abertoDe = colado;
    } catch (e) {
      return { ok: false, mensagem: e instanceof Error ? e.message : 'Não consegui abrir o link encurtado.' };
    }
    if (!r.ok && r.motivo === 'encurtado') return { ok: false, mensagem: 'O link encurtado não levou a uma loja.' };
  }
  if (!r.ok) return { ok: false, mensagem: r.mensagem };
  return { ok: true, loja: r.loja, url: r.url, produto: r.produto, colado, abertoDe };
}

export interface ProdutoDigitado {
  nome: string;
  preco: number | null;
  precoAnterior: number | null;
  cupom: string | null;
}

export interface LinkGerado {
  /** Id do link no banco (a publicação aponta para ele). */
  id: string;
  ofertaId: string;
  canal: CanalTipo;
  modo: ModoLink;
  urlAfiliada: string;
  slug: string | null;
  /** O que vai para o público: link curto (conta cliques) ou o link direto da loja. */
  publico: string;
  aviso?: string;
}

export interface PedidoLink {
  perfil: Perfil;
  canal: CanalTipo;
  leitura: Extract<Leitura, { ok: true }>;
  produto: ProdutoDigitado;
  dados: DadosLoja | undefined;
  /** "O link que colei já é o meu link de afiliado." */
  comoEsta: boolean;
  /** Oferta já criada nesta tela (outro canal do mesmo produto): reaproveita. */
  ofertaId: string | null;
}

export interface Dependencias {
  banco: Banco;
  ponte: Ponte;
  aoCriarOferta: (id: string) => void;
  endereco?: string;
  sortear?: Sorteio;
}

const TENTATIVAS = 3;

export async function gerarLinkDoCanal(p: PedidoLink, d: Dependencias): Promise<LinkGerado> {
  const { loja, url } = p.leitura;
  const adaptador = ADAPTADORES[loja];
  const modo = adaptador.modo;
  // Shein: o link de afiliado só sai do painel da loja, então é sempre o link colado.
  const usarColado = p.comoEsta || !!adaptador.soLinkColado;
  const nome = p.produto.nome.trim();
  if (!nome) throw new Error('Escreva o nome do produto.');
  let ofertaId = p.ofertaId;

  for (let tentativa = 0; tentativa < TENTATIVAS; tentativa++) {
    const slug = modo === 'redirecionado' ? gerarSlug(p.canal, d.sortear) : null;
    let urlAfiliada: string;
    let idLoja: string | null = null;
    let aviso: string | undefined;

    if (usarColado) {
      const proprio = linkComoEsta(p.leitura.colado, loja);
      if (!proprio) throw new Error('O link colado não é desta loja.');
      urlAfiliada = proprio;
      aviso = adaptador.avisoDoLinkColado?.(new URL(proprio)) ?? undefined;
    } else {
      // Shopee é link direto, mas cada publicação ganha um código próprio nos sub_ids (vai gravado em id_loja),
      // para achar a publicação no relatório de conversões da Shopee.
      const codigo = slug ?? (loja === 'shopee' ? gerarSlug(p.canal, d.sortear) : null);
      const m = montarLink(loja, url, { canal: p.canal, slug: codigo, dados: p.dados ?? {} });
      if (m.tipo === 'erro') throw new Error(m.mensagem);
      if (m.tipo === 'api-shopee') {
        if (!d.ponte.disponivel) throw new Error('A API da Shopee só funciona dentro do programa instalado.');
        urlAfiliada = await d.ponte.shopeeLinkCurto(p.perfil.id, m.appId, m.originUrl, m.subIds);
        idLoja = m.subIds.join('-');
      } else {
        urlAfiliada = m.url;
        idLoja = m.idLoja;
        aviso = m.aviso;
      }
    }

    if (!ofertaId) {
      ofertaId = await d.banco.criarOferta(p.perfil, {
        loja,
        nome,
        urlProduto: url.toString(),
        preco: p.produto.preco,
        precoAnterior: p.produto.precoAnterior,
        cupom: p.produto.cupom?.trim() || null,
      });
      d.aoCriarOferta(ofertaId);
    }

    const r = await d.banco.criarLink(p.perfil, { ofertaId, canal: p.canal, modo, urlAfiliada, idLoja, slug });
    if (r !== 'slug-repetido') {
      const publico = slug ? linkCurto(d.endereco ?? ENDERECO_LINKS, slug) : urlAfiliada;
      return { id: r.id, ofertaId, canal: p.canal, modo, urlAfiliada, slug, publico, ...(aviso ? { aviso } : {}) };
    }
  }
  throw new Error('Não consegui um código livre para o link. Tente de novo.');
}
