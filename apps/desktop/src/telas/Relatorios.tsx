import { Cabecalho } from '../componentes/Cabecalho.tsx';
import { EstadoVazio } from '../componentes/EstadoVazio.tsx';

export function Relatorios() {
  return (
    <div className="pilha">
      <Cabecalho titulo="Relatórios" />
      <div className="analise">
        <section className="painel">
          <h2>Cliques medidos</h2>
          <EstadoVazio titulo="Sem dados no período">Contados pelos links curtos, sem prévias e robôs.</EstadoVazio>
        </section>
        <section className="painel">
          <h2>Vendas e comissão</h2>
          <EstadoVazio titulo="Informadas pelas lojas">
            Vêm dos relatórios da Shopee, Amazon, Mercado Livre e Magalu, separadas dos cliques.
          </EstadoVazio>
        </section>
      </div>
    </div>
  );
}
