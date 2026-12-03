// Confere que programa, lado Rust e banco usam a mesma lista de domínios e encurtadores.

import { DOMINIOS, ENCURTADORES } from '@central/nucleo';
import { describe, expect, it } from 'vitest';
import lojasRs from '../../../apps/desktop/src-tauri/src/lojas.rs?raw';
import migracao from '../../../supabase/migrations/20261203040000_links_de_loja.sql?raw';

function dominiosDaRegra(sql: string, restricao: string): string[] {
  const m = sql.match(new RegExp(`constraint ${restricao} check \\(([\\s\\S]*?)\\n\\);`));
  const grupo = m?.[1]?.match(/\(([a-z0-9\\.|-]+)\)\(\/\|/)?.[1];
  if (!grupo) throw new Error(`regra ${restricao} não encontrada na migração`);
  return grupo.split('|').map((d) => d.replaceAll('\\.', '.'));
}

describe('contrato de domínios', () => {
  const todos = Object.values(DOMINIOS).flat().sort();

  it.each(['links_destino_de_loja', 'ofertas_url_de_loja'])('banco (%s) aceita exatamente os domínios das lojas', (restricao) => {
    expect(dominiosDaRegra(migracao, restricao).sort()).toEqual(todos);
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
