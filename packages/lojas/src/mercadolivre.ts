// Mercado Livre (Afiliados): link limpo + matt_word (etiqueta) e matt_tool (ID) da sua conta,
// os mesmos parâmetros dos links longos que o gerador do portal de afiliados cria (já usado no PIT PROMOS).
// Link direto, sem o redirecionador (decisão de 04/12/2026): segundo os guias, os termos do programa proíbem encurtar
// o link ou esconder que ele leva ao Mercado Livre. Cliques e vendas por canal ficam no painel do Mercado Livre
// quando cada canal tem a própria etiqueta (criada antes no painel).

import { NOME_CANAL, type CanalTipo } from '@central/contratos';
import { limparParametros, textoDe } from './limpar.ts';
import type { Adaptador, Campo } from './tipos.ts';

const REGRA_ETIQUETA = /^[A-Za-z0-9_.-]{2,60}$/;
const ERRO_ETIQUETA = 'Só letras, números, ponto, hífen e sublinhado.';

// Mesma ordem das abas da Nova oferta.
const ORDEM: CanalTipo[] = ['stories', 'whatsapp', 'telegram'];
const etiquetasPorCanal: Campo[] = ORDEM.map((canal) => ({
  chave: `etiqueta_${canal}`,
  rotulo: `Etiqueta só para ${NOME_CANAL[canal]}`,
  ajuda: '',
  exemplo: `suaetiqueta${canal.slice(0, 2)}`,
  obrigatorio: false,
  regra: REGRA_ETIQUETA,
  erro: ERRO_ETIQUETA,
}));

const ITEM = /(MLBU?)-?(\d{6,})/i;

export const mercadolivre: Adaptador = {
  id: 'mercadolivre',
  modo: 'direto',
  usaSegredo: false,
  ondeAchar:
    'Gere um link no portal de afiliados do Mercado Livre e abra o link longo: copie o que vem depois de matt_word= e de matt_tool=. Etiquetas por canal são opcionais: crie no painel do Mercado Livre e o relatório de lá separa cada canal.',
  campos: [
    {
      chave: 'etiqueta',
      rotulo: 'Etiqueta (matt_word)',
      ajuda: 'O nome da sua conta de afiliado no link.',
      exemplo: 'suaetiqueta',
      obrigatorio: true,
      regra: REGRA_ETIQUETA,
      erro: ERRO_ETIQUETA,
    },
    {
      chave: 'ferramenta',
      rotulo: 'ID da ferramenta (matt_tool)',
      ajuda: 'Número que vem no link do portal.',
      exemplo: '12345678',
      obrigatorio: true,
      regra: /^[A-Za-z0-9_-]{2,40}$/,
      erro: 'Copie só o valor de matt_tool (normalmente números).',
    },
    ...etiquetasPorCanal,
  ],
  idDoProduto(url) {
    const m = url.pathname.match(ITEM);
    return m ? `${m[1]!.toUpperCase()}${m[2]}` : null;
  },
  limpar(url) {
    return limparParametros(url);
  },
  montar(url, { canal, dados }) {
    const etiqueta = textoDe(dados, `etiqueta_${canal}`) || textoDe(dados, 'etiqueta');
    const ferramenta = textoDe(dados, 'ferramenta');
    if (!etiqueta || !ferramenta) return { tipo: 'erro', motivo: 'sem-config', mensagem: 'Falta a etiqueta ou o ID de afiliado do Mercado Livre em Configurações.' };
    const final = limparParametros(url);
    final.searchParams.set('matt_word', etiqueta);
    final.searchParams.set('matt_tool', ferramenta);
    const aviso = this.idDoProduto(url) ? undefined : 'Não achei o código do produto (MLB...). Confira se o link é da página do produto.';
    return { tipo: 'pronto', url: final.toString(), idLoja: etiqueta, ...(aviso ? { aviso } : {}) };
  },
};
