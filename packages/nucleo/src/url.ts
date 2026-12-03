// Leitura segura de um link colado pelo usuário.
// Aceita espaços em volta e link sem "https://" (ex.: "shopee.com.br/produto").

export type UrlLida =
  | { ok: true; url: URL; host: string }
  | { ok: false; motivo: 'vazio' | 'invalido' | 'protocolo' };

const HOST_VALIDO = /^[a-z0-9.-]+\.[a-z]{2,}$/i;

export function lerUrl(texto: string): UrlLida {
  const limpo = texto.trim();
  if (!limpo) return { ok: false, motivo: 'vazio' };

  const comProtocolo = /^[a-z][a-z0-9+.-]*:/i.test(limpo) ? limpo : `https://${limpo}`;
  let url: URL;
  try {
    url = new URL(comProtocolo);
  } catch {
    return { ok: false, motivo: 'invalido' };
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return { ok: false, motivo: 'protocolo' };

  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (!HOST_VALIDO.test(host)) return { ok: false, motivo: 'invalido' };
  return { ok: true, url, host };
}
