import type { LojaId } from '@central/contratos';
import { lerUrl } from './url.ts';

// Domínios de cada loja, incluindo os encurtadores oficiais delas (subdomínios entram junto).
// Só o domínio: as regras de afiliado de cada loja ficam no adaptador dela (packages/lojas).
// O banco usa a mesma lista para só aceitar link curto que leve a uma dessas lojas (teste de contrato confere).
export const DOMINIOS: Record<LojaId, readonly string[]> = {
  shopee: ['shopee.com.br', 'shp.ee', 'shope.ee'],
  amazon: ['amazon.com.br', 'amzn.to', 'a.co'],
  mercadolivre: ['mercadolivre.com.br', 'mercadolivre.com', 'mercadolibre.com', 'meli.la'],
  magalu: ['magazineluiza.com.br', 'magazinevoce.com.br', 'magalu.com'],
  // br.shein.com, onelink.shein.com (link do painel de afiliado) e shein.top (link curto do painel).
  shein: ['shein.com', 'shein.top'],
};

/** Encurtadores oficiais: o link não diz qual é o produto; o programa abre (lado Rust) para descobrir. */
export const ENCURTADORES: readonly string[] = ['amzn.to', 'a.co', 'meli.la', 's.shopee.com.br', 'shp.ee', 'shope.ee', 'divulgador.magalu.com'];

export function pertence(host: string, dominio: string): boolean {
  return host === dominio || host.endsWith(`.${dominio}`);
}

/** O link é de um encurtador de loja (amzn.to, meli.la...)? */
export function ehEncurtador(texto: string): boolean {
  const lida = lerUrl(texto);
  return lida.ok && ENCURTADORES.includes(lida.host);
}

/** Descobre a loja pelo endereço do link. Devolve null se não for de uma loja atendida. */
export function detectarLoja(texto: string): LojaId | null {
  const lida = lerUrl(texto);
  if (!lida.ok) return null;
  for (const [loja, dominios] of Object.entries(DOMINIOS) as [LojaId, string[]][]) {
    if (dominios.some((d) => pertence(lida.host, d))) return loja;
  }
  return null;
}
