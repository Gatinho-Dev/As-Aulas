import { useMemo, useState, type ReactNode } from 'react';

const POR_PAGINA = 12;

type Publicacao = { id: string; title: string; status: string };
function textoComparavel(valor: string) {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('pt-BR')
    .trim();
}

export default function HistoricoPublicacoes<T extends Publicacao>({
  itens,
  tipo,
  children,
}: {
  itens: T[];
  tipo: 'atividades' | 'avisos';
  children: (item: T) => ReactNode;
}) {
  const [busca, setBusca] = useState('');
  const [estado, setEstado] = useState('');
  const [limite, setLimite] = useState(POR_PAGINA);
  const termo = textoComparavel(busca);
  const resultados = useMemo(
    () =>
      itens.filter(
        (item) => (!estado || item.status === estado) && (!termo || textoComparavel(item.title).includes(termo)),
      ),
    [itens, estado, termo],
  );
  const atividades = tipo === 'atividades';
  const campo =
    'min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900';
  return (
    <>
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_10rem]">
        <input
          type="search"
          className={campo}
          aria-label={'Buscar ' + tipo + ' pelo título'}
          placeholder="Buscar pelo título"
          value={busca}
          onChange={(e) => {
            setBusca(e.target.value);
            setLimite(POR_PAGINA);
          }}
        />
        <select
          className={campo}
          aria-label="Situação da publicação"
          value={estado}
          onChange={(e) => {
            setEstado(e.target.value);
            setLimite(POR_PAGINA);
          }}
        >
          <option value="">Todos os estados</option>
          <option value={atividades ? 'publicada' : 'publicado'}>{atividades ? 'Publicadas' : 'Publicados'}</option>
          {atividades && <option value="rascunho">Rascunhos</option>}
          <option value={atividades ? 'arquivada' : 'arquivado'}>{atividades ? 'Arquivadas' : 'Arquivados'}</option>
        </select>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-4 text-sm">
        <span role="status" className="text-slate-600 dark:text-slate-300">
          {resultados.length
            ? 'Exibindo ' + Math.min(limite, resultados.length) + ' de ' + resultados.length
            : 'Nenhum resultado.'}
        </span>
        {(busca || estado) && (
          <button
            type="button"
            className="min-h-11 underline"
            onClick={() => {
              setBusca('');
              setEstado('');
              setLimite(POR_PAGINA);
            }}
          >
            Limpar filtros
          </button>
        )}
      </div>
      <ul className="space-y-2">{resultados.slice(0, limite).map(children)}</ul>
      {resultados.length > limite && (
        <button
          type="button"
          className="min-h-11 w-full rounded-xl border border-slate-300 text-sm font-semibold hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          onClick={() => setLimite((v) => v + POR_PAGINA)}
        >
          Mostrar mais {tipo}
        </button>
      )}
    </>
  );
}
