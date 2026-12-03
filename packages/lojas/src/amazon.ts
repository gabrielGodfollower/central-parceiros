// Amazon (Associados): link limpo /dp/ASIN + ?tag=SUA-TAG.
// Link direto, sem o redirecionador: o público precisa ver que vai para a Amazon (decisão de 03/12/2026).
// Os cliques e vendas de cada canal aparecem no relatório da Amazon quando cada canal tem a própria tag.

import { NOME_CANAL, type CanalTipo } from '@central/contratos';
import { limparParametros, textoDe } from './limpar.ts';
import type { Adaptador, Campo } from './tipos.ts';

/** Ex.: suatag-20 (no Brasil as tags terminam em -20 a -29). Mesma regra do PIT PROMOS. */
export const REGRA_TAG_AMAZON = /^[a-z0-9][a-z0-9_-]{1,60}-2\d$/i;
const ASIN = /\/(?:dp|gp\/product|gp\/aw\/d|exec\/obidos\/asin|o\/asin)\/([A-Z0-9]{10})(?:[/?]|$)/i;

const erroTag = 'A tag termina com -20 (ex.: suatag-20).';

// Mesma ordem das abas da Nova oferta.
const ORDEM: CanalTipo[] = ['stories', 'whatsapp', 'telegram'];
const camposPorCanal: Campo[] = ORDEM.map((canal) => ({
  chave: `tag_${canal}`,
  rotulo: `Tag só para ${NOME_CANAL[canal]}`,
  ajuda: '',
  exemplo: `suatag${canal.slice(0, 2)}-20`,
  obrigatorio: false,
  regra: REGRA_TAG_AMAZON,
  erro: erroTag,
}));

export const amazon: Adaptador = {
  id: 'amazon',
  modo: 'direto',
  usaSegredo: false,
  ondeAchar:
    'Site Associados Amazon (associados.amazon.com.br): a tag aparece no topo. Tags por canal são opcionais: crie em "Gerenciar IDs de rastreamento" e o relatório da Amazon separa as vendas de cada canal.',
  campos: [
    {
      chave: 'tag',
      rotulo: 'Tag de associado',
      ajuda: 'Usada em todos os canais que não tiverem tag própria.',
      exemplo: 'suatag-20',
      obrigatorio: true,
      regra: REGRA_TAG_AMAZON,
      erro: erroTag,
    },
    ...camposPorCanal,
  ],
  idDoProduto(url) {
    return url.pathname.match(ASIN)?.[1]?.toUpperCase() ?? null;
  },
  limpar(url) {
    const asin = this.idDoProduto(url);
    return asin ? new URL(`https://www.amazon.com.br/dp/${asin}`) : limparParametros(url);
  },
  montar(url, { canal, dados }) {
    const asin = this.idDoProduto(url);
    if (!asin) return { tipo: 'erro', motivo: 'sem-produto', mensagem: 'Não achei o código do produto (ASIN) neste link da Amazon.' };
    const tag = textoDe(dados, `tag_${canal}`) || textoDe(dados, 'tag');
    if (!REGRA_TAG_AMAZON.test(tag)) return { tipo: 'erro', motivo: 'sem-config', mensagem: 'Falta a sua tag da Amazon em Configurações.' };
    const final = new URL(`https://www.amazon.com.br/dp/${asin}`);
    final.searchParams.set('tag', tag);
    return { tipo: 'pronto', url: final.toString(), idLoja: tag };
  },
};
