// Lê nome, preço, preço antes e foto da página do produto (o HTML vem do lado Rust do programa).
// Só texto: sem DOM, para funcionar igual no programa e nos testes. Cada loja tenta o que ela costuma
// ter na página (dados estruturados, etiquetas og: e os blocos de preço dela); o que não achar fica vazio
// e a pessoa preenche à mão.

import type { LojaId } from '@central/contratos';

export interface ProdutoDaPagina {
  nome: string | null;
  preco: number | null;
  precoAnterior: number | null;
  foto: string | null;
}

const VAZIO: ProdutoDaPagina = { nome: null, preco: null, precoAnterior: null, foto: null };

const ENTIDADES: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };

export function decodificar(texto: string): string {
  return texto
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n: string) => ENTIDADES[n.toLowerCase()] ?? m);
}

function limparTexto(texto: string): string {
  return decodificar(texto.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

/** "R$ 1.299,90", "1299.90", 1299.9 → 1299.9 (null se não for preço). */
export function numeroDePreco(valor: unknown): number | null {
  if (typeof valor === 'number') return Number.isFinite(valor) && valor > 0 ? Math.round(valor * 100) / 100 : null;
  if (typeof valor !== 'string') return null;
  const s = decodificar(valor).replace(/r\$/i, '').replace(/\s/g, '');
  let normal: string;
  if (/^\d{1,3}(\.\d{3})*,\d{1,2}$/.test(s) || /^\d+,\d{1,2}$/.test(s)) normal = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) normal = s.replace(/\./g, '');
  else if (/^\d+(\.\d{1,2})?$/.test(s)) normal = s;
  else return null;
  return numeroDePreco(Number(normal));
}

function atributo(tag: string, nome: string): string | null {
  const m = new RegExp(`\\s${nome}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i').exec(tag);
  return m ? decodificar(m[2] ?? m[3] ?? '') : null;
}

/** <meta property="og:title" content="..."> (ou name=, itemprop=), em qualquer ordem dos atributos. */
function meta(html: string, ...nomes: string[]): string | null {
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const chave = (atributo(tag, 'property') ?? atributo(tag, 'name') ?? atributo(tag, 'itemprop') ?? '').toLowerCase();
    if (nomes.includes(chave)) {
      const valor = atributo(tag, 'content');
      if (valor?.trim()) return valor.trim();
    }
  }
  return null;
}

type Json = Record<string, unknown>;

/** Produtos dos blocos <script type="application/ld+json"> (soltos, em lista ou em @graph). */
function produtosJsonLd(html: string): Json[] {
  const achados: Json[] = [];
  const visitar = (v: unknown) => {
    if (Array.isArray(v)) return v.forEach(visitar);
    if (!v || typeof v !== 'object') return;
    const o = v as Json;
    const tipo = o['@type'];
    if (tipo === 'Product' || (Array.isArray(tipo) && tipo.includes('Product'))) achados.push(o);
    if (o['@graph']) visitar(o['@graph']);
  };
  for (const m of html.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      visitar(JSON.parse(m[1]!.trim()));
    } catch {
      /* bloco quebrado: ignora */
    }
  }
  return achados;
}

function primeiraFoto(v: unknown): string | null {
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return primeiraFoto(v[0]);
  if (v && typeof v === 'object') return primeiraFoto((v as Json).url ?? (v as Json).contentUrl);
  return null;
}

function precoDaOferta(v: unknown): number | null {
  if (Array.isArray(v)) {
    const precos = v.map(precoDaOferta).filter((p): p is number => p !== null);
    return precos.length ? Math.min(...precos) : null;
  }
  if (!v || typeof v !== 'object') return null;
  const o = v as Json;
  return numeroDePreco(o.price) ?? numeroDePreco(o.lowPrice) ?? precoDaOferta(o.offers);
}

function deJsonLd(html: string): ProdutoDaPagina {
  for (const p of produtosJsonLd(html)) {
    const nome = typeof p.name === 'string' ? limparTexto(p.name) : null;
    const r = { nome: nome || null, preco: precoDaOferta(p.offers), precoAnterior: null, foto: primeiraFoto(p.image) };
    if (r.nome || r.preco) return r;
  }
  return VAZIO;
}

function deMetas(html: string): ProdutoDaPagina {
  const titulo = meta(html, 'og:title', 'twitter:title') ?? /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] ?? null;
  return {
    nome: titulo ? limparTexto(titulo) || null : null,
    preco: numeroDePreco(meta(html, 'product:price:amount', 'og:price:amount', 'price')),
    precoAnterior: null,
    foto: meta(html, 'og:image', 'og:image:secure_url', 'twitter:image'),
  };
}

/** Primeiro trecho depois de `marca` que casa com `re` (dentro de `alcance` caracteres). */
function depoisDe(html: string, marca: RegExp, re: RegExp, alcance = 3000): string | null {
  const m = marca.exec(html);
  if (!m) return null;
  return re.exec(html.slice(m.index, m.index + alcance))?.[1] ?? null;
}

const OFFSCREEN = /class="a-offscreen"[^>]*>\s*([^<]+)</;

function amazon(html: string): Partial<ProdutoDaPagina> {
  const titulo = /id="productTitle"[^>]*>([\s\S]*?)<\/span>/i.exec(html)?.[1];
  const preco =
    numeroDePreco(depoisDe(html, /id="(corePriceDisplay_desktop_feature_div|corePrice_feature_div|apex_desktop)"/, /(?:priceToPay|apexPriceToPay)[\s\S]*?class="a-offscreen"[^>]*>\s*([^<]+)</)) ??
    numeroDePreco(depoisDe(html, /class="[^"]*(?:priceToPay|apexPriceToPay)/, OFFSCREEN)) ??
    numeroDePreco(depoisDe(html, /id="(corePriceDisplay_desktop_feature_div|corePrice_feature_div)"/, OFFSCREEN)) ??
    numeroDePreco(/id="attach-base-product-price"[^>]*value="([\d.]+)"/.exec(html)?.[1]) ??
    numeroDePreco(/"priceAmount"\s*:\s*([\d.]+)/.exec(html)?.[1]);
  const antes =
    numeroDePreco(depoisDe(html, /class="[^"]*basisPrice/, OFFSCREEN, 1500)) ??
    numeroDePreco(depoisDe(html, /data-a-strike="true"/, OFFSCREEN, 600));
  const foto =
    /id="landingImage"[^>]*data-old-hires="(https:[^"]+)"/.exec(html)?.[1] ??
    /data-old-hires="(https:[^"]+)"[^>]*id="landingImage"/.exec(html)?.[1] ??
    /"hiRes"\s*:\s*"(https:[^"]+)"/.exec(html)?.[1] ??
    /"large"\s*:\s*"(https:[^"]+)"/.exec(html)?.[1] ??
    /id="landingImage"[^>]*src="(https:[^"]+)"/.exec(html)?.[1];
  return { nome: titulo ? limparTexto(titulo) || null : null, preco, precoAnterior: antes, foto: foto ?? null };
}

/** aria-label="Antes: 1.299 reais com 90 centavos" */
function reaisPorExtenso(texto: string | null): number | null {
  const m = texto && /([\d.]+)\s*reais?(?:\s*com\s*(\d{1,2})\s*centavos?)?/i.exec(texto);
  if (!m) return null;
  return numeroDePreco(Number(m[1]!.replace(/\./g, '')) + Number(m[2] ?? 0) / 100);
}

function mercadoLivre(html: string): Partial<ProdutoDaPagina> {
  const titulo = /class="ui-pdp-title"[^>]*>([\s\S]*?)<\/h1>/i.exec(html)?.[1];
  const antes =
    reaisPorExtenso(depoisDe(html, /andes-money-amount--previous/, /aria-label="([^"]+)"/, 400)) ??
    reaisPorExtenso(/aria-label="(Antes:[^"]+)"/i.exec(html)?.[1] ?? null);
  const preco = numeroDePreco(depoisDe(html, /class="ui-pdp-price__second-line/, /<meta itemprop="price" content="([\d.]+)"/, 2000));
  return { nome: titulo ? limparTexto(titulo) || null : null, preco, precoAnterior: antes };
}

function magalu(html: string): Partial<ProdutoDaPagina> {
  const antes = numeroDePreco(/data-testid="price-original"[^>]*>([\s\S]*?)<\//.exec(html)?.[1]?.replace(/<[^>]*>/g, '').trim()) ??
    numeroDePreco(/"fullPrice"\s*:\s*"?([\d.]+)"?/.exec(html)?.[1]);
  const preco = numeroDePreco(/data-testid="price-value"[^>]*>([\s\S]*?)<\//.exec(html)?.[1]?.replace(/<[^>]*>/g, '').trim()) ??
    numeroDePreco(/"bestPrice"\s*:\s*"?([\d.]+)"?/.exec(html)?.[1]);
  return { preco, precoAnterior: antes };
}

function shein(html: string): Partial<ProdutoDaPagina> {
  const preco = numeroDePreco(/"salePrice"\s*:\s*\{[^}]*"amount"\s*:\s*"([\d.]+)"/.exec(html)?.[1]);
  const antes = numeroDePreco(/"retailPrice"\s*:\s*\{[^}]*"amount"\s*:\s*"([\d.]+)"/.exec(html)?.[1]);
  const titulo = /"goods_name"\s*:\s*"((?:[^"\\]|\\.)+)"/.exec(html)?.[1];
  let nome: string | null = null;
  if (titulo) {
    try {
      nome = JSON.parse(`"${titulo}"`) as string;
    } catch {
      nome = titulo;
    }
  }
  return { nome, preco, precoAnterior: antes };
}

const DA_LOJA_NA_PAGINA: Record<LojaId, (html: string) => Partial<ProdutoDaPagina>> = {
  amazon,
  mercadolivre: mercadoLivre,
  magalu,
  shein,
  shopee: () => ({}),
};

/** "Fone XT-500 | Amazon.com.br" → "Fone XT-500" (tira o nome da loja que as páginas põem no título). */
export function tirarNomeDaLoja(nome: string): string {
  return nome
    .replace(/^Amazon\.com\.br\s*:\s*/i, '')
    .replace(/\s*[|:–-]\s*(Amazon\.com\.br|Amazon\.com\.br:.*|Mercado Livre.*|MercadoLivre.*|Shopee Brasil.*|Shopee|Magazine Luiza.*|Magalu.*|SHEIN.*)$/i, '')
    .replace(/\s*:\s*Amazon\.com\.br.*$/i, '')
    .trim();
}

function fotoValida(foto: string | null | undefined, base: string): string | null {
  if (!foto) return null;
  try {
    const u = new URL(foto, base);
    return u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Junta o que a loja tem na página: primeiro o bloco próprio dela, depois dados estruturados, por fim og:. */
export function lerPaginaProduto(loja: LojaId, html: string, url: string): ProdutoDaPagina {
  const proprio = DA_LOJA_NA_PAGINA[loja](html);
  const ld = deJsonLd(html);
  const metas = deMetas(html);
  const nome = proprio.nome ?? ld.nome ?? metas.nome;
  const preco = proprio.preco ?? ld.preco ?? metas.preco;
  const antes = proprio.precoAnterior ?? null;
  return {
    nome: nome ? tirarNomeDaLoja(nome) || null : null,
    preco,
    precoAnterior: antes !== null && preco !== null && antes > preco ? antes : null,
    foto: fotoValida(proprio.foto ?? ld.foto ?? metas.foto, url),
  };
}
