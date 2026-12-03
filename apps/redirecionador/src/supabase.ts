// Única conversa do Worker com o banco: a função public.registrar_clique.
// Usa a chave PÚBLICA do projeto (publishable, papel anon) + o segredo do redirecionador.
// Nada de chave administrativa: sem o segredo, a função recusa; com ele, só registra clique
// e devolve o destino do link.

import type { Aparelho, TipoClique } from '@central/contratos';

export interface ConfigSupabase {
  SUPABASE_URL: string;
  SUPABASE_CHAVE_PUBLICA: string;
  CHAVE_REDIRECIONADOR: string;
}

/** Um acesso ao link curto, do jeito que vai para o banco (e para a fila, se o banco cair). */
export interface Clique {
  evento: string;
  slug: string;
  tipo: TipoClique;
  ocorrido_em: string;
  pais: string | null;
  aparelho: Aparelho | null;
  origem: string | null;
}

export interface DestinoLink {
  url: string | null;
  ativo: boolean;
}

export type ResultadoBanco =
  | { ok: true; link: DestinoLink | null }
  // temporaria: rede, tempo esgotado, 5xx ou 429 (vale guardar na fila e tentar de novo).
  // permanente: configuração errada (segredo, chave pública, URL) ou resposta fora do formato.
  | { ok: false; temporaria: boolean; motivo: string };

export type Buscar = (entrada: string, init: RequestInit) => Promise<Response>;

/** Corpo da chamada. Os nomes batem com os parâmetros da função SQL (conferido em teste). */
export function montarCorpo(cfg: ConfigSupabase, c: Clique): Record<string, string | null> {
  return {
    p_chave: cfg.CHAVE_REDIRECIONADOR,
    p_slug: c.slug,
    p_evento: c.evento,
    p_tipo: c.tipo,
    p_ocorrido_em: c.ocorrido_em,
    p_pais: c.pais,
    p_aparelho: c.aparelho,
    p_origem: c.origem,
  };
}

export async function registrarClique(
  cfg: ConfigSupabase,
  clique: Clique,
  buscar: Buscar,
  tempoLimiteMs: number,
): Promise<ResultadoBanco> {
  if (!cfg.SUPABASE_URL || !cfg.SUPABASE_CHAVE_PUBLICA || !cfg.CHAVE_REDIRECIONADOR) {
    return { ok: false, temporaria: false, motivo: 'configuração incompleta' };
  }
  let resp: Response;
  try {
    resp = await buscar(`${cfg.SUPABASE_URL.replace(/\/+$/, '')}/rest/v1/rpc/registrar_clique`, {
      method: 'POST',
      headers: {
        // Chave publishable vai só no apikey; no Authorization ela é recusada (não é JWT).
        apikey: cfg.SUPABASE_CHAVE_PUBLICA,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify(montarCorpo(cfg, clique)),
      signal: AbortSignal.timeout(tempoLimiteMs),
    });
  } catch (e) {
    return { ok: false, temporaria: true, motivo: `rede: ${e instanceof Error ? e.name : 'erro'}` };
  }

  if (!resp.ok) {
    const temporaria = resp.status >= 500 || resp.status === 429 || resp.status === 408;
    return { ok: false, temporaria, motivo: `HTTP ${resp.status}` };
  }

  let dados: unknown;
  try {
    dados = await resp.json();
  } catch {
    return { ok: false, temporaria: true, motivo: 'resposta sem JSON' };
  }
  if (!Array.isArray(dados)) return { ok: false, temporaria: false, motivo: 'resposta fora do formato' };
  if (dados.length === 0) return { ok: true, link: null };

  const linha = dados[0] as { url?: unknown; ativo?: unknown };
  if (typeof linha.ativo !== 'boolean') return { ok: false, temporaria: false, motivo: 'resposta fora do formato' };
  if (!linha.ativo) return { ok: true, link: { url: null, ativo: false } };
  const url = urlSegura(linha.url);
  if (!url) return { ok: false, temporaria: false, motivo: 'destino inválido no banco' };
  return { ok: true, link: { url, ativo: true } };
}

/** Só http(s), com caracteres especiais já codificados (o cabeçalho Location aceita só ASCII). */
export function urlSegura(valor: unknown): string | null {
  if (typeof valor !== 'string') return null;
  try {
    const u = new URL(valor);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch {
    return null;
  }
}
