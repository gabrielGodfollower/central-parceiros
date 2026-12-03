import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { App } from './App.tsx';

afterEach(() => {
  cleanup();
  localStorage.clear();
  delete document.documentElement.dataset.tema;
});

describe('App (fundação)', () => {
  it('abre e avisa quando roda fora do programa', async () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Central Parceiros' })).toBeTruthy();
    expect(await screen.findByText('Rodando fora do programa')).toBeTruthy();
  });

  it('reconhece a loja de um link colado', () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText('Link do produto'), {
      target: { value: 'https://produto.mercadolivre.com.br/MLB-123' },
    });
    expect(screen.getByRole('status').textContent).toContain('Mercado Livre');
  });

  it('avisa quando o texto não é link', () => {
    render(<App />);
    fireEvent.change(screen.getByLabelText('Link do produto'), { target: { value: 'oi tudo bem' } });
    expect(screen.getByRole('status').textContent).toContain('não parece um link');
  });

  it('troca e salva o tema', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('radio', { name: 'Tema escuro' }));
    expect(document.documentElement.dataset.tema).toBe('escuro');
    expect(localStorage.getItem('central.tema')).toBe('escuro');
    fireEvent.click(screen.getByRole('radio', { name: 'Seguir o Windows' }));
    expect(document.documentElement.dataset.tema).toBeUndefined();
  });
});
