// Um adaptador por loja: o que a pessoa cadastra, como limpar o link e como pôr o afiliado dela.
// Sem rede e sem segredo: a parte da Shopee que fala com a API fica no lado Rust do programa.

import { DA_LOJA, LOJAS, NOME_LOJA, type LojaId } from '@central/contratos';
import { detectarLoja, ehEncurtador, lerUrl } from '@central/nucleo';
import { amazon } from './amazon.ts';
import { magalu } from './magalu.ts';
import { mercadolivre } from './mercadolivre.ts';
import { shein } from './shein.ts';
import { shopee } from './shopee.ts';
import type { Adaptador, ContextoMontagem, DadosLoja, Montagem } from './tipos.ts';

export { REGRA_TAG_AMAZON } from './amazon.ts';
export { ehParametroDeAfiliado, limparParametros } from './limpar.ts';
export { decodificar, lerPaginaProduto, numeroDePreco, tirarNomeDaLoja, type ProdutoDaPagina } from './pagina.ts';
export { MAX_SUB_IDS, REGRA_APP_ID_SHOPEE, subIdsShopee } from './shopee.ts';
export type { Adaptador, Campo, ContextoMontagem, DadosLoja, DadosPorLoja, ModoLink, Montagem } from './tipos.ts';

export const ADAPTADORES: Record<LojaId, Adaptador> = { shopee, amazon, mercadolivre, magalu, shein };

const NOMES = LOJAS.map((l) => NOME_LOJA[l]);
/** "Shopee, Amazon, Mercado Livre, Magalu ou Shein" */
const LISTA_LOJAS = `${NOMES.slice(0, -1).join(', ')} ou ${NOMES.at(-1)}`;

export type LinkLido =
  | { ok: true; loja: LojaId; url: URL; produto: string | null }
  | { ok: false; motivo: 'vazio' | 'invalido' | 'encurtado' | 'loja'; mensagem: string };

/**
 * Lê o link colado: loja, endereço limpo (sem afiliado de ninguém) e código do produto.
 * Link encurtado (amzn.to, meli.la...) volta como "encurtado": o programa abre e chama de novo com o endereço final.
 */
export function lerLinkDeLoja(texto: string): LinkLido {
  const lida = lerUrl(texto);
  if (!lida.ok) {
    return lida.motivo === 'vazio'
      ? { ok: false, motivo: 'vazio', mensagem: 'Cole o link do produto.' }
      : { ok: false, motivo: 'invalido', mensagem: 'Isso não parece um link.' };
  }
  if (ehEncurtador(texto)) return { ok: false, motivo: 'encurtado', mensagem: 'Link encurtado: precisa abrir para saber o produto.' };
  const loja = detectarLoja(texto);
  if (!loja) return { ok: false, motivo: 'loja', mensagem: `Loja ainda não atendida. Use ${LISTA_LOJAS}.` };
  const adaptador = ADAPTADORES[loja];
  return { ok: true, loja, url: adaptador.limpar(lida.url), produto: adaptador.idDoProduto(lida.url) };
}

/** Erros de preenchimento, campo a campo (vazio = tudo certo). */
export function validarDados(loja: LojaId, dados: DadosLoja): Record<string, string> {
  const erros: Record<string, string> = {};
  for (const campo of ADAPTADORES[loja].campos) {
    const valor = (dados[campo.chave] ?? '').trim();
    if (!valor) {
      if (campo.obrigatorio) erros[campo.chave] = 'Preencha este campo.';
    } else if (!campo.regra.test(valor)) {
      erros[campo.chave] = campo.erro;
    }
  }
  return erros;
}

/** Só os campos conhecidos, sem espaços nas pontas e sem os vazios (é isso que vai para o banco). */
export function normalizarDados(loja: LojaId, dados: DadosLoja): DadosLoja {
  const saida: DadosLoja = {};
  for (const { chave } of ADAPTADORES[loja].campos) {
    const valor = (dados[chave] ?? '').trim();
    if (valor) saida[chave] = valor;
  }
  return saida;
}

/**
 * A loja tem tudo o que precisa no banco para gerar link (a senha da Shopee é conferida à parte, no Cofre).
 * Loja sem nada para preencher (Shein: link só do painel) está sempre pronta.
 */
export function lojaConfigurada(loja: LojaId, dados: DadosLoja | undefined): boolean {
  if (ADAPTADORES[loja].campos.length === 0) return true;
  return !!dados && Object.keys(validarDados(loja, dados)).length === 0;
}

/** Link de afiliado da pessoa para um link de loja já lido por `lerLinkDeLoja`. */
export function montarLink(loja: LojaId, url: URL, ctx: ContextoMontagem): Montagem {
  return ADAPTADORES[loja].montar(url, ctx);
}

/**
 * "Este link já é o meu link de afiliado": usa o link colado como está (ex.: link gerado no portal da Shopee
 * enquanto o acesso à API não sai). Só aceita link da própria loja ou do encurtador dela, sempre em https.
 */
export function linkComoEsta(texto: string, loja: LojaId): string | null {
  const lida = lerUrl(texto);
  if (!lida.ok || detectarLoja(texto) !== loja) return null;
  const url = new URL(lida.url.href);
  url.protocol = 'https:';
  return url.toString();
}

export const ORDEM_LOJAS: readonly LojaId[] = LOJAS;

/** Lojas com link direto (sem link curto): os cliques delas ficam só no relatório da loja. */
export const LOJAS_DIRETAS: readonly LojaId[] = LOJAS.filter((l) => ADAPTADORES[l].modo === 'direto');

/** "da Amazon e do Mercado Livre" */
export function textoLojasDiretas(): string {
  const nomes = LOJAS_DIRETAS.map((l) => DA_LOJA[l]);
  return nomes.length > 1 ? `${nomes.slice(0, -1).join(', ')} e ${nomes.at(-1)}` : (nomes[0] ?? '');
}
