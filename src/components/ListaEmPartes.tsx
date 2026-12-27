import { useLocation } from 'react-router-dom';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useFiltros } from '../lib/useFiltros';

const TAMANHO = 30;

// Filtrar e contar continuam usando todos os registros. Só os cartões visíveis entram no DOM.
// O número de itens abertos acompanha os filtros quando se volta da página de detalhes.
export default function ListaEmPartes<T extends { id: string }>({
  itens,
  nome,
  className,
  campo = 'mostrar',
  children,
}: {
  itens: T[];
  nome: string;
  className: string;
  campo?: string;
  children: (item: T) => ReactNode;
}) {
  const { parametros, alterar } = useFiltros();
  const solicitado = Number(parametros.get(campo));
  const limite = Number.isSafeInteger(solicitado) && solicitado > TAMANHO ? solicitado : TAMANHO;
  const { state, key } = useLocation();
  const ultimoRetorno = useRef<string | null>(null);
  const lista = useRef<HTMLUListElement>(null);
  const proximo = useRef<number | null>(null);
  useLayoutEffect(() => {
    const retorno = state?.voltarItem ?? state?.voltarAtividade;
    const expandindo = proximo.current !== null;
    if (!expandindo && (!retorno || ultimoRetorno.current === key)) return;
    const posicao = proximo.current ?? itens.findIndex((i) => i.id === retorno);
    proximo.current = null;
    ultimoRetorno.current = key;
    const novo = lista.current?.children[posicao] as HTMLElement | undefined;
    if (!novo) return;
    novo.tabIndex = -1;
    novo.focus({ preventScroll: true });
    novo.scrollIntoView({ block: expandindo ? 'nearest' : 'center', behavior: 'instant' });
  }, [limite, itens, state, key]);
  return (
    <>
      <ul ref={lista} className={className}>
        {itens.slice(0, limite).map(children)}
      </ul>
      {itens.length > TAMANHO && (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm">
          <span role="status" className="text-slate-600 dark:text-slate-300">
            Exibindo {Math.min(limite, itens.length)} de {itens.length}
          </span>
          {itens.length > limite && (
            <button
              type="button"
              className="min-h-11 rounded-xl border border-slate-300 px-4 font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              onClick={() => {
                proximo.current = limite;
                alterar(campo, String(limite + TAMANHO));
              }}
            >
              Mostrar mais {nome}
            </button>
          )}
        </div>
      )}
    </>
  );
}
