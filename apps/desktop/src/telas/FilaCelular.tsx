import { NOME_LOJA } from '@central/contratos';
import { useState } from 'react';
import { Cabecalho } from '../componentes/Cabecalho.tsx';
import { Dialogo } from '../componentes/Dialogo.tsx';
import { EstadoVazio } from '../componentes/EstadoVazio.tsx';
import { QrCode } from '../componentes/QrCode.tsx';
import type { Servicos } from '../servicos/afiliados.ts';
import type { Perfil } from '../servicos/autenticacao.ts';
import type { StoryNoCelular } from '../servicos/celular.ts';
import type { ItemDaFila } from '../servicos/fila.ts';

const hora = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Fila do celular: as ofertas preparadas no PC e o QR code que abre todas no celular. */
export function FilaCelular(props: { perfil: Perfil | undefined; servicos: Servicos; irParaNovaOferta: () => void }) {
  const { perfil, servicos } = props;
  const [itens, setItens] = useState<ItemDaFila[]>(() => (perfil ? servicos.fila.listar(perfil.id) : []));
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [pagina, setPagina] = useState<StoryNoCelular | null>(null);
  const [copiado, setCopiado] = useState<'ok' | 'erro' | null>(null);

  const recarregar = () => perfil && setItens(servicos.fila.listar(perfil.id));

  async function abrirNoCelular() {
    if (!perfil || itens.length === 0) return;
    setEnviando(true);
    setErro(null);
    setCopiado(null);
    try {
      const atuais = servicos.fila.listar(perfil.id);
      setItens(atuais);
      if (atuais.length === 0) throw new Error('As ofertas da fila venceram (a arte fica 24 horas na nuvem). Ponha de novo.');
      setPagina(
        await servicos.celular.enviarFila(atuais.map(({ imagem, nome, arquivo, whatsapp, telegram }) => ({ imagem, nome, arquivo, whatsapp, telegram }))),
      );
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não consegui mandar a fila para o celular.');
    } finally {
      setEnviando(false);
    }
  }

  async function copiarEndereco() {
    if (!pagina) return;
    try {
      await navigator.clipboard.writeText(pagina.endereco);
      setCopiado('ok');
    } catch {
      setCopiado('erro');
    }
  }

  // A página do celular vale até a arte mais antiga vencer.
  const primeiraVence = itens.reduce<string | null>((m, i) => (m === null || i.expiraEm < m ? i.expiraEm : m), null);

  return (
    <div className="pilha">
      <Cabecalho titulo="Fila do celular">
        <button type="button" className="principal" disabled={!perfil || itens.length === 0 || enviando} onClick={() => void abrirNoCelular()}>
          {enviando ? 'Mandando para o celular…' : 'Abrir fila no celular'}
        </button>
      </Cabecalho>
      <p className="apoio">
        Prepare as ofertas no PC com <strong>Pôr na fila do celular</strong> (abas WhatsApp e Telegram). Na hora de postar, abra a fila no celular:
        cada oferta tem a arte, o texto do WhatsApp e o do Telegram, prontos para compartilhar.
      </p>
      {erro && (
        <p className="resultado erro" role="alert">
          {erro}
        </p>
      )}
      <section className="painel lista">
        {itens.length === 0 ? (
          <EstadoVazio
            titulo="A fila está vazia"
            acao={
              <button type="button" className="link" onClick={props.irParaNovaOferta}>
                Criar uma oferta
              </button>
            }
          >
            Na Nova oferta, abas WhatsApp ou Telegram, use “Pôr na fila do celular”.
          </EstadoVazio>
        ) : (
          <>
            {itens.map((i, n) => (
              <div className="item-lista" key={i.id}>
                <div>
                  <h3>
                    {n + 1}. {i.nome}
                  </h3>
                  <small className="apoio">
                    {NOME_LOJA[i.loja]} · na fila desde {hora(i.criadoEm)}
                  </small>
                </div>
                <button
                  type="button"
                  className="link"
                  aria-label={`Tirar ${i.nome} da fila`}
                  onClick={() => {
                    servicos.fila.remover(i.id);
                    recarregar();
                  }}
                >
                  Tirar da fila
                </button>
              </div>
            ))}
            <div className="linha">
              <small className="apoio">
                {itens.length} {itens.length === 1 ? 'oferta' : 'ofertas'}
                {primeiraVence && <> · a arte mais antiga vale até {hora(primeiraVence)}</>}
              </small>
              <button
                type="button"
                className="link"
                onClick={() => {
                  if (!perfil) return;
                  servicos.fila.limpar(perfil.id);
                  recarregar();
                }}
              >
                Esvaziar a fila
              </button>
            </div>
          </>
        )}
      </section>
      <Dialogo
        aberto={!!pagina}
        titulo="Abrir fila no celular"
        aoFechar={() => setPagina(null)}
        acoes={
          <>
            <button type="button" onClick={() => void copiarEndereco()}>
              {copiado === 'ok' ? 'Link copiado' : 'Copiar link'}
            </button>
            <button type="button" className="principal" onClick={() => setPagina(null)}>
              Pronto
            </button>
          </>
        }
      >
        {pagina && (
          <div className="celular">
            <QrCode texto={pagina.endereco} rotulo="QR code da fila no celular" />
            <p>Aponte a câmera do celular para o QR code. Salve a página nos favoritos para abrir de novo mais tarde.</p>
            <textarea
              readOnly
              rows={2}
              className="link-gerado endereco-celular"
              value={pagina.endereco}
              aria-label="Endereço da fila no celular"
              onFocus={(e) => e.target.select()}
            />
            {copiado === 'erro' ? (
              <small className="resultado erro" role="alert">
                Não consegui copiar. Selecione o endereço e use Ctrl+C.
              </small>
            ) : (
              <small>Ofertas que você puser na fila depois disso não entram nesta página: abra a fila de novo para um QR code novo.</small>
            )}
          </div>
        )}
      </Dialogo>
    </div>
  );
}
