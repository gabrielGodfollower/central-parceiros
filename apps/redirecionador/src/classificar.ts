// Classifica cada acesso ao link curto. Só "valido" entra nos totais do dashboard.
// Heurística por User-Agent e cabeçalhos: sem IP, sem cookie, sem guardar o User-Agent.

import type { Aparelho, TipoClique } from '@central/contratos';

// Robôs que abrem o link sozinhos para montar a prévia (cartão com foto e título).
// Cuidado: o navegador interno do Instagram, do Facebook e do Telegram é gente de verdade;
// por isso aqui entram só os buscadores de prévia, nunca o nome do app sozinho.
const PREVIA = new RegExp(
  [
    'TelegramBot',
    'WhatsApp/\\d',
    'facebookexternalhit',
    'Facebot',
    'Twitterbot',
    'Slackbot',
    'Discordbot',
    'LinkedInBot',
    'SkypeUriPreview',
    'Pinterestbot',
    'redditbot',
    'vkShare',
    'Iframely',
    'Embedly',
    'Google-PageRenderer',
    'Cardyb',
    'Mastodon/',
  ].join('|'),
  'i',
);

// Robôs e ferramentas (buscadores, monitores, scripts). "bot" solto pegaria celular CUBOT, então
// exige "algo-bot/" ou "bot" isolado.
const ROBO = new RegExp(
  [
    '[a-z]bot/',
    '(?:^|[^a-z])bot(?:[^a-z]|$)',
    'adsbot',
    'duckduckbot',
    'crawl',
    'spider',
    'slurp',
    'bytespider',
    'curl/',
    'wget/',
    'python-requests',
    'python-urllib',
    'aiohttp',
    'httpx',
    'go-http-client',
    'okhttp',
    'java/',
    'axios/',
    'node-fetch',
    'undici',
    'headlesschrome',
    'phantomjs',
    'lighthouse',
    'pingdom',
    'uptimerobot',
    'statuscake',
    'scrapy',
    'libwww',
    'http\\.rb',
    'apache-httpclient',
    'postman',
    'meta-externalagent',
    'google-inspectiontool',
  ].join('|'),
  'i',
);

export interface Classificacao {
  tipo: TipoClique;
  aparelho: Aparelho | null;
}

export function classificarAcesso(req: Request): Classificacao {
  const ua = req.headers.get('user-agent')?.trim() ?? '';
  const proposito = `${req.headers.get('sec-purpose') ?? ''} ${req.headers.get('purpose') ?? ''}`;

  if (req.method === 'HEAD' || ua === '') return { tipo: 'robo', aparelho: null };
  // Navegador pré-carregando o link antes do toque (não é clique).
  if (/prefetch|prerender/i.test(proposito)) return { tipo: 'previa', aparelho: null };
  if (PREVIA.test(ua)) return { tipo: 'previa', aparelho: null };
  if (ROBO.test(ua)) return { tipo: 'robo', aparelho: null };
  return { tipo: 'valido', aparelho: tipoDeAparelho(ua) };
}

export function tipoDeAparelho(ua: string): Aparelho {
  if (/iPad|Tablet|Kindle|Silk\//i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return 'tablet';
  if (/Mobi|iPhone|iPod|Android|Windows Phone/i.test(ua)) return 'celular';
  return 'computador';
}

/** País de 2 letras que a Cloudflare informa. "XX" (desconhecido) e "T1" (Tor) viram null. */
export function paisDoAcesso(req: Request): string | null {
  const cf = (req as { cf?: { country?: unknown } }).cf;
  const pais = typeof cf?.country === 'string' ? cf.country.toUpperCase() : '';
  return /^[A-Z]{2}$/.test(pais) && pais !== 'XX' ? pais : null;
}

/** Só o domínio de onde a pessoa veio (ex.: l.instagram.com). Nunca o endereço completo. */
export function origemDoAcesso(req: Request): string | null {
  const ref = req.headers.get('referer');
  if (!ref) return null;
  try {
    const u = new URL(ref);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    return u.hostname.toLowerCase().slice(0, 120) || null;
  } catch {
    return null;
  }
}
