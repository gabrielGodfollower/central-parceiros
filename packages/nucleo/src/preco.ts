// Preço digitado pela pessoa: "189,90", "1.299,90", "R$ 49", "49.90".

export type PrecoLido = { ok: true; valor: number | null } | { ok: false };

export function lerPreco(texto: string): PrecoLido {
  const s = texto.replace(/r\$\s*/i, '').trim();
  if (!s) return { ok: true, valor: null };
  let normal: string;
  if (/^\d{1,3}(\.\d{3})*(,\d{1,2})?$/.test(s) || /^\d+(,\d{1,2})?$/.test(s)) normal = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d+(\.\d{1,2})?$/.test(s)) normal = s;
  else return { ok: false };
  const valor = Number(normal);
  return Number.isFinite(valor) && valor >= 0 && valor < 10_000_000 ? { ok: true, valor: Math.round(valor * 100) / 100 } : { ok: false };
}

/** 1299.9 → "R$ 1.299,90" */
export function formatarPreco(valor: number): string {
  return valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}
