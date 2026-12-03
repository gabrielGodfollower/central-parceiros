import { useState } from 'react';
import { Cabecalho } from '../componentes/Cabecalho.tsx';
import { Dialogo } from '../componentes/Dialogo.tsx';

export function Canais(props: { irParaNovaOferta: () => void }) {
  const [statusTelegram, setStatusTelegram] = useState(false);
  return (
    <div className="pilha">
      <Cabecalho titulo="Canais" />
      <section className="painel lista">
        <div className="item-lista">
          <div>
            <h3>Stories</h3>
            <small>Instagram · manual (arte + link do adesivo)</small>
          </div>
          <button type="button" onClick={props.irParaNovaOferta}>
            Preparar story
          </button>
        </div>
        <div className="item-lista">
          <div>
            <h3>WhatsApp</h3>
            <small>Grupos · manual (copiar texto e arte)</small>
          </div>
          <button type="button" onClick={props.irParaNovaOferta}>
            Preparar texto
          </button>
        </div>
        <div className="item-lista">
          <div>
            <h3>Telegram</h3>
            <small>Bot ainda não conectado</small>
          </div>
          <button type="button" onClick={() => setStatusTelegram(true)}>
            Ver status
          </button>
        </div>
      </section>
      <Dialogo aberto={statusTelegram} titulo="Telegram" aoFechar={() => setStatusTelegram(false)}>
        <p>O bot do Telegram ainda não está conectado.</p>
        <p>
          A conexão chega na Etapa 7: você cria um bot no @BotFather, coloca ele como administrador do canal e cola o
          token aqui. O token fica no Cofre do Windows, nunca no banco.
        </p>
      </Dialogo>
    </div>
  );
}
