// Imita a rota RPC do PostgREST (/rest/v1/rpc/registrar_clique) chamando a função de verdade
// num Postgres local, com o papel anon. Só para o teste ponta a ponta; nunca aponta para o Supabase.
// Uso: node supabase-falso.mjs <url-do-banco> <porta>
//   POST /__cair   → passa a responder 503 (Supabase fora)
//   POST /__voltar → volta ao normal
import http from 'node:http';
import { execFileSync } from 'node:child_process';

const [URL_BANCO, PORTA = '54321'] = process.argv.slice(2);
const CHAVE_PUBLICA = 'sb_publishable_local';
const PARAMETROS = ['p_chave', 'p_slug', 'p_evento', 'p_tipo', 'p_ocorrido_em', 'p_pais', 'p_aparelho', 'p_origem'];
let fora = false;

const SQL = `set role anon;
select coalesce(json_agg(r), '[]') from public.registrar_clique(
  :'p_chave', :'p_slug', nullif(:'p_evento', '')::uuid, :'p_tipo'::public.tipo_clique,
  nullif(:'p_ocorrido_em', '')::timestamptz, nullif(:'p_pais', ''), nullif(:'p_aparelho', ''), nullif(:'p_origem', '')
) r;`;

http
  .createServer((req, res) => {
    let corpo = '';
    req.on('data', (c) => (corpo += c));
    req.on('end', () => {
      if (req.url === '/__cair') return res.end(String((fora = true)));
      if (req.url === '/__voltar') return res.end(String((fora = false)));
      if (fora) {
        res.writeHead(503);
        return res.end('{}');
      }
      // Como o Supabase: chave publishable só no apikey; Authorization com ela seria recusado.
      if (
        req.url !== '/rest/v1/rpc/registrar_clique' ||
        req.method !== 'POST' ||
        req.headers.apikey !== CHAVE_PUBLICA ||
        req.headers.authorization
      ) {
        res.writeHead(401);
        return res.end('{}');
      }
      const p = JSON.parse(corpo);
      const args = [URL_BANCO, '-qAt', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=sqlstate'];
      for (const k of PARAMETROS) args.push('-v', `${k}=${p[k] ?? ''}`);
      try {
        const saida = execFileSync('psql', args, { encoding: 'utf8', input: SQL, stdio: ['pipe', 'pipe', 'pipe'] });
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(saida.trim().split('\n').pop());
      } catch (e) {
        const erro = String(e.stderr);
        // PostgREST responde 401/403 para o erro 28000 (chave do redirecionador errada).
        res.writeHead(erro.includes('28000') ? 401 : 500);
        res.end(JSON.stringify({ erro: erro.slice(0, 200) }));
      }
    });
  })
  .listen(Number(PORTA), '127.0.0.1');
