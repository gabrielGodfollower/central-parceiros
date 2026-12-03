// Workers KV: cópia dos links (para o link funcionar mesmo com o Supabase fora)
// e fila de cliques pendentes (quando o Supabase não respondeu).
//
// Limites do plano grátis (por dia): 100 mil leituras, 1 mil gravações, 1 mil exclusões, 1 mil listagens.
// Por isso: leitura a cada clique; gravação só quando o link é novo ou mudou; fila só quando o banco falha.

import { REGRA_SLUG, TIPOS_CLIQUE, APARELHOS } from '@central/contratos';
import type { Clique, DestinoLink } from './supabase.ts';

/** O mínimo do KVNamespace que o Worker usa (facilita o teste). */
export interface ArmazemKv {
  get(chave: string, tipo: 'json'): Promise<unknown>;
  put(chave: string, valor: string, opcoes?: { expirationTtl?: number; metadata?: unknown }): Promise<void>;
  delete(chave: string): Promise<void>;
  list(opcoes: { prefix: string; limit?: number }): Promise<{ keys: { name: string; metadata?: unknown }[] }>;
}

const PREFIXO_LINK = 'L:';
export const PREFIXO_PENDENTE = 'P:';
/** Clique pendente some sozinho depois de 7 dias (o banco também não aceita mais velho que isso). */
export const VIDA_PENDENTE_S = 7 * 24 * 60 * 60;

interface CopiaGravada {
  u: string | null;
  a: boolean;
}

export async function lerCopia(kv: ArmazemKv, slug: string): Promise<DestinoLink | null> {
  try {
    const v = (await kv.get(PREFIXO_LINK + slug, 'json')) as CopiaGravada | null;
    if (!v || typeof v.a !== 'boolean') return null;
    if (v.a && typeof v.u !== 'string') return null;
    return { url: v.a ? v.u : null, ativo: v.a };
  } catch {
    return null; // KV fora: segue como se não houvesse cópia
  }
}

export async function gravarCopia(kv: ArmazemKv, slug: string, link: DestinoLink): Promise<void> {
  const v: CopiaGravada = { u: link.url, a: link.ativo };
  await kv.put(PREFIXO_LINK + slug, JSON.stringify(v));
}

export async function apagarCopia(kv: ArmazemKv, slug: string): Promise<void> {
  await kv.delete(PREFIXO_LINK + slug);
}

export function mesmaCopia(a: DestinoLink, b: DestinoLink): boolean {
  return a.ativo === b.ativo && a.url === b.url;
}

/** O clique vai inteiro nos metadados (até 1 KB): a listagem já traz tudo, sem leitura extra. */
export async function guardarPendente(kv: ArmazemKv, c: Clique): Promise<void> {
  await kv.put(PREFIXO_PENDENTE + c.evento, '', { expirationTtl: VIDA_PENDENTE_S, metadata: c });
}

export function lerPendente(meta: unknown): Clique | null {
  if (!meta || typeof meta !== 'object') return null;
  const m = meta as Record<string, unknown>;
  const texto = (v: unknown) => (typeof v === 'string' ? v : null);
  if (typeof m.evento !== 'string' || typeof m.slug !== 'string' || !REGRA_SLUG.test(m.slug)) return null;
  if (!(TIPOS_CLIQUE as readonly unknown[]).includes(m.tipo)) return null;
  if (typeof m.ocorrido_em !== 'string') return null;
  return {
    evento: m.evento,
    slug: m.slug,
    tipo: m.tipo as Clique['tipo'],
    ocorrido_em: m.ocorrido_em,
    pais: texto(m.pais),
    aparelho: (APARELHOS as readonly unknown[]).includes(m.aparelho) ? (m.aparelho as Clique['aparelho']) : null,
    origem: texto(m.origem),
  };
}
