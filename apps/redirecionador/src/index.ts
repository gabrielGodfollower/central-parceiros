// Etapa 1: só a base do Worker, com a rota de saúde e respostas padrão.
// A busca do link, o registro do clique e o redirecionamento entram na etapa 3.

export const VERSAO = '0.1.0';

const SEM_CACHE = { 'cache-control': 'no-store' };

export function responder(req: Request): Response {
  const url = new URL(req.url);

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return new Response('Método não permitido', { status: 405, headers: { allow: 'GET, HEAD', ...SEM_CACHE } });
  }

  if (url.pathname === '/saude') {
    return Response.json({ ok: true, servico: 'redirecionador', versao: VERSAO }, { headers: SEM_CACHE });
  }

  return new Response('Link não encontrado', {
    status: 404,
    headers: { 'content-type': 'text/plain; charset=utf-8', ...SEM_CACHE },
  });
}

export default {
  fetch(req: Request): Response {
    return responder(req);
  },
} satisfies ExportedHandler;
