import { describe, expect, it } from 'vitest';
import { classificarAcesso, origemDoAcesso, paisDoAcesso } from '../src/classificar.ts';
import { UA } from './apoio.ts';

const req = (headers: Record<string, string>, method = 'GET') =>
  new Request('https://links.exemplo.com/f7k2-st', { headers, method });

describe('classificação do acesso', () => {
  it.each([
    ['iPhone (Safari)', UA.iphone, 'celular'],
    ['navegador do Instagram', UA.instagram, 'celular'],
    ['navegador do Telegram', UA.telegramApp, 'celular'],
    ['navegador do Facebook', UA.facebookApp, 'celular'],
    ['Android', UA.androidCelular, 'celular'],
    ['Android CUBOT (tem "bot" no nome)', UA.androidCubot, 'celular'],
    ['tablet Android', UA.androidTablet, 'tablet'],
    ['iPad', UA.ipad, 'tablet'],
    ['Windows', UA.windows, 'computador'],
  ])('%s conta como clique válido', (_nome, ua, aparelho) => {
    expect(classificarAcesso(req({ 'user-agent': ua }))).toEqual({ tipo: 'valido', aparelho });
  });

  it.each([
    ['robô de prévia do Telegram', UA.telegramBot],
    ['prévia do WhatsApp', UA.whatsapp],
    ['prévia do Facebook/Instagram', UA.facebookPrevia],
  ])('%s é prévia (não conta no dashboard)', (_nome, ua) => {
    expect(classificarAcesso(req({ 'user-agent': ua })).tipo).toBe('previa');
  });

  it('pré-carregamento do navegador é prévia', () => {
    expect(classificarAcesso(req({ 'user-agent': UA.iphone, 'sec-purpose': 'prefetch;prerender' })).tipo).toBe('previa');
    expect(classificarAcesso(req({ 'user-agent': UA.windows, purpose: 'prefetch' })).tipo).toBe('previa');
  });

  it.each([
    ['Googlebot', UA.googlebot],
    ['curl', UA.curl],
    ['script Python', UA.python],
    ['sem User-Agent', ''],
  ])('%s é robô', (_nome, ua) => {
    expect(classificarAcesso(req(ua ? { 'user-agent': ua } : {}))).toEqual({ tipo: 'robo', aparelho: null });
  });

  it('HEAD é robô (navegador de verdade usa GET)', () => {
    expect(classificarAcesso(req({ 'user-agent': UA.iphone }, 'HEAD')).tipo).toBe('robo');
  });
});

describe('país e origem (sem IP, sem endereço completo)', () => {
  const comPais = (pais?: string) => {
    const r = req({});
    if (pais !== undefined) Object.defineProperty(r, 'cf', { value: { country: pais } });
    return r;
  };

  it('país de 2 letras', () => {
    expect(paisDoAcesso(comPais('BR'))).toBe('BR');
    expect(paisDoAcesso(comPais('XX'))).toBeNull();
    expect(paisDoAcesso(comPais('T1'))).toBeNull();
    expect(paisDoAcesso(comPais())).toBeNull();
  });

  it('origem guarda só o domínio', () => {
    expect(origemDoAcesso(req({ referer: 'https://l.instagram.com/?u=https%3A%2F%2Fx&e=AT0abc' }))).toBe('l.instagram.com');
    expect(origemDoAcesso(req({ referer: 'android-app://org.telegram.messenger/' }))).toBeNull();
    expect(origemDoAcesso(req({ referer: 'não é url' }))).toBeNull();
    expect(origemDoAcesso(req({}))).toBeNull();
  });
});
