// Dublês para testar o Worker sem Cloudflare e sem Supabase.

import type { ArmazemKv } from '../src/armazem.ts';
import { criarRedirecionador, type Contexto, type Env } from '../src/redirecionador.ts';

export class KvFalso implements ArmazemKv {
  dados = new Map<string, { valor: string; metadata?: unknown; expirationTtl?: number }>();
  operacoes: string[] = [];
  falhar = false;

  async get(chave: string, _tipo: 'json'): Promise<unknown> {
    this.operacoes.push(`get ${chave}`);
    if (this.falhar) throw new Error('KV fora');
    const v = this.dados.get(chave);
    return v ? JSON.parse(v.valor || 'null') : null;
  }
  async put(chave: string, valor: string, opcoes?: { expirationTtl?: number; metadata?: unknown }) {
    this.operacoes.push(`put ${chave}`);
    if (this.falhar) throw new Error('KV fora');
    if (opcoes?.metadata !== undefined && JSON.stringify(opcoes.metadata).length > 1024) {
      throw new Error('metadados acima de 1 KB');
    }
    this.dados.set(chave, { valor, ...opcoes });
  }
  async delete(chave: string) {
    this.operacoes.push(`delete ${chave}`);
    this.dados.delete(chave);
  }
  async list(opcoes: { prefix: string; limit?: number }) {
    this.operacoes.push(`list ${opcoes.prefix}`);
    const keys = [...this.dados.entries()]
      .filter(([k]) => k.startsWith(opcoes.prefix))
      .slice(0, opcoes.limit ?? 1000)
      .map(([name, v]) => ({ name, metadata: v.metadata }));
    return { keys };
  }
  /** Só as gravações/exclusões (o que conta no limite diário do plano grátis). */
  escritas() {
    return this.operacoes.filter((o) => !o.startsWith('get') && !o.startsWith('list'));
  }
}

export type Chamada = { url: string; init: RequestInit; corpo: Record<string, unknown> };

export type ArquivoFalso = { corpo: string | Uint8Array<ArrayBuffer>; tipo: string; modificado: Date | null };
export const PREFIXO_STORAGE = 'https://projeto.supabase.co/storage/v1/object/public/celular/';

/** Supabase falso: responde conforme a função passada, ou derruba a conexão. */
export class SupabaseFalso {
  chamadas: Chamada[] = [];
  resposta: (corpo: Record<string, unknown>) => Response | 'cair' = () => Response.json([]);
  /** Pasta pública "celular" do Storage: nome do arquivo → conteúdo. */
  arquivos = new Map<string, ArquivoFalso>();
  /** Força uma resposta do Storage (status HTTP) ou queda de conexão. */
  storage: number | 'cair' | null = null;
  leiturasStorage: { url: string; init: RequestInit }[] = [];

  buscar = async (url: string, init: RequestInit): Promise<Response> => {
    if (url.startsWith(PREFIXO_STORAGE)) return this.lerStorage(url, init);
    const corpo = JSON.parse(String(init.body)) as Record<string, unknown>;
    this.chamadas.push({ url, init, corpo });
    const r = this.resposta(corpo);
    if (r === 'cair') throw new TypeError('fetch failed');
    return r;
  };

  private lerStorage(url: string, init: RequestInit): Response {
    this.leiturasStorage.push({ url, init });
    if (this.storage === 'cair') throw new TypeError('fetch failed');
    if (this.storage !== null) return new Response('{}', { status: this.storage });
    const a = this.arquivos.get(url.slice(PREFIXO_STORAGE.length));
    // Como o Storage: arquivo que não existe vem como 400.
    if (!a) return Response.json({ statusCode: '404', error: 'not_found', message: 'Object not found' }, { status: 400 });
    const headers: Record<string, string> = { 'content-type': a.tipo };
    if (a.modificado) headers['last-modified'] = a.modificado.toUTCString();
    return new Response(a.corpo, { headers });
  }

  /** Story mandado pelo programa: PNG + JSON, gravados no instante `modificado`. */
  story(codigo: string, dados: Record<string, unknown>, modificado: Date | null = new Date('2026-12-03T21:00:00Z')) {
    this.arquivos.set(`${codigo}.png`, { corpo: PNG_FALSO, tipo: 'image/png', modificado });
    this.arquivos.set(`${codigo}.json`, { corpo: JSON.stringify(dados), tipo: 'application/json', modificado });
  }

  /** Links "cadastrados": slug → destino (null = desativado). */
  links(mapa: Record<string, string | null>) {
    this.resposta = (corpo) => {
      const slug = String(corpo.p_slug);
      if (!(slug in mapa)) return Response.json([]);
      const url = mapa[slug] ?? null;
      return Response.json([{ url, ativo: url !== null }]);
    };
  }
}

export const PNG_FALSO = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4]);

export const ENV_BASE = {
  SUPABASE_URL: 'https://projeto.supabase.co',
  SUPABASE_CHAVE_PUBLICA: 'sb_publishable_teste',
  CHAVE_REDIRECIONADOR: 'segredo-de-teste-com-mais-de-32-caracteres',
};

export function montar() {
  const kv = new KvFalso();
  const banco = new SupabaseFalso();
  let n = 0;
  const env: Env = { ...ENV_BASE, LINKS: kv };
  const pendentes: Promise<unknown>[] = [];
  const ctx: Contexto = { waitUntil: (p) => pendentes.push(p) };
  const worker = criarRedirecionador({
    buscar: banco.buscar,
    agora: () => new Date('2026-12-03T22:00:00.000Z'),
    novoId: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
  });

  async function chamar(caminho: string, opcoes: { headers?: Record<string, string>; metodo?: string; pais?: string } = {}) {
    const req = new Request(`https://links.exemplo.com${caminho}`, {
      method: opcoes.metodo ?? 'GET',
      headers: opcoes.headers ?? { 'user-agent': UA.iphone },
    });
    if (opcoes.pais) Object.defineProperty(req, 'cf', { value: { country: opcoes.pais } });
    const resp = await worker.fetch(req, env, ctx);
    await Promise.all(pendentes.splice(0));
    return resp;
  }

  return { kv, banco, env, ctx, worker, chamar };
}

export const UA = {
  iphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  instagram:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.25.101 (iPhone14,5; iOS 18_1; pt_BR; pt; scale=3.00; 1170x2532; 658191380)',
  androidCelular:
    'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  androidCubot:
    'Mozilla/5.0 (Linux; Android 13; CUBOT KingKong Power) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  androidTablet:
    'Mozilla/5.0 (Linux; Android 13; SM-X200) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  ipad: 'Mozilla/5.0 (iPad; CPU OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1',
  windows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  telegramApp:
    'Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.39 Mobile Safari/537.36 Telegram-Android/11.4.2 (Samsung SM-A546E; Android 14; SDK 34; AVERAGE)',
  facebookApp:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/490.0.0.38.109;FBBV/662000000;FBDV/iPhone14,5;FBMD/iPhone;FBSN/iOS;FBSV/18.1;FBSS/3;FBID/phone;FBLC/pt_BR;FBOP/5]',
  telegramBot: 'TelegramBot (like TwitterBot)',
  whatsapp: 'WhatsApp/2.24.25.80 A',
  facebookPrevia: 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
  googlebot: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  curl: 'curl/8.11.0',
  python: 'python-requests/2.32.3',
};
