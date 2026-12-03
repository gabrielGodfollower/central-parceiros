import { useState } from 'react';
import { Cabecalho } from '../componentes/Cabecalho.tsx';
import { Dialogo } from '../componentes/Dialogo.tsx';
import { LojasAfiliado } from '../componentes/LojasAfiliado.tsx';
import { SeletorTema } from '../componentes/SeletorTema.tsx';
import type { Servicos } from '../servicos/afiliados.ts';
import type { Perfil } from '../servicos/autenticacao.ts';
import { aplicarMovimentoReduzido, movimentoReduzidoSalvo } from '../servicos/movimento.ts';

export function Configuracoes(props: {
  email: string;
  versao: string;
  sair: () => void;
  perfil: Perfil | undefined;
  servicos: Servicos;
}) {
  const [reduzido, setReduzido] = useState(movimentoReduzidoSalvo);
  const [confirmarSaida, setConfirmarSaida] = useState(false);
  return (
    <div className="pilha">
      <Cabecalho titulo="Configurações" />
      <LojasAfiliado perfil={props.perfil} servicos={props.servicos} />
      <section className="painel lista">
        <h2>Aparência</h2>
        <div className="item-lista">
          <div>
            <h3>Tema</h3>
            <small>Claro, escuro ou igual ao Windows.</small>
          </div>
          <SeletorTema />
        </div>
        <label className="item-lista">
          <div>
            <h3>Movimento reduzido</h3>
            <small>Desliga as animações. A preferência do Windows também é respeitada.</small>
          </div>
          <input
            type="checkbox"
            checked={reduzido}
            onChange={(e) => {
              setReduzido(e.target.checked);
              aplicarMovimentoReduzido(e.target.checked);
            }}
          />
        </label>
      </section>
      <section className="painel lista">
        <h2>Conta</h2>
        <div className="item-lista">
          <div>
            <h3>{props.email}</h3>
            <small>A sessão fica guardada no Cofre do Windows.</small>
          </div>
          <button type="button" onClick={() => setConfirmarSaida(true)}>
            Sair
          </button>
        </div>
        <div className="item-lista">
          <div>
            <h3>Programa</h3>
            <small>{props.versao}</small>
          </div>
        </div>
      </section>
      <Dialogo
        aberto={confirmarSaida}
        titulo="Sair da conta?"
        aoFechar={() => setConfirmarSaida(false)}
        acoes={
          <>
            <button type="button" onClick={() => setConfirmarSaida(false)}>
              Cancelar
            </button>
            <button type="button" className="principal" onClick={props.sair}>
              Sair
            </button>
          </>
        }
      >
        <p>Para usar o programa de novo, você vai precisar do e-mail e da senha.</p>
      </Dialogo>
    </div>
  );
}
