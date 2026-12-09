// "Abrir no celular" (Etapa 6b): a página que o QR code do programa abre no celular da parceira.
//
// GET /c/<codigo>            página com o story, "Salvar imagem" e "Copiar link do adesivo"
// GET /c/<codigo>/story.png  a imagem, trazida da pasta pública "celular" do Supabase Storage
// GET /c/pagina.js           script da página (arquivo próprio: a CSP só aceita script deste endereço)
// GET /f/<codigo>            fila do celular: várias ofertas (arte + texto do WhatsApp e do Telegram)
// GET /f/pagina.js           script da fila
//
// Fila: o programa sobe a arte de cada oferta como <imagem>.png (mostrada por /c/<imagem>/story.png)
// e a lista como <codigo>.json ({ tipo: 'fila', criadoEm, itens: [{ imagem, nome, arquivo, whatsapp, telegram }] }).
//
// O programa sobe <codigo>.png (o story) e <codigo>.json ({ link, nome, criadoEm }) para o Storage.
// O código tem 128 bits sorteados: ninguém adivinha, e a pasta não pode ser listada.
// Vale 24 horas, contadas pela data de gravação que o próprio Storage devolve (last-modified).
// Só se o Storage não mandar essa data, vale a do JSON (nunca no futuro). A imagem passa pelo Worker para ficar no mesmo
// endereço da página: assim o "Salvar imagem" funciona no celular sem liberar outro site na CSP.

import { detectarLoja } from '@central/nucleo';
import type { Buscar, ConfigSupabase } from './supabase.ts';

export const REGRA_CODIGO = /^[A-Za-z0-9_-]{22}$/;
export const VALIDADE_MS = 24 * 60 * 60 * 1000;
export const PASTA = 'celular';
const TEMPO_LIMITE_MS = 5000;
const TAMANHO_MAXIMO_JSON = 4096;
/** A fila leva os textos de até 40 ofertas. */
const TAMANHO_MAXIMO_FILA = 256 * 1024;
export const MAXIMO_ITENS_FILA = 40;
const MAXIMO_TEXTO = 4096;
const MAXIMO_NOME = 200;
const NOME_VALIDO = /^[a-z0-9](?:[a-z0-9-]{0,88}[a-z0-9])?$/;
/** Relógio do PC um pouco adiantado não invalida a data do JSON. */
const FOLGA_RELOGIO_MS = 5 * 60 * 1000;

const SEM_CACHE = { 'cache-control': 'private, no-store, max-age=0', 'x-robots-tag': 'noindex, nofollow' };
const SEGURANCA = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
};
const CSP_PAGINA = [
  "default-src 'none'",
  "img-src 'self'",
  "style-src 'unsafe-inline'",
  "script-src 'self'",
  "connect-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

export type RotaCelular =
  | { tipo: 'pagina' | 'imagem' | 'fila'; codigo: string }
  | { tipo: 'script' | 'script-fila' }
  | { tipo: 'invalida' };

/** null: o caminho não é do celular (segue para os links curtos). */
export function lerRotaCelular(caminho: string): RotaCelular | null {
  if (caminho === '/f' || caminho.startsWith('/f/')) {
    if (caminho === '/f/pagina.js') return { tipo: 'script-fila' };
    const f = /^\/f\/([^/]+)\/?$/.exec(caminho);
    if (!f || !REGRA_CODIGO.test(f[1]!)) return { tipo: 'invalida' };
    return { tipo: 'fila', codigo: f[1]! };
  }
  if (caminho !== '/c' && !caminho.startsWith('/c/')) return null;
  if (caminho === '/c/pagina.js') return { tipo: 'script' };
  const m = /^\/c\/([^/]+)(\/story\.png)?\/?$/.exec(caminho);
  if (!m || !REGRA_CODIGO.test(m[1]!)) return { tipo: 'invalida' };
  return { tipo: m[2] ? 'imagem' : 'pagina', codigo: m[1]! };
}

/** Link do adesivo: só o link curto deste mesmo endereço ou um link https de loja atendida. */
export function linkDoAdesivoSeguro(valor: unknown, origem: string): string | null {
  if (typeof valor !== 'string' || valor.length > 2048) return null;
  let url: URL;
  try {
    url = new URL(valor);
  } catch {
    return null;
  }
  if (url.username || url.password) return null;
  if (url.origin === origem) return url.toString();
  if (url.protocol !== 'https:') return null;
  return detectarLoja(valor) ? url.toString() : null;
}

export function escapar(texto: string): string {
  return texto.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

type Busca =
  /** criadoEm: data de gravação dada pelo Storage (null se ele não mandou). */
  | { ok: true; resposta: Response; criadoEm: number | null }
  | { ok: false; motivo: 'nao-existe' | 'expirou' | 'fora' };

export function criarCelular(buscar: Buscar, agora: () => Date, avisar: (onde: string, motivo: string) => void) {
  async function buscarArquivo(env: ConfigSupabase, arquivo: string): Promise<Busca> {
    if (!env.SUPABASE_URL) return { ok: false, motivo: 'fora' };
    let resposta: Response;
    try {
      // Endereço público do Storage: não leva chave nenhuma.
      resposta = await buscar(`${env.SUPABASE_URL.replace(/\/+$/, '')}/storage/v1/object/public/${PASTA}/${arquivo}`, {
        method: 'GET',
        signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
      });
    } catch (e) {
      avisar('celular', `rede: ${e instanceof Error ? e.name : 'erro'}`);
      return { ok: false, motivo: 'fora' };
    }
    // O Storage responde 400 (às vezes 404) para arquivo que não existe.
    if (resposta.status === 400 || resposta.status === 404) return { ok: false, motivo: 'nao-existe' };
    if (!resposta.ok) {
      avisar('celular', `HTTP ${resposta.status}`);
      return { ok: false, motivo: 'fora' };
    }
    const data = Date.parse(resposta.headers.get('last-modified') ?? '');
    const criadoEm = Number.isFinite(data) ? data : null;
    if (criadoEm !== null && vencido(criadoEm)) return { ok: false, motivo: 'expirou' };
    return { ok: true, resposta, criadoEm };
  }

  function vencido(criadoEm: number): boolean {
    return agora().getTime() - criadoEm > VALIDADE_MS;
  }

  async function pagina(req: Request, env: ConfigSupabase, codigo: string): Promise<Response> {
    const r = await buscarArquivo(env, `${codigo}.json`);
    if (!r.ok) return erro(req, r.motivo);
    let dados: { link?: unknown; nome?: unknown; criadoEm?: unknown } = {};
    try {
      const texto = await r.resposta.text();
      if (texto.length <= TAMANHO_MAXIMO_JSON) dados = JSON.parse(texto) as typeof dados;
    } catch {
      dados = {};
    }
    // Sem a data do Storage, usa a do JSON (se não estiver no futuro); sem nenhuma, trata como vencido.
    const doJson = typeof dados.criadoEm === 'string' ? Date.parse(dados.criadoEm) : NaN;
    const criadoEm = r.criadoEm ?? (Number.isFinite(doJson) && doJson <= agora().getTime() + FOLGA_RELOGIO_MS ? doJson : null);
    if (criadoEm === null || vencido(criadoEm)) return erro(req, 'expirou');
    const origem = new URL(req.url).origin;
    const link = linkDoAdesivoSeguro(dados.link, origem);
    const nome = typeof dados.nome === 'string' && NOME_VALIDO.test(dados.nome) ? dados.nome : 'story';
    return html(req, paginaDoStory({ codigo, link, nome, expiraEm: new Date(criadoEm + VALIDADE_MS) }), 200);
  }

  async function fila(req: Request, env: ConfigSupabase, codigo: string): Promise<Response> {
    const r = await buscarArquivo(env, `${codigo}.json`);
    if (!r.ok) return erro(req, r.motivo, 'fila');
    let dados: unknown = null;
    try {
      const texto = await r.resposta.text();
      if (texto.length <= TAMANHO_MAXIMO_FILA) dados = JSON.parse(texto);
    } catch {
      dados = null;
    }
    const lida = lerFila(dados);
    if (!lida) return erro(req, 'nao-existe', 'fila');
    const doJson = Date.parse(lida.criadoEm);
    const criadoEm = r.criadoEm ?? (Number.isFinite(doJson) && doJson <= agora().getTime() + FOLGA_RELOGIO_MS ? doJson : null);
    if (criadoEm === null || vencido(criadoEm)) return erro(req, 'expirou', 'fila');
    return html(req, paginaDaFila({ codigo, itens: lida.itens, expiraEm: new Date(criadoEm + VALIDADE_MS) }), 200);
  }

  async function imagem(req: Request, env: ConfigSupabase, codigo: string): Promise<Response> {
    const r = await buscarArquivo(env, `${codigo}.png`);
    if (!r.ok) return erro(req, r.motivo);
    if (!(r.resposta.headers.get('content-type') ?? '').startsWith('image/png')) {
      avisar('celular', 'arquivo não é PNG');
      return erro(req, 'nao-existe');
    }
    const cabecalhos: Record<string, string> = {
      ...SEGURANCA,
      'content-type': 'image/png',
      'cache-control': 'private, max-age=3600',
      'x-robots-tag': 'noindex, nofollow',
      'content-security-policy': "default-src 'none'",
    };
    const tamanho = r.resposta.headers.get('content-length');
    if (tamanho) cabecalhos['content-length'] = tamanho;
    return new Response(req.method === 'HEAD' ? null : r.resposta.body, { status: 200, headers: cabecalhos });
  }

  return {
    responder(req: Request, env: ConfigSupabase, rota: RotaCelular): Promise<Response> | Response {
      switch (rota.tipo) {
        case 'script':
          return new Response(req.method === 'HEAD' ? null : SCRIPT_PAGINA, {
            headers: {
              ...SEGURANCA,
              'content-type': 'text/javascript; charset=utf-8',
              'cache-control': 'public, max-age=600',
            },
          });
        case 'script-fila':
          return new Response(req.method === 'HEAD' ? null : SCRIPT_FILA, {
            headers: {
              ...SEGURANCA,
              'content-type': 'text/javascript; charset=utf-8',
              'cache-control': 'public, max-age=600',
            },
          });
        case 'fila':
          return fila(req, env, rota.codigo);
        case 'invalida':
          return erro(req, 'nao-existe');
        case 'pagina':
          return pagina(req, env, rota.codigo);
        case 'imagem':
          return imagem(req, env, rota.codigo);
      }
    },
  };
}

function html(req: Request, corpo: string, status: number, extra: Record<string, string> = {}): Response {
  return new Response(req.method === 'HEAD' ? null : corpo, {
    status,
    headers: {
      ...SEM_CACHE,
      ...SEGURANCA,
      'content-type': 'text/html; charset=utf-8',
      'content-security-policy': CSP_PAGINA,
      ...extra,
    },
  });
}

function erro(req: Request, motivo: 'nao-existe' | 'expirou' | 'fora', qual: 'story' | 'fila' = 'story'): Response {
  if (qual === 'fila' && motivo === 'expirou') {
    return html(req, paginaSimples('Essa fila expirou', 'A fila fica no celular por 24 horas. Abra a fila de novo no Vitrine Studio.'), 410);
  }
  if (qual === 'fila' && motivo === 'nao-existe') {
    return html(req, paginaSimples('Fila não encontrada', 'Confira se o link foi copiado inteiro, ou abra a fila de novo no Vitrine Studio.'), 404);
  }
  if (motivo === 'expirou') {
    return html(req, paginaSimples('Esse QR code expirou', 'O story fica no celular por 24 horas. Gere um novo QR code no Vitrine Studio.'), 410);
  }
  if (motivo === 'fora') {
    return html(req, paginaSimples('Não deu para abrir agora', 'Tente de novo em alguns segundos.'), 503, { 'retry-after': '30' });
  }
  return html(
    req,
    paginaSimples('Story não encontrado', 'Confira se o link foi copiado inteiro, ou gere um novo QR code no Vitrine Studio.'),
    404,
  );
}

const ESTILO = `
  :root { color-scheme: light dark; --fundo:#f4f1ec; --cartao:#fff; --texto:#17150f; --apoio:#5b564c;
          --borda:#e3ddd2; --acento:#1f6f5c; --acento-texto:#fff; --campo:#f8f6f2; }
  @media (prefers-color-scheme: dark) {
    :root { --fundo:#121210; --cartao:#1c1b18; --texto:#f2efe8; --apoio:#b0aa9d; --borda:#34322c;
            --acento:#4fb79a; --acento-texto:#0b1f19; --campo:#24231f; }
  }
  * { box-sizing: border-box; }
  body { margin:0; min-height:100vh; padding:20px 16px 32px; background:var(--fundo); color:var(--texto);
         font:16px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  main { max-width:440px; margin:0 auto; display:grid; gap:16px; }
  h1 { font-size:1.25rem; margin:0; }
  p { margin:0; color:var(--apoio); }
  .cartao { background:var(--cartao); border:1px solid var(--borda); border-radius:16px; padding:16px; display:grid; gap:12px; }
  .story { display:block; width:auto; max-width:100%; height:auto; max-height:62vh; margin:0 auto;
           border-radius:12px; aspect-ratio:9 / 16; background:var(--campo); }
  .botao { display:flex; align-items:center; justify-content:center; min-height:48px; padding:0 18px; border-radius:12px;
           border:0; font-family:inherit; font-size:1rem; font-weight:600; line-height:1; text-decoration:none; cursor:pointer; background:var(--acento); color:var(--acento-texto); }
  .botao.secundario { background:transparent; color:var(--texto); border:1px solid var(--borda); }
  .campo { display:block; width:100%; padding:10px 12px; border-radius:10px; border:1px solid var(--borda); resize:none;
           background:var(--campo); color:var(--texto); font:0.9rem/1.4 ui-monospace, SFMono-Regular, Menlo, monospace;
           word-break:break-all; overflow-wrap:anywhere; }
  ol { margin:0; padding-left:20px; color:var(--apoio); }
  li + li { margin-top:4px; }
  .aviso { font-weight:600; color:var(--texto); }
  .aviso:empty { display:none; }
  .pe { font-size:0.85rem; text-align:center; }
  [hidden] { display:none !important; }
`;

function documento(titulo: string, corpo: string, comScript = false): string {
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${escapar(titulo)}</title><style>${ESTILO}</style>${comScript ? '<script src="/c/pagina.js" defer></script>' : ''}</head>
<body><main>${corpo}</main></body></html>`;
}

function paginaSimples(titulo: string, texto: string): string {
  return documento(titulo, `<div class="cartao"><h1>${escapar(titulo)}</h1><p>${escapar(texto)}</p></div>`);
}

/** "03/12, 22:15" no horário de Brasília. */
export function horarioDeBrasilia(data: Date): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(data);
}

export function paginaDoStory(d: { codigo: string; link: string | null; nome: string; expiraEm: Date }): string {
  const imagem = `/c/${d.codigo}/story.png`;
  const blocoLink = d.link
    ? `<div class="cartao">
  <p>Link do adesivo</p>
  <textarea id="link" class="campo" rows="2" readonly aria-label="Link do adesivo">${escapar(d.link)}</textarea>
  <button id="copiar" class="botao secundario" type="button" hidden>Copiar link do adesivo</button>
  <p id="aviso" class="aviso" role="status" aria-live="polite"></p>
</div>`
    : `<div class="cartao"><p>O link do adesivo não veio junto. Gere o link de Stories no Vitrine Studio e abra um novo QR code.</p>
  <p id="aviso" class="aviso" role="status" aria-live="polite"></p>
</div>`;
  return documento(
    'Story pronto para postar',
    `<h1>Story pronto para postar</h1>
<img class="story" src="${imagem}" alt="Story da oferta" width="1080" height="1920">
<a id="salvar" class="botao" href="${imagem}" download="${escapar(d.nome)}.png">Salvar imagem</a>
${blocoLink}
<div class="cartao">
  <ol>
    <li>Salve a imagem (ou toque e segure nela).</li>
    <li>Copie o link do adesivo.</li>
    <li>No Instagram, crie o story com a imagem, toque em adesivos, escolha <b>Link</b> e cole.</li>
  </ol>
</div>
<p class="pe">Disponível até ${escapar(horarioDeBrasilia(d.expiraEm))} (horário de Brasília).</p>`,
    true,
  );
}

/**
 * Script da página. "Salvar imagem": onde o celular sabe compartilhar arquivo (iPhone, Android),
 * abre a folha de compartilhar com a imagem (lá tem "Salvar imagem"); senão, o download normal do link.
 * A imagem é baixada assim que a página abre: o compartilhar precisa sair logo depois do toque.
 */
export const SCRIPT_PAGINA = `(() => {
  const salvar = document.getElementById('salvar');
  const copiar = document.getElementById('copiar');
  const campo = document.getElementById('link');
  const aviso = document.getElementById('aviso');
  const avisar = (texto) => { if (aviso) aviso.textContent = texto; };
  let arquivo = null;

  if (salvar && navigator.canShare && window.File) {
    fetch(salvar.getAttribute('href'))
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error('imagem'))))
      .then((b) => {
        const f = new File([b], salvar.getAttribute('download') || 'story.png', { type: 'image/png' });
        if (navigator.canShare({ files: [f] })) arquivo = f;
      })
      .catch(() => {});
    salvar.addEventListener('click', (ev) => {
      if (!arquivo) return;
      ev.preventDefault();
      navigator.share({ files: [arquivo] }).then(
        () => avisar(campo ? 'Imagem pronta. Agora copie o link do adesivo.' : 'Imagem pronta.'),
        (e) => { if (!e || e.name !== 'AbortError') avisar('Não abriu o compartilhar: toque e segure na imagem para salvar.'); },
      );
    });
  }

  if (copiar && campo) {
    copiar.hidden = false;
    copiar.addEventListener('click', () => {
      const selecionar = () => { campo.focus(); campo.select(); campo.setSelectionRange(0, campo.value.length); };
      if (!navigator.clipboard) {
        selecionar();
        avisar('O link está selecionado: toque em Copiar.');
        return;
      }
      navigator.clipboard.writeText(campo.value).then(
        () => avisar('Link copiado. No story, use o adesivo Link e cole.'),
        () => { selecionar(); avisar('O link está selecionado: toque em Copiar.'); },
      );
    });
  }
})();
`;

export interface ItemFila {
  imagem: string;
  nome: string;
  arquivo: string;
  whatsapp: string;
  telegram: string;
}

const texto = (v: unknown, max: number): string | null => (typeof v === 'string' && v.length <= max ? v : null);

/** Confere a lista que veio do Storage. Item estragado some; lista estragada vira null. */
export function lerFila(dados: unknown): { criadoEm: string; itens: ItemFila[] } | null {
  if (!dados || typeof dados !== 'object') return null;
  const d = dados as { tipo?: unknown; criadoEm?: unknown; itens?: unknown };
  if (d.tipo !== 'fila' || !Array.isArray(d.itens) || d.itens.length === 0 || d.itens.length > MAXIMO_ITENS_FILA) return null;
  const itens: ItemFila[] = [];
  for (const bruto of d.itens as unknown[]) {
    if (!bruto || typeof bruto !== 'object') continue;
    const i = bruto as Record<string, unknown>;
    const imagem = typeof i.imagem === 'string' && REGRA_CODIGO.test(i.imagem) ? i.imagem : null;
    const nome = texto(i.nome, MAXIMO_NOME);
    const whatsapp = texto(i.whatsapp, MAXIMO_TEXTO);
    const telegram = texto(i.telegram, MAXIMO_TEXTO);
    if (!imagem || nome === null || whatsapp === null || telegram === null) continue;
    const arquivo = typeof i.arquivo === 'string' && NOME_VALIDO.test(i.arquivo) ? i.arquivo : 'oferta';
    itens.push({ imagem, nome, arquivo, whatsapp, telegram });
  }
  if (itens.length === 0) return null;
  return { criadoEm: typeof d.criadoEm === 'string' ? d.criadoEm : '', itens };
}

const ESTILO_FILA = `
  .topo-fila { position:sticky; top:0; z-index:1; display:flex; align-items:center; justify-content:space-between; gap:12px;
               padding:10px 0; background:var(--fundo); }
  .contador { font-weight:600; }
  .oferta.postada { opacity:.55; }
  .oferta.postada .arte { display:none; }
  .cabeca-oferta { display:flex; align-items:baseline; justify-content:space-between; gap:8px; }
  .cabeca-oferta strong { font-size:1.05rem; }
  .selo-postada { font-size:.85rem; font-weight:600; color:var(--acento); }
  .oferta:not(.postada) .selo-postada { display:none; }
  .arte { display:block; width:100%; height:auto; border-radius:12px; aspect-ratio:6 / 5; background:var(--campo); }
  .oferta .campo { font:0.95rem/1.45 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; word-break:normal; }
  .botoes { display:grid; grid-template-columns:1fr 1fr; gap:8px; }
  details summary { cursor:pointer; color:var(--apoio); min-height:32px; }
  details[open] { display:grid; gap:8px; }
`;

function blocoCanal(i: number, canal: 'whatsapp' | 'telegram', nomeCanal: string, valor: string): string {
  return `<textarea id="${canal}-${i}" class="campo" rows="6" readonly aria-label="Texto do ${nomeCanal}">${escapar(valor)}</textarea>
  <div class="botoes">
    <button class="botao" type="button" data-acao="enviar" data-canal="${canal}" data-i="${i}">Enviar no ${nomeCanal}</button>
    <button class="botao secundario" type="button" data-acao="copiar" data-canal="${canal}" data-i="${i}">Copiar texto</button>
  </div>`;
}

export function paginaDaFila(d: { codigo: string; itens: ItemFila[]; expiraEm: Date }): string {
  const cartoes = d.itens
    .map(
      (o, i) => `<article class="cartao oferta" id="oferta-${i}" data-i="${i}">
  <div class="cabeca-oferta"><strong>${i + 1}. ${escapar(o.nome)}</strong><span class="selo-postada">Postada</span></div>
  <img class="arte" id="arte-${i}" src="/c/${o.imagem}/story.png" alt="Arte: ${escapar(o.nome)}" width="1200" height="1000" loading="lazy" data-arquivo="${escapar(o.arquivo)}.png">
  ${blocoCanal(i, 'whatsapp', 'WhatsApp', o.whatsapp)}
  <details><summary>Texto do Telegram</summary>
  ${blocoCanal(i, 'telegram', 'Telegram', o.telegram)}
  </details>
  <button class="botao secundario" type="button" data-acao="postada" data-i="${i}" aria-pressed="false">Marcar como postada</button>
  <p class="aviso" id="aviso-${i}" role="status" aria-live="polite"></p>
</article>`,
    )
    .join('\n');
  return documentoFila(
    'Fila de ofertas',
    `<div class="topo-fila"><h1>Fila de ofertas</h1><span class="contador" id="contador" data-codigo="${d.codigo}" data-total="${d.itens.length}">0 de ${d.itens.length} postadas</span></div>
<p>Toque em <b>Enviar no WhatsApp</b> (ou no Telegram), escolha a Comunidade ou o canal e envie. Depois marque como postada.</p>
${cartoes}
<p class="pe">Disponível até ${escapar(horarioDeBrasilia(d.expiraEm))} (horário de Brasília).</p>`,
  );
}

function documentoFila(titulo: string, corpo: string): string {
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${escapar(titulo)}</title><style>${ESTILO}${ESTILO_FILA}</style><script src="/f/pagina.js" defer></script></head>
<body><main>${corpo}</main></body></html>`;
}

/**
 * Script da fila. "Enviar": abre o compartilhar do celular com a arte e o texto (lá escolhe WhatsApp ou
 * Telegram). Onde o celular não compartilha arquivo, copia o texto e pede para salvar a imagem.
 * "Postada" fica guardado só neste celular (localStorage), por fila.
 */
export const SCRIPT_FILA = `(() => {
  const contador = document.getElementById('contador');
  if (!contador) return;
  const chave = 'fila:' + contador.dataset.codigo;
  const total = Number(contador.dataset.total) || 0;
  let feitas = [];
  try { feitas = JSON.parse(localStorage.getItem(chave) || '[]'); } catch (e) { feitas = []; }
  if (!Array.isArray(feitas)) feitas = [];
  const arquivos = {};

  const avisar = (i, texto) => { const a = document.getElementById('aviso-' + i); if (a) a.textContent = texto; };
  const pintar = () => {
    document.querySelectorAll('.oferta').forEach((c) => {
      const feita = feitas.includes(Number(c.dataset.i));
      c.classList.toggle('postada', feita);
      const b = c.querySelector('[data-acao="postada"]');
      if (b) { b.setAttribute('aria-pressed', String(feita)); b.textContent = feita ? 'Desmarcar' : 'Marcar como postada'; }
    });
    contador.textContent = feitas.length + ' de ' + total + ' postadas';
  };

  // Baixa a arte quando o cartão aparece: o compartilhar precisa sair logo depois do toque.
  const baixar = (i) => {
    if (arquivos[i] !== undefined || !navigator.canShare || !window.File) return;
    const img = document.getElementById('arte-' + i);
    if (!img) return;
    arquivos[i] = null;
    fetch(img.getAttribute('src'))
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error('imagem'))))
      .then((b) => {
        const f = new File([b], img.dataset.arquivo || 'oferta.png', { type: 'image/png' });
        if (navigator.canShare({ files: [f] })) arquivos[i] = f;
      })
      .catch(() => {});
  };
  if ('IntersectionObserver' in window) {
    const olho = new IntersectionObserver((vistos) => vistos.forEach((v) => v.isIntersecting && baixar(Number(v.target.dataset.i))), { rootMargin: '400px' });
    document.querySelectorAll('.oferta').forEach((c) => olho.observe(c));
  } else {
    document.querySelectorAll('.oferta').forEach((c) => baixar(Number(c.dataset.i)));
  }

  const copiar = (i, canal, depois) => {
    const campo = document.getElementById(canal + '-' + i);
    if (!campo) return;
    const selecionar = () => { campo.focus(); campo.select(); campo.setSelectionRange(0, campo.value.length); };
    if (!navigator.clipboard) { selecionar(); avisar(i, 'O texto está selecionado: toque em Copiar.'); return; }
    navigator.clipboard.writeText(campo.value).then(
      () => avisar(i, depois || 'Texto copiado.'),
      () => { selecionar(); avisar(i, 'O texto está selecionado: toque em Copiar.'); },
    );
  };

  document.addEventListener('click', (ev) => {
    const b = ev.target instanceof Element ? ev.target.closest('[data-acao]') : null;
    if (!b) return;
    const i = Number(b.dataset.i);
    const canal = b.dataset.canal;
    if (b.dataset.acao === 'copiar') copiar(i, canal);
    if (b.dataset.acao === 'postada') {
      feitas = feitas.includes(i) ? feitas.filter((x) => x !== i) : feitas.concat(i);
      try { localStorage.setItem(chave, JSON.stringify(feitas)); } catch (e) {}
      pintar();
    }
    if (b.dataset.acao === 'enviar') {
      const campo = document.getElementById(canal + '-' + i);
      const arquivo = arquivos[i];
      if (!arquivo || !navigator.share) {
        copiar(i, canal, 'Texto copiado. Toque e segure na arte para salvar, e mande as duas no ' + (canal === 'telegram' ? 'Telegram.' : 'WhatsApp.'));
        return;
      }
      navigator.share({ files: [arquivo], text: campo ? campo.value : '' }).then(
        () => avisar(i, 'Enviado. Se o texto não foi junto, toque em Copiar texto e cole na legenda.'),
        (e) => { if (!e || e.name !== 'AbortError') copiar(i, canal, 'Não abriu o compartilhar. Texto copiado: salve a arte tocando e segurando nela.'); },
      );
    }
  });

  pintar();
})();
`;
