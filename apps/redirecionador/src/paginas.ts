// Páginas curtas para quem não vai direto para a loja. Sem script, sem arquivo externo.

const ESTILO = `
  :root { color-scheme: light dark; --fundo:#f6f7f9; --cartao:#fff; --texto:#111827; --apoio:#4b5563; }
  @media (prefers-color-scheme: dark) { :root { --fundo:#0f1115; --cartao:#171a21; --texto:#f3f4f6; --apoio:#9ca3af; } }
  * { box-sizing: border-box; }
  body { margin:0; min-height:100vh; display:grid; place-items:center; padding:24px 16px;
         background:var(--fundo); color:var(--texto); font:16px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  main { max-width:420px; width:100%; background:var(--cartao); border-radius:16px; padding:28px 24px; text-align:center; }
  h1 { font-size:1.25rem; margin:0 0 8px; }
  p { margin:0; color:var(--apoio); }
`;

function pagina(titulo: string, texto: string): string {
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${titulo}</title><style>${ESTILO}</style></head>
<body><main><h1>${titulo}</h1><p>${texto}</p></main></body></html>`;
}

export const PAGINA_NAO_ENCONTRADO = pagina(
  'Link não encontrado',
  'Confira se o link foi copiado inteiro. Se veio de um story, volte e toque de novo no adesivo.',
);

export const PAGINA_ENCERRADA = pagina(
  'Essa oferta acabou',
  'O link foi desativado por quem divulgou. Fique de olho nos próximos stories e grupos para novas ofertas.',
);

export const PAGINA_INDISPONIVEL = pagina(
  'Não deu para abrir agora',
  'Tente de novo em alguns segundos.',
);
