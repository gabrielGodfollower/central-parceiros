// Shein (programa de afiliados da Shein Brasil): o link de afiliado só sai do painel oficial
// (br.shein.com/affiliate → Ferramentas → Gerador de link). Link copiado direto do site ou do app não dá comissão,
// e não há forma oficial de pôr o código de afiliado num link comum. Por isso o programa não monta link da Shein:
// ela cola o link do painel e o programa usa como está, dentro do link curto de cada canal (que conta os cliques).
// O link curto só redireciona para o endereço inteiro, sem mexer nos parâmetros dela.

import { pertence } from '@central/nucleo';
import { limparParametros } from './limpar.ts';
import type { Adaptador } from './tipos.ts';

/** Endereços que só o painel de afiliado gera (link curto e o link de app). */
function ehLinkDoPainel(url: URL): boolean {
  const host = url.hostname.toLowerCase();
  return pertence(host, 'shein.top') || host === 'onelink.shein.com';
}

/** Parâmetros que levam o código de afiliado no link longo do painel. */
const PARAM_AFILIADO_SHEIN = ['url_from', 'aff_id'];

const ONDE = 'Gere o link no painel de afiliado da Shein (Ferramentas › Gerador de link) e cole na Nova oferta.';

export const shein: Adaptador = {
  id: 'shein',
  modo: 'redirecionado',
  usaSegredo: false,
  ondeAchar: ONDE,
  campos: [],
  soLinkColado: true,
  idDoProduto(url) {
    // br.shein.com/Vestido-Midi-p-12345678.html (ou ...-p-12345678-cat-1234.html no formato antigo)
    return url.pathname.match(/-p-(\d{4,})(?:-cat-\d+)?\.html$/i)?.[1] ?? null;
  },
  limpar(url) {
    if (ehLinkDoPainel(url)) {
      const igual = new URL(url.href);
      igual.hash = '';
      return igual;
    }
    // Endereço do produto (fica na oferta): sem o afiliado de ninguém.
    const limpo = limparParametros(url);
    for (const nome of PARAM_AFILIADO_SHEIN) limpo.searchParams.delete(nome);
    return limpo;
  },
  montar() {
    return { tipo: 'erro', motivo: 'sem-config', mensagem: `A Shein não deixa montar o link fora do painel. ${ONDE}` };
  },
  avisoDoLinkColado(url) {
    if (ehLinkDoPainel(url) || PARAM_AFILIADO_SHEIN.some((p) => url.searchParams.has(p))) return null;
    return 'Este parece o link comum do site da Shein, e link copiado do site não dá comissão. Gere o link no painel de afiliado (Ferramentas › Gerador de link) e cole esse.';
  },
};
