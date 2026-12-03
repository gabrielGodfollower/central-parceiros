// Ponto de entrada do Worker. Só o export padrão: o runtime da Cloudflare trata cada export
// nomeado deste arquivo como um "entrypoint" e recusa constantes. A lógica fica em redirecionador.ts.

import { criarRedirecionador, type Env } from './redirecionador.ts';

const redirecionador = criarRedirecionador({
  buscar: (entrada, init) => fetch(entrada, init),
  agora: () => new Date(),
  novoId: () => crypto.randomUUID(),
});

export default {
  fetch: redirecionador.fetch,
  scheduled: redirecionador.scheduled,
} satisfies ExportedHandler<Env>;
