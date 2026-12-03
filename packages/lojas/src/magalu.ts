// Magalu (Parceiro Magalu / Divulgador): link de produto no formato que o portal gera, com os SEUS códigos:
// /SLUG/p/CODIGO/CAT/SUB/?seller_id=...&partner_id=SEU&promoter_id=SEU&utm_source=divulgador&utm_medium=magalu&utm_campaign=SEU
// Vem do PIT PROMOS (lib/meuAfiliado.ts, linkMagalu). Aceita link da loja, da lojinha (magazinevoce) e de oferta de outro divulgador.

import { pertence } from '@central/nucleo';
import { limparParametros, textoDe } from './limpar.ts';
import type { Adaptador } from './tipos.ts';

interface Partes {
  slug: string;
  codigo: string;
  resto: string[];
}

function partesDoProduto(url: URL): Partes | null {
  const host = url.hostname.toLowerCase();
  if (!pertence(host, 'magazineluiza.com.br') && !pertence(host, 'magazinevoce.com.br')) return null;
  const partes = url.pathname.split('/').filter(Boolean);
  let i = partes.indexOf('p');
  let pulo = 1;
  if (i < 0) {
    i = partes.findIndex((x, k) => x === 'divulgador' && partes[k + 1] === 'oferta');
    pulo = 2;
  }
  const codigo = partes[i + pulo];
  const slug = partes[i - 1];
  if (i < 1 || !codigo || !slug) return null;
  return { slug, codigo, resto: partes.slice(i + pulo + 1, i + pulo + 3) };
}

function linkDoProduto(url: URL, p: Partes): URL {
  const novo = new URL(`https://www.magazineluiza.com.br/${[p.slug, 'p', p.codigo, ...p.resto].join('/')}/`);
  novo.searchParams.set('seller_id', url.searchParams.get('seller_id') || 'magazineluiza');
  return novo;
}

const REGRA_ID = /^[A-Za-z0-9_-]{1,40}$/;

export const magalu: Adaptador = {
  id: 'magalu',
  modo: 'redirecionado',
  usaSegredo: false,
  ondeAchar: 'Gere um link de produto no Parceiro Magalu e copie o que vem depois de promoter_id= e de partner_id=.',
  campos: [
    {
      chave: 'promoter',
      rotulo: 'promoter_id',
      ajuda: 'O seu código de divulgador.',
      exemplo: '1234567',
      obrigatorio: true,
      regra: REGRA_ID,
      erro: 'Copie só o valor de promoter_id.',
    },
    {
      chave: 'partner',
      rotulo: 'partner_id',
      ajuda: 'O código de parceiro que vem no mesmo link.',
      exemplo: '3440',
      obrigatorio: true,
      regra: REGRA_ID,
      erro: 'Copie só o valor de partner_id.',
    },
  ],
  idDoProduto(url) {
    return partesDoProduto(url)?.codigo ?? null;
  },
  limpar(url) {
    const p = partesDoProduto(url);
    return p ? linkDoProduto(url, p) : limparParametros(url);
  },
  montar(url, { dados }) {
    const promoter = textoDe(dados, 'promoter');
    const partner = textoDe(dados, 'partner');
    if (!promoter || !partner) return { tipo: 'erro', motivo: 'sem-config', mensagem: 'Falta o promoter_id ou o partner_id do Magalu em Configurações.' };
    const p = partesDoProduto(url);
    if (!p) return { tipo: 'erro', motivo: 'sem-produto', mensagem: 'Não achei o código do produto Magalu neste link.' };
    const final = linkDoProduto(url, p);
    final.searchParams.set('partner_id', partner);
    final.searchParams.set('promoter_id', promoter);
    final.searchParams.set('utm_source', 'divulgador');
    final.searchParams.set('utm_medium', 'magalu');
    final.searchParams.set('utm_campaign', promoter);
    return { tipo: 'pronto', url: final.toString(), idLoja: promoter };
  },
};
