// Shopee (Afiliados): o link vem da API oficial (`generateShortLink`), com sub_ids que dizem o canal e um código
// da publicação. Assim o relatório de conversões da Shopee mostra de qual publicação veio cada venda.
// Link direto, sem o redirecionador (decisão do Pit em 04/12/2026): os Termos (2.2 e 4.4) pedem o link de afiliado
// sem alteração e visível para quem clica.
// A chamada é feita do lado Rust (src-tauri/src/lojas.rs), com a senha da API lida do Cofre do Windows.

import { limparParametros, textoDe } from './limpar.ts';
import type { Adaptador } from './tipos.ts';

export const REGRA_APP_ID_SHOPEE = /^\d{4,20}$/;
/** A Shopee aceita até 5 sub_ids; usamos só letras e números. */
export const MAX_SUB_IDS = 5;

/** Sub_ids do link: canal e código da publicação sem o hífen (ex.: ["stories", "k7m2pst"]). */
export function subIdsShopee(canal: string, slug: string | null): string[] {
  return [canal, ...(slug ? [slug] : [])].map((s) => s.replace(/[^A-Za-z0-9]/g, '')).filter(Boolean);
}

export const shopee: Adaptador = {
  id: 'shopee',
  modo: 'direto',
  usaSegredo: true,
  ondeAchar:
    'Portal de afiliados da Shopee → Open API. O acesso à API é pedido à Shopee e pode levar alguns dias. Enquanto isso, dá para colar o link que o portal gera.',
  campos: [
    {
      chave: 'app_id',
      rotulo: 'App ID da API',
      ajuda: 'Número da sua aplicação na Open API de afiliados.',
      exemplo: '18300000000',
      obrigatorio: true,
      regra: REGRA_APP_ID_SHOPEE,
      erro: 'O App ID tem só números.',
    },
  ],
  idDoProduto(url) {
    const m = url.pathname.match(/-i\.(\d+)\.(\d+)/) ?? url.pathname.match(/\/product\/(\d+)\/(\d+)/);
    return m ? `${m[1]}.${m[2]}` : null;
  },
  limpar(url) {
    return limparParametros(url);
  },
  montar(url, { canal, slug, dados }) {
    const appId = textoDe(dados, 'app_id');
    if (!REGRA_APP_ID_SHOPEE.test(appId)) return { tipo: 'erro', motivo: 'sem-config', mensagem: 'Falta o App ID da API da Shopee em Configurações.' };
    return { tipo: 'api-shopee', appId, originUrl: limparParametros(url).toString(), subIds: subIdsShopee(canal, slug) };
  },
};
