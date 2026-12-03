// Tira do endereço o afiliado de outra pessoa e o rastreio de campanha.
// Lista vinda do PIT PROMOS (lib/conferirPost.ts), mais os parâmetros de afiliado da Shopee e do Magalu.

const PARAM_AFILIADO =
  /^(tag|linkcode|ref|ref_|aff|affiliate|affid|aff_id|awc|matt_tool|matt_word|matt_source|matt_campaign|utm_.*|smtt|sp_atk|xptdk|mmp_pid|uls_trackid|af_.*|pid|clickid|click_id|deep_link|partner|partner_id|promoter_id|mkt_.*|gclid|fbclid)$/i;

export function ehParametroDeAfiliado(nome: string): boolean {
  return PARAM_AFILIADO.test(nome);
}

/** Cópia do endereço sem parâmetros de afiliado e sem o "#..." do fim. */
export function limparParametros(url: URL): URL {
  const novo = new URL(url.href);
  for (const nome of [...novo.searchParams.keys()]) {
    if (ehParametroDeAfiliado(nome)) novo.searchParams.delete(nome);
  }
  novo.hash = '';
  return novo;
}

export function textoDe(dados: Record<string, string>, chave: string): string {
  return (dados[chave] ?? '').trim();
}
