// Mercado Livre (Afiliados): link limpo + matt_word (etiqueta) e matt_tool (ID) da sua conta,
// os mesmos parâmetros dos links longos que o gerador do portal de afiliados cria (já usado no PIT PROMOS).

import { limparParametros, textoDe } from './limpar.ts';
import type { Adaptador } from './tipos.ts';

const ITEM = /(MLBU?)-?(\d{6,})/i;

export const mercadolivre: Adaptador = {
  id: 'mercadolivre',
  modo: 'redirecionado',
  usaSegredo: false,
  ondeAchar: 'Gere um link no portal de afiliados do Mercado Livre e abra o link longo: copie o que vem depois de matt_word= e de matt_tool=.',
  campos: [
    {
      chave: 'etiqueta',
      rotulo: 'Etiqueta (matt_word)',
      ajuda: 'O nome da sua conta de afiliado no link.',
      exemplo: 'suaetiqueta',
      obrigatorio: true,
      regra: /^[A-Za-z0-9_.-]{2,60}$/,
      erro: 'Só letras, números, ponto, hífen e sublinhado.',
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
  ],
  idDoProduto(url) {
    const m = url.pathname.match(ITEM);
    return m ? `${m[1]!.toUpperCase()}${m[2]}` : null;
  },
  limpar(url) {
    return limparParametros(url);
  },
  montar(url, { dados }) {
    const etiqueta = textoDe(dados, 'etiqueta');
    const ferramenta = textoDe(dados, 'ferramenta');
    if (!etiqueta || !ferramenta) return { tipo: 'erro', motivo: 'sem-config', mensagem: 'Falta a etiqueta ou o ID de afiliado do Mercado Livre em Configurações.' };
    const final = limparParametros(url);
    final.searchParams.set('matt_word', etiqueta);
    final.searchParams.set('matt_tool', ferramenta);
    const aviso = this.idDoProduto(url) ? undefined : 'Não achei o código do produto (MLB...). Confira se o link é da página do produto.';
    return { tipo: 'pronto', url: final.toString(), idLoja: etiqueta, ...(aviso ? { aviso } : {}) };
  },
};
