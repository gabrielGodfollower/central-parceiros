// Confere que programa, lado Rust e banco usam a mesma lista de domínios e encurtadores.

import { LOJAS } from '@central/contratos';
import { DOMINIOS, ENCURTADORES } from '@central/nucleo';
import { describe, expect, it } from 'vitest';
import lojasRs from '../../../apps/desktop/src-tauri/src/lojas.rs?raw';

// Todas as migrações, em ordem: vale a última que (re)cria cada regra.
const migracoes = Object.entries(
  import.meta.glob<string>('../../../supabase/migrations/*.sql', { query: '?raw', import: 'default', eager: true }),
).sort(([a], [b]) => a.localeCompare(b));

function dominiosDaRegra(restricao: string): string[] {
  const regra = new RegExp(`add constraint ${restricao} check \\(([\\s\\S]*?)\\n\\);`);
  const ultima = migracoes.map(([, sql]) => sql.match(regra)?.[1]).filter(Boolean).at(-1);
  const grupo = ultima?.match(/\(([a-z0-9\\.|-]+)\)\(\/\|/)?.[1];
  if (!grupo) throw new Error(`regra ${restricao} não encontrada nas migrações`);
  return grupo.split('|').map((d) => d.replaceAll('\\.', '.'));
}

describe('contrato de domínios', () => {
  const todos = Object.values(DOMINIOS).flat().sort();

  it.each(['links_destino_de_loja', 'ofertas_url_de_loja'])('banco (%s) aceita exatamente os domínios das lojas', (restricao) => {
    expect(dominiosDaRegra(restricao).sort()).toEqual(todos);
  });

  it('toda loja do programa existe na tabela lojas do banco', () => {
    const ids = migracoes.flatMap(([, sql]) =>
      [...sql.matchAll(/insert into public\.lojas \(id, nome\) values([^;]+);/g)].flatMap((m) => [...m[1]!.matchAll(/\('([a-z]+)',/g)].map((x) => x[1])),
    );
    expect([...new Set(ids)].sort()).toEqual([...LOJAS].sort());
  });

  it('encurtadores do lado Rust são os mesmos do programa', () => {
    const lista = lojasRs.match(/pub const ENCURTADORES: &\[&str\] =\s*&\[([^\]]*)\]/)?.[1];
    expect(lista).toBeTruthy();
    const rust = [...lista!.matchAll(/"([^"]+)"/g)].map((m) => m[1]).sort();
    expect(rust).toEqual([...ENCURTADORES].sort());
  });

  it('todo encurtador é de uma loja atendida (o banco aceita o link colado como está)', () => {
    for (const e of ENCURTADORES) {
      expect(todos.some((d) => e === d || e.endsWith(`.${d}`))).toBe(true);
    }
  });
});
