import { useState, type FormEvent } from 'react';
import { explicarErroLogin, type Autenticacao, type Usuario } from '../servicos/autenticacao.ts';

export function Entrar(props: {
  auth: Autenticacao;
  aoEntrar: (u: Usuario) => void;
  /** Abre o modo demonstração com o @ que vai aparecer na arte. */
  verDemo?: (apelido: string) => void;
  apelidoDemo?: string;
}) {
  const [apelido, setApelido] = useState(props.apelidoDemo ?? '');
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      props.aoEntrar(await props.auth.entrar(email, senha));
    } catch (err) {
      setErro(explicarErroLogin(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="tela-entrar">
      <form className="painel cartao-entrar" onSubmit={enviar}>
        <div className="marca">
          <span className="monograma" aria-hidden>
            VS
          </span>
          <span>Vitrine Studio</span>
        </div>
        <h1>Entrar</h1>
        <label className="campo-rotulo">
          E-mail
          <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="campo-rotulo">
          Senha
          <input
            type="password"
            autoComplete="current-password"
            required
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
          />
        </label>
        {erro && (
          <p className="resultado erro" role="alert">
            {erro}
          </p>
        )}
        <button type="submit" className="principal" disabled={enviando}>
          {enviando ? 'Entrando…' : 'Entrar'}
        </button>
        <small>O acesso é criado pelo administrador da parceria.</small>
      </form>
      {props.verDemo && (
        <section className="painel cartao-entrar cartao-demo" aria-labelledby="titulo-demo">
          <h2 id="titulo-demo">Demonstração</h2>
          <p>Veja o programa funcionando com ofertas e números de exemplo. Nada vai para a nuvem e tudo some ao sair.</p>
          <label className="campo-rotulo">
            Nome que aparece na arte (opcional)
            <input value={apelido} maxLength={40} placeholder="@parceira" spellCheck={false} onChange={(e) => setApelido(e.target.value)} />
          </label>
          <button type="button" onClick={() => props.verDemo?.(apelido)}>
            Ver demonstração
          </button>
        </section>
      )}
    </main>
  );
}
