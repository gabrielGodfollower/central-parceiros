import type { LojaId } from '@central/contratos';
import { lerUrl } from './url.ts';

// Domínios de cada loja, incluindo os encurtadores oficiais delas.
// Só o domínio: as regras de afiliado de cada loja ficam no adaptador dela (etapa 5).
const DOMINIOS: Record<LojaId, string[]> = {
  shopee: ['shopee.com.br', 's.shopee.com.br', 'shp.ee'],
  amazon: ['amazon.com.br', 'amzn.to', 'a.co'],
  mercadolivre: ['mercadolivre.com.br', 'mercadolivre.com', 'mercadolibre.com', 'meli.la'],
  magalu: ['magazineluiza.com.br', 'magazinevoce.com.br', 'magalu.com', 'divulgador.magalu.com'],
};

function pertence(host: string, dominio: string): boolean {
  return host === dominio || host.endsWith(`.${dominio}`);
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
