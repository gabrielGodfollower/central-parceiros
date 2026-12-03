// Código do link curto (ex.: k7m2p-st): 5 letras/números sorteados + o canal.
// O sorteio usa o gerador criptográfico e descarta bytes que deixariam algumas letras mais prováveis.
import { REGRA_SLUG, SLUGS_RESERVADOS, type CanalTipo } from '@central/contratos';

/** Sem i, l, o, 0 e 1: não confundem quando alguém lê ou digita o link. */
export const ALFABETO_SLUG = 'abcdefghjkmnpqrstuvwxyz23456789';
export const TAMANHO_CODIGO = 5;
export const SUFIXO_CANAL: Record<CanalTipo, string> = { stories: 'st', whatsapp: 'wa', telegram: 'tg' };

export type Sorteio = (quantidade: number) => Uint8Array;
const sorteioSeguro: Sorteio = (n) => crypto.getRandomValues(new Uint8Array(n));

export function slugValido(slug: string): boolean {
  return REGRA_SLUG.test(slug) && !(SLUGS_RESERVADOS as readonly string[]).includes(slug);
}

export function gerarSlug(canal: CanalTipo, sortear: Sorteio = sorteioSeguro): string {
  const limite = 256 - (256 % ALFABETO_SLUG.length);
  let codigo = '';
  for (let rodada = 0; rodada < 20 && codigo.length < TAMANHO_CODIGO; rodada++) {
    for (const b of sortear(TAMANHO_CODIGO * 2)) {
      if (b < limite && codigo.length < TAMANHO_CODIGO) codigo += ALFABETO_SLUG[b % ALFABETO_SLUG.length];
    }
  }
  const slug = `${codigo}-${SUFIXO_CANAL[canal]}`;
  if (codigo.length < TAMANHO_CODIGO || !slugValido(slug)) throw new Error('Não foi possível sortear o código do link.');
  return slug;
}

/** Link curto completo: endereço do redirecionador + código. */
export function linkCurto(endereco: string, slug: string): string {
  return `${endereco.replace(/\/+$/, '')}/${slug}`;
}
