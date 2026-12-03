import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.tsx';
import { naoAbrirArquivoArrastado } from './servicos/arrastar.ts';
import { aplicarMovimentoReduzido, movimentoReduzidoSalvo } from './servicos/movimento.ts';
import { aplicarTemaSalvo } from './servicos/tema.ts';
import './estilos/global.css';

aplicarTemaSalvo();
aplicarMovimentoReduzido(movimentoReduzidoSalvo());
naoAbrirArquivoArrastado();

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
