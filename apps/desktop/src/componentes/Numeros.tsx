import type { CanalTipo } from '@central/contratos';
import { NOME_CANAL } from '@central/contratos';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Servicos } from '../servicos/afiliados.ts';
import type { Perfil } from '../servicos/autenticacao.ts';
import { diaCurto, NOME_SITUACAO, numero, type DadosPerfil, type Situacao } from '../servicos/painel.ts';

export const NOME_ABA_CANAL: Record<CanalTipo, string> = { ...NOME_CANAL, stories: 'Stories' };
/** As telas de números olham no máximo 30 dias para trás. */
export const DIAS_CARREGADOS = 30;

export const PERIODOS = [
  { dias: 1, nome: 'Hoje' },
  { dias: 7, nome: 'Últimos 7 dias' },
  { dias: 30, nome: 'Últimos 30 dias' },
];

export function SeletorPeriodo(props: { valor: number; aoMudar: (dias: number) => void }) {
  return (
    <select aria-label="Período" value={props.valor} onChange={(e) => props.aoMudar(Number(e.target.value))}>
      {PERIODOS.map((p) => (
        <option key={p.dias} value={p.dias}>
          {p.nome}
        </option>
      ))}
    </select>
  );
}

/** Carrega ofertas, links, destinos, publicações e cliques do perfil (banco de verdade ou demonstração). */
export function useDadosPerfil(perfil: Perfil | undefined, servicos: Servicos) {
  const [dados, setDados] = useState<DadosPerfil | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [versao, setVersao] = useState(0);
  const recarregar = useCallback(() => setVersao((v) => v + 1), []);

  useEffect(() => {
    if (!perfil) return;
    let vivo = true;
    setErro(null);
    const desde = new Date(Date.now() - DIAS_CARREGADOS * 24 * 60 * 60 * 1000);
    servicos.banco
      .carregarDados(perfil.id, desde)
      .then((d) => vivo && setDados(d))
      .catch((e: unknown) => vivo && setErro(e instanceof Error ? e.message : 'Não consegui carregar os números.'));
    return () => {
      vivo = false;
    };
  }, [perfil, servicos, versao]);

  return { dados, erro, recarregar };
}

export function Carregando(props: { erro: string | null; recarregar: () => void }) {
  if (props.erro) {
    return (
      <div className="resultado erro" role="alert">
        {props.erro}{' '}
        <button type="button" className="link" onClick={props.recarregar}>
          Tentar de novo
        </button>
      </div>
    );
  }
  return <p className="apoio" role="status">Carregando…</p>;
}

/** Cliques por dia: uma série só (o título diz o que é), barras finas, valor no passar do mouse e tabela para leitor de tela. */
export function BarrasPorDia(props: { pontos: { dia: string; cliques: number }[]; rotulo: string }) {
  const { pontos } = props;
  const [foco, setFoco] = useState<number | null>(null);
  // Desenha na largura real do quadro: o texto dos eixos fica sempre do mesmo tamanho (sem esticar o SVG).
  const quadro = useRef<HTMLElement>(null);
  const [largura, setLargura] = useState(640);
  useEffect(() => {
    const el = quadro.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const medir = () => setLargura(Math.max(280, Math.round(el.clientWidth)));
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  const maximo = Math.max(1, ...pontos.map((p) => p.cliques));
  const escala = topoDaEscala(maximo);
  const altura = 200;
  const esquerda = 34;
  const baixo = 22;
  const area = { x: esquerda, y: 8, w: largura - esquerda - 4, h: altura - baixo - 8 };
  const passo = area.w / pontos.length;
  const barra = Math.max(3, Math.min(22, passo * 0.62));
  const marcas = [0, escala / 2, escala];
  // Um rótulo de dia a cada ~70 px, sempre terminando em hoje.
  const cadaRotulo = Math.max(1, Math.ceil(pontos.length / Math.max(2, Math.floor(area.w / 70))));
  const ativo = foco !== null ? pontos[foco] : null;

  return (
    <figure className="grafico" ref={quadro}>
      <div className="grafico-dica" aria-hidden={!ativo}>
        {ativo ? (
          <>
            <strong>{numero(ativo.cliques)}</strong> {ativo.cliques === 1 ? 'clique' : 'cliques'} em {diaCurto(ativo.dia)}
          </>
        ) : (
          <span className="apoio">Passe o mouse nas barras para ver o dia</span>
        )}
      </div>
      <svg viewBox={`0 0 ${largura} ${altura}`} width={largura} height={altura} role="img" aria-label={props.rotulo} onMouseLeave={() => setFoco(null)}>
        {marcas.map((m) => {
          const y = area.y + area.h - (m / escala) * area.h;
          return (
            <g key={m} className="grafico-grade">
              <line x1={area.x} x2={area.x + area.w} y1={y} y2={y} />
              <text x={area.x - 6} y={y + 4} textAnchor="end">
                {numero(m)}
              </text>
            </g>
          );
        })}
        {pontos.map((p, i) => {
          const h = (p.cliques / escala) * area.h;
          const x = area.x + i * passo + (passo - barra) / 2;
          const base = area.y + area.h;
          const r = Math.min(4, barra / 2, h);
          return (
            <g key={p.dia} onMouseEnter={() => setFoco(i)}>
              <rect className="grafico-alvo" x={area.x + i * passo} y={area.y} width={passo} height={area.h} />
              {h > 0 && (
                <path
                  className={`grafico-barra${foco === i ? ' ativa' : ''}`}
                  d={`M${x} ${base}V${base - h + r}Q${x} ${base - h} ${x + r} ${base - h}H${x + barra - r}Q${x + barra} ${base - h} ${x + barra} ${base - h + r}V${base}Z`}
                />
              )}
              {i % cadaRotulo === (pontos.length - 1) % cadaRotulo && (
                <text className="grafico-eixo" x={area.x + i * passo + passo / 2} y={altura - 6} textAnchor="middle">
                  {diaCurto(p.dia)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <table className="so-leitor">
        <caption>{props.rotulo}</caption>
        <tbody>
          {pontos.map((p) => (
            <tr key={p.dia}>
              <th scope="row">{diaCurto(p.dia)}</th>
              <td>{p.cliques}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

function topoDaEscala(maximo: number): number {
  const potencia = 10 ** Math.floor(Math.log10(maximo));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * potencia >= maximo) return m * potencia;
  return 10 * potencia;
}

/** Barras horizontais com o nome e o número escritos do lado: a cor não é a única pista. */
export function BarrasHorizontais(props: { itens: { nome: string; valor: number; detalhe?: string }[]; vazio: string }) {
  const maximo = Math.max(1, ...props.itens.map((i) => i.valor));
  const total = props.itens.reduce((s, i) => s + i.valor, 0);
  if (total === 0) return <p className="apoio">{props.vazio}</p>;
  return (
    <ul className="barras-h">
      {props.itens.map((i) => (
        <li key={i.nome}>
          <div className="barras-h-linha">
            <span className="barras-h-nome">{i.nome}</span>
            <span className="barras-h-valor">
              {numero(i.valor)}
              <small> · {Math.round((i.valor / total) * 100)}%</small>
            </span>
          </div>
          <div className="barras-h-trilho" aria-hidden>
            <div className="barras-h-barra" style={{ width: `${(i.valor / maximo) * 100}%` }} />
          </div>
          {i.detalhe && <small className="apoio">{i.detalhe}</small>}
        </li>
      ))}
    </ul>
  );
}

const TOM_SITUACAO: Record<Situacao, 'ok' | 'aviso' | 'erro' | 'neutro'> = {
  publicado: 'ok',
  envio_confirmado: 'ok',
  arte_salva: 'ok',
  texto_copiado: 'neutro',
  rascunho: 'neutro',
  envio_incerto: 'aviso',
  falhou: 'erro',
};

export function SeloSituacao(props: { situacao: Situacao }) {
  return <span className={`selo-situacao ${TOM_SITUACAO[props.situacao]}`}>{NOME_SITUACAO[props.situacao]}</span>;
}

export function ChipsCanais(props: { canais: CanalTipo[] }) {
  if (!props.canais.length) return <span className="apoio">—</span>;
  return (
    <span className="chips">
      {props.canais.map((c) => (
        <span key={c} className="chip">
          {NOME_ABA_CANAL[c]}
        </span>
      ))}
    </span>
  );
}
