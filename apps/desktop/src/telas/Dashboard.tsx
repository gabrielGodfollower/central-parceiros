import { useState } from 'react';
import { Cabecalho } from '../componentes/Cabecalho.tsx';
import { EstadoVazio } from '../componentes/EstadoVazio.tsx';

const PERIODOS = [
  { dias: 1, nome: 'Hoje' },
  { dias: 7, nome: 'Últimos 7 dias' },
  { dias: 30, nome: 'Últimos 30 dias' },
];

/** Números de verdade entram na etapa 8 (views do banco). Até lá, sem número inventado. */
export function Dashboard(props: { irParaNovaOferta: () => void }) {
  const [periodo, setPeriodo] = useState(7);
  return (
    <div className="pilha">
      <Cabecalho titulo="Dashboard">
        <select aria-label="Período" value={periodo} onChange={(e) => setPeriodo(Number(e.target.value))}>
          {PERIODOS.map((p) => (
            <option key={p.dias} value={p.dias}>
              {p.nome}
            </option>
          ))}
        </select>
      </Cabecalho>
      <section className="cartao metricas" aria-label="Resumo">
        {['Ofertas', 'Cliques medidos', 'Publicações', 'Canais conectados'].map((nome) => (
          <div className="metrica" key={nome}>
            <span>{nome}</span>
            <strong>—</strong>
          </div>
        ))}
      </section>
      <div className="analise">
        <section className="painel">
          <h2>Cliques por dia</h2>
          <EstadoVazio titulo="Ainda sem cliques">
            O gráfico aparece quando os links curtos começarem a ser usados.
          </EstadoVazio>
        </section>
        <section className="painel">
          <h2>Cliques por canal</h2>
          <EstadoVazio titulo="Stories, WhatsApp e Telegram">Cada canal ganha a sua barra com o primeiro clique.</EstadoVazio>
        </section>
      </div>
      <section className="painel">
        <h2>Publicações recentes</h2>
        <EstadoVazio
          titulo="Nenhuma publicação ainda"
          acao={
            <button type="button" className="link" onClick={props.irParaNovaOferta}>
              Criar a primeira oferta
            </button>
          }
        />
      </section>
      <p className="nota">
        Cliques são medidos pelos links curtos. Vendas e comissão vêm dos relatórios de cada loja e aparecem separados.
      </p>
    </div>
  );
}
