import { describe, expect, it } from 'vitest';
import conf from '../../src-tauri/tauri.conf.json';
import { LADO_MAXIMO_FOTO, tamanhoDaFoto } from './arte.ts';

describe('foto do produto', () => {
  it('reduz foto grande sem deformar e não aumenta foto pequena', () => {
    expect(tamanhoDaFoto(4000, 3000)).toEqual({ largura: LADO_MAXIMO_FOTO, altura: 900 });
    expect(tamanhoDaFoto(1000, 3000)).toEqual({ largura: 400, altura: LADO_MAXIMO_FOTO });
    expect(tamanhoDaFoto(500, 400)).toEqual({ largura: 500, altura: 400 });
  });
});

describe('programa (tauri.conf.json)', () => {
  it('libera só o WebAssembly da arte, sem eval', () => {
    const csp = conf.app.security.csp;
    expect(csp).toContain("script-src 'self' 'wasm-unsafe-eval'");
    expect(csp).not.toMatch(/'unsafe-eval'/);
  });

  it('arrastar a foto para a janela chega à tela (o Tauri não intercepta)', () => {
    expect(conf.app.windows[0]?.dragDropEnabled).toBe(false);
  });
});
