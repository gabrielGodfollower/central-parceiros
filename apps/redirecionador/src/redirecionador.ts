// Redirecionador dos links curtos (Cloudflare Worker, 24h, independente do PC).
//
// GET /<codigo>
//   1. Lê a cópia do link no KV. Se existe, redireciona na hora e, em segundo plano,
//      registra o clique no Supabase (que devolve o destino atual e corrige a cópia se mudou).
//   2. Sem cópia: registra o clique no Supabase e redireciona com o destino que voltou.
//   3. Supabase fora: com cópia, o link continua funcionando e o clique vai para a fila (KV),
//      enviada pelo agendamento a cada 10 minutos. Sem cópia, página "tente de novo".
// GET /saude: verificação simples (não chama o banco).
// GET /c/...: página "Abrir no celular" (story + link do adesivo, 24 h), em celular.ts.

import { REGRA_SLUG, SLUGS_RESERVADOS } from '@central/contratos';
import {
  apagarCopia,
  gravarCopia,
  guardarPendente,
  lerCopia,
  lerPendente,
  mesmaCopia,
  PREFIXO_PENDENTE,
  type ArmazemKv,
} from './armazem.ts';
import { criarCelular, lerRotaCelular } from './celular.ts';
import { classificarAcesso, origemDoAcesso, paisDoAcesso } from './classificar.ts';
import { PAGINA_ENCERRADA, PAGINA_INDISPONIVEL, PAGINA_NAO_ENCONTRADO } from './paginas.ts';
import { registrarClique, type Buscar, type Clique, type ConfigSupabase, type DestinoLink } from './supabase.ts';

export const VERSAO = '0.5.0';

/** Clique na hora (pessoa esperando) e em segundo plano / fila. */
export const TEMPO_LIMITE_MS = { naHora: 3000, emSegundoPlano: 8000 } as const;
/** Por execução do agendamento. O plano grátis permite 50 subrequisições por execução. */
export const LOTE_FILA = 40;

export interface Env extends ConfigSupabase {
  LINKS: ArmazemKv;
}

export interface Contexto {
  waitUntil(p: Promise<unknown>): void;
}

export interface Dependencias {
  buscar: Buscar;
  agora: () => Date;
  novoId: () => string;
}

const SEM_CACHE = { 'cache-control': 'private, no-store, max-age=0', 'x-robots-tag': 'noindex, nofollow' };
const CABECALHO_HTML = {
  ...SEM_CACHE,
  'content-type': 'text/html; charset=utf-8',
  'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'",
  'x-content-type-options': 'nosniff',
};

function html(req: Request, corpo: string, status: number, extra: Record<string, string> = {}): Response {
  return new Response(req.method === 'HEAD' ? null : corpo, { status, headers: { ...CABECALHO_HTML, ...extra } });
}

function responderLink(req: Request, link: DestinoLink): Response {
  if (!link.ativo || !link.url) return html(req, PAGINA_ENCERRADA, 410);
  return new Response(null, { status: 302, headers: { location: link.url, ...SEM_CACHE } });
}

/** Código do link a partir do caminho. null quando não tem cara de link (nem chega a consultar o banco). */
export function lerSlug(caminho: string): string | null {
  let s = caminho.replace(/^\/+|\/+$/g, '');
  try {
    s = decodeURIComponent(s);
  } catch {
    return null;
  }
  s = s.toLowerCase();
  if (!REGRA_SLUG.test(s) || (SLUGS_RESERVADOS as readonly string[]).includes(s)) return null;
  return s;
}

function avisar(onde: string, motivo: string): void {
  // Nunca registra o segredo, a URL de destino nem dados do visitante.
  console.error(`[redirecionador] ${onde}: ${motivo}`);
}

export function criarRedirecionador(deps: Dependencias) {
  const celular = criarCelular(deps.buscar, deps.agora, avisar);

  async function sincronizarEmSegundoPlano(env: Env, clique: Clique, copia: DestinoLink): Promise<void> {
    const r = await registrarClique(env, clique, deps.buscar, TEMPO_LIMITE_MS.emSegundoPlano);
    if (r.ok) {
      if (!r.link) await apagarCopia(env.LINKS, clique.slug);
      else if (!mesmaCopia(copia, r.link)) await gravarCopia(env.LINKS, clique.slug, r.link);
      return;
    }
    avisar('registrar clique', r.motivo);
    // Só guarda clique que levou à loja. Erro de configuração não entra na fila (gastaria o limite do KV).
    if (r.temporaria && copia.ativo) await guardarPendente(env.LINKS, clique);
  }

  async function abrirLink(req: Request, env: Env, ctx: Contexto, slug: string): Promise<Response> {
    const { tipo, aparelho } = classificarAcesso(req);
    const clique: Clique = {
      evento: deps.novoId(),
      slug,
      tipo,
      ocorrido_em: deps.agora().toISOString(),
      pais: paisDoAcesso(req),
      aparelho,
      origem: origemDoAcesso(req),
    };

    const copia = await lerCopia(env.LINKS, slug);
    if (copia) {
      ctx.waitUntil(sincronizarEmSegundoPlano(env, clique, copia).catch((e) => avisar('segundo plano', String(e))));
      return responderLink(req, copia);
    }

    const r = await registrarClique(env, clique, deps.buscar, TEMPO_LIMITE_MS.naHora);
    if (!r.ok) {
      avisar('registrar clique (sem cópia)', r.motivo);
      return html(req, PAGINA_INDISPONIVEL, 503, { 'retry-after': '30' });
    }
    if (!r.link) return html(req, PAGINA_NAO_ENCONTRADO, 404);
    const link = r.link;
    ctx.waitUntil(gravarCopia(env.LINKS, slug, link).catch((e) => avisar('gravar cópia', String(e))));
    return responderLink(req, link);
  }

  async function responder(req: Request, env: Env, ctx: Contexto): Promise<Response> {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return new Response('Método não permitido', { status: 405, headers: { allow: 'GET, HEAD', ...SEM_CACHE } });
    }
    const url = new URL(req.url);
    if (url.pathname === '/saude') {
      const configurado = Boolean(
        env.LINKS && env.SUPABASE_URL && env.SUPABASE_CHAVE_PUBLICA && env.CHAVE_REDIRECIONADOR,
      );
      return Response.json({ ok: true, servico: 'redirecionador', versao: VERSAO, configurado }, { headers: SEM_CACHE });
    }
    const rotaCelular = lerRotaCelular(url.pathname);
    if (rotaCelular) return celular.responder(req, env, rotaCelular);
    const slug = lerSlug(url.pathname);
    if (!slug) return html(req, PAGINA_NAO_ENCONTRADO, 404);
    return abrirLink(req, env, ctx, slug);
  }

  /** Envia os cliques guardados enquanto o Supabase estava fora. Para no primeiro erro (tenta no próximo ciclo). */
  async function esvaziarFila(env: Env): Promise<{ enviados: number; descartados: number; parou: string | null }> {
    const lista = await env.LINKS.list({ prefix: PREFIXO_PENDENTE, limit: LOTE_FILA });
    let enviados = 0;
    let descartados = 0;
    for (const chave of lista.keys) {
      const clique = lerPendente(chave.metadata);
      if (!clique) {
        await env.LINKS.delete(chave.name);
        descartados++;
        continue;
      }
      const r = await registrarClique(env, clique, deps.buscar, TEMPO_LIMITE_MS.emSegundoPlano);
      if (!r.ok) {
        avisar('fila', r.motivo);
        return { enviados, descartados, parou: r.motivo };
      }
      await env.LINKS.delete(chave.name);
      enviados++;
    }
    return { enviados, descartados, parou: null };
  }

  return {
    fetch: (req: Request, env: Env, ctx: Contexto) => responder(req, env, ctx),
    scheduled: (_ev: unknown, env: Env, ctx: Contexto) => {
      ctx.waitUntil(esvaziarFila(env));
    },
    esvaziarFila,
  };
}
