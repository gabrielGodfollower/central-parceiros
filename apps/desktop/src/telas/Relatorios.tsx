import { NOME_LOJA } from '@central/contratos';
import { textoLojasDiretas } from '@central/lojas';
import { useMemo, useState } from 'react';
import { Cabecalho } from '../componentes/Cabecalho.tsx';
import { EstadoVazio } from '../componentes/EstadoVazio.tsx';
import { BarrasHorizontais, BarrasPorDia, Carregando, NOME_ABA_CANAL, SeletorPeriodo, useDadosPerfil } from '../componentes/Numeros.tsx';
import type { Servicos } from '../servicos/afiliados.ts';
import type { Perfil } from '../servicos/autenticacao.ts';
import { montarPainel, numero } from '../servicos/painel.ts';

export function Relatorios(props: { perfil: Perfil | undefined; servicos: Servicos }) {
  const [periodo, setPeriodo] = useState(30);
  const { dados, erro, recarregar } = useDadosPerfil(props.perfil, props.servicos);
  const painel = useMemo(() => (dados ? montarPainel(dados, periodo, new Date()) : null), [dados, periodo]);
  const grafico = useMemo(() => (dados ? montarPainel(dados, Math.max(periodo, 7), new Date()).porDia : []), [dados, periodo]);
  const porOferta = painel?.ofertas.filter((o) => o.medicaoPropria).sort((a, b) => b.cliquesPeriodo - a.cliquesPeriodo).slice(0, 8) ?? [];
  const porLoja = painel
    ? Object.entries(
        painel.ofertas.reduce<Record<string, number>>((acc, o) => ((acc[NOME_LOJA[o.loja]] = (acc[NOME_LOJA[o.loja]] ?? 0) + o.cliquesPeriodo), acc), {}),
      )
        .map(([nome, valor]) => ({ nome, valor }))
        .sort((a, b) => b.valor - a.valor)
    : [];

  return (
    <div className="pilha">
      <Cabecalho titulo="Relatórios">
        <SeletorPeriodo valor={periodo} aoMudar={setPeriodo} />
      </Cabecalho>
      {!painel ? (
        <section className="painel">
          <Carregando erro={erro} recarregar={recarregar} />
        </section>
      ) : (
        <>
          <section className="painel">
            <div className="cabeca">
              <h2>Cliques medidos</h2>
              <strong className="total-periodo">{numero(painel.resumo.cliques)} no período</strong>
            </div>
            {grafico.some((p) => p.cliques > 0) ? (
              <BarrasPorDia pontos={grafico} rotulo={`Cliques por dia nos últimos ${grafico.length} dias`} />
            ) : (
              <EstadoVazio titulo="Sem dados no período">Contados pelos links curtos, sem prévias e robôs.</EstadoVazio>
            )}
          </section>
          <div className="analise">
            <section className="painel">
              <h2>Cliques por oferta</h2>
              <BarrasHorizontais
                itens={porOferta.map((o) => ({ nome: o.nome, valor: o.cliquesPeriodo, detalhe: NOME_LOJA[o.loja] }))}
                vazio="Nenhum clique nos links curtos neste período."
              />
            </section>
            <section className="painel">
              <h2>Por canal</h2>
              <BarrasHorizontais
                itens={painel.porCanal.map((c) => ({ nome: NOME_ABA_CANAL[c.canal], valor: c.cliques }))}
                vazio="Nenhum clique neste período."
              />
              <h2 className="subtitulo">Por loja</h2>
              <BarrasHorizontais itens={porLoja} vazio="Nenhum clique neste período." />
            </section>
          </div>
          <section className="painel">
            <h2>Vendas e comissão</h2>
            <EstadoVazio titulo="Informadas pelas lojas">
              Vêm dos relatórios da Shopee, Amazon, Mercado Livre, Magalu e Shein, separadas dos cliques. Os links diretos {textoLojasDiretas()}{' '}
              também são contados só lá.
            </EstadoVazio>
          </section>
        </>
      )}
    </div>
  );
}
