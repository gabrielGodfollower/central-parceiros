// Só para conferência visual: `pnpm dev` e abrir http://localhost:1420/previa.html (ou ?entrar para a tela de login): abre o programa logado com uma conta de mentira.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import type { Autenticacao } from './servicos/autenticacao.ts';
import { aplicarTemaSalvo } from './servicos/tema.ts';
import './estilos/global.css';

const logado = !location.search.includes('entrar');
const auth: Autenticacao = {
  usuarioAtual: async () => (logado ? { id: 'x', email: 'parceira@exemplo.com' } : null),
  entrar: async () => { throw new Error('Invalid login credentials'); },
  sair: async () => {},
  carregarAcesso: async () => ({ perfis: [{ id: 'p', nome: 'Parceira', apelido: '@parceira' }] }),
};
aplicarTemaSalvo();
createRoot(document.getElementById('raiz')!).render(<StrictMode><App auth={auth} /></StrictMode>);
