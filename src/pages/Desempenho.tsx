import ListaEmPartes from '../components/ListaEmPartes';
import { useFiltros } from '../lib/useFiltros';
import LinkAtividade from '../components/LinkAtividade';
import FiltroAno from '../components/FiltroAno';
import ErroDados from '../components/ErroDados';
import { useAtividades } from './useAtividades';
import { useAgora } from '../lib/useAgora';
import { useMemo } from 'react';
import { useAuth } from '../auth/AuthContext';
import { TYPE_LABEL, dayKey, noAno, statusOf, type AssignmentType } from './assignmentUtils';

const ROTA: Record<AssignmentType, string> = {
  licao_casa: '/licoes',
  trabalho: '/trabalhos',
  prova: '/provas',
};

export default function Desempenho() {
  const { profile } = useAuth();
  const { items, progress, falha, principal } = useAtividades();
  const agora = useAgora();
  const { parametros, alterar, limpar } = useFiltros();
  const ano = parametros.get('ano') ?? dayKey(new Date(agora)).slice(0, 4);
  const materia = parametros.get('materia') ?? 'todas';
  const tipo = parametros.get('tipo') ?? 'todos';

  const filtrados = useMemo(
    () =>
      (items ?? []).filter(
        (i) =>
          noAno(i, ano) &&
          (materia === 'todas' || i.subjects?.name === materia) &&
          (tipo === 'todos' || i.type === tipo),
      ),
    [items, materia, tipo, ano],
  );

  const materias = useMemo(
    () => Array.from(new Set((items ?? []).map((i) => i.subjects?.name).filter(Boolean) as string[])).sort(),
    [items],
  );

  const porMateria = useMemo(() => {
    const mapa: Record<string, { concluidas: number; total: number }> = Object.create(null);
    for (const i of filtrados) {
      const nome = i.subjects?.name ?? 'Sem matéria';
      mapa[nome] ??= { concluidas: 0, total: 0 };
      mapa[nome].total += 1;
      if (progress[i.id]?.personal_status === 'concluida') mapa[nome].concluidas += 1;
    }
    return Object.entries(mapa).sort(([a], [b]) => a.localeCompare(b));
  }, [filtrados, progress]);

  if (falha) return <ErroDados mensagem={falha} />;
  if (!items)
    return (
      <div
        role="status"
        aria-label="Carregando desempenho"
        className="h-48 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800"
      />
    );

  const concluidas = filtrados.filter(
    (i) => statusOf(i.due_at, progress[i.id]?.personal_status, agora) === 'concluida',
  );
  const atrasadas = filtrados.filter((i) => statusOf(i.due_at, progress[i.id]?.personal_status, agora) === 'atrasada');
  const pendentes = filtrados.filter((i) => statusOf(i.due_at, progress[i.id]?.personal_status, agora) === 'pendente');
  const percentual = filtrados.length ? Math.round((concluidas.length / filtrados.length) * 100) : null;

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Meu Desempenho</h1>
        <p className="mt-1 text-slate-600 dark:text-slate-400">
          Acompanhe sua evolução e descubra como melhorar cada dia mais.
        </p>
        <p className="mt-2 text-sm text-slate-500">
          {profile?.display_name}
          {principal && ' · ' + principal.name}
        </p>
      </header>

      <section aria-label="Filtros" className="grid gap-3 sm:flex sm:flex-wrap sm:items-end">
        <FiltroAno itens={items} ano={ano} onChange={(v) => alterar('ano', v)} />
        <label className="text-sm">
          <span className="mb-1 block font-medium text-slate-600 dark:text-slate-400">Matéria</span>
          <select
            value={materia}
            onChange={(e) => alterar('materia', e.target.value)}
            className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 sm:w-auto dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="todas">Todas</option>
            {materias.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium text-slate-600 dark:text-slate-400">Tipo</span>
          <select
            aria-label="Tipo"
            value={tipo}
            onChange={(e) => alterar('tipo', e.target.value)}
            className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 sm:w-auto dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="todos">Todos</option>
            {(Object.keys(TYPE_LABEL) as AssignmentType[]).map((t) => (
              <option key={t} value={t}>
                {TYPE_LABEL[t]}
              </option>
            ))}
          </select>
        </label>
      </section>

      <section aria-label="Resumo" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Cartao
          titulo="Conclusão"
          valor={percentual === null ? 'Sem atividades' : `${percentual}%`}
          detalhe={`${concluidas.length} de ${filtrados.length} ${filtrados.length === 1 ? 'atividade concluída' : 'atividades concluídas'}`}
        />
        <Cartao titulo="Pendentes" valor={String(pendentes.length)} detalhe="Ainda dentro do prazo" />
        <Cartao titulo="Atrasadas" valor={String(atrasadas.length)} detalhe="Passaram do prazo sem conclusão" />
        <Cartao titulo="Total" valor={String(filtrados.length)} detalhe="Atividades publicadas" />
      </section>

      <section aria-label="O que posso melhorar" className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">O que posso melhorar?</h2>
        <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
          {atrasadas.length > 0 && (
            <li>Você tem {atrasadas.length} atividade(s) atrasada(s). Comece pela mais antiga.</li>
          )}
          {pendentes.length > 0 && <li>Você ainda tem {pendentes.length} atividade(s) pendente(s) dentro do prazo.</li>}
          {filtrados.length > 0 && atrasadas.length === 0 && pendentes.length === 0 && (
            <li>Parabéns, nenhuma atividade pendente ou atrasada neste filtro.</li>
          )}
          {filtrados.length === 0 && (
            <li>Continue registrando e realizando suas atividades para receber recomendações.</li>
          )}
        </ul>
      </section>

      <section aria-label="Gráfico de conclusão" className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Conclusão das atividades</h2>
        {filtrados.length === 0 ? (
          <p className="text-sm text-slate-600 dark:text-slate-400">
            O gráfico aparecerá quando houver atividades publicadas.
          </p>
        ) : (
          <ul
            className="space-y-2"
            aria-label={`Concluídas ${concluidas.length}, pendentes ${pendentes.length}, atrasadas ${atrasadas.length}`}
          >
            {[
              { rotulo: 'Concluídas', valor: concluidas.length, cor: 'bg-emerald-600' },
              { rotulo: 'Pendentes', valor: pendentes.length, cor: 'bg-amber-500' },
              { rotulo: 'Atrasadas', valor: atrasadas.length, cor: 'bg-rose-600' },
            ].map((b) => (
              <li key={b.rotulo} className="flex items-center gap-3 text-sm">
                <span className="w-24 text-slate-700 dark:text-slate-300">{b.rotulo}</span>
                <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                  <div
                    className={`h-3 ${b.cor}`}
                    style={{ width: `${filtrados.length ? (b.valor / filtrados.length) * 100 : 0}%` }}
                  />
                </div>
                <span className="w-8 text-right font-semibold text-slate-900 dark:text-white">{b.valor}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Desempenho por matéria" className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Desempenho por matéria</h2>
        {porMateria.length === 0 ? (
          <p className="text-sm text-slate-600 dark:text-slate-400">Nenhuma matéria com atividades publicadas.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {porMateria.map(([nome, t]) => (
              <li
                key={nome}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <p className="font-semibold text-slate-900 dark:text-white">{nome}</p>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  {t.concluidas} de {t.total} concluídas
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="Atividades do período" className="space-y-3">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Atividades</h2>
        {filtrados.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600 dark:border-slate-700 dark:text-slate-400">
            Nenhuma atividade com esses filtros.{' '}
            <button type="button" className="underline" onClick={() => limpar({ ano: '' })}>
              Mostrar todos os anos e matérias
            </button>
          </p>
        ) : (
          <ListaEmPartes itens={filtrados} nome="atividades" className="space-y-2">
            {(i) => {
              const estado = statusOf(i.due_at, progress[i.id]?.personal_status);
              const rotulo = estado === 'concluida' ? 'Concluída' : estado === 'atrasada' ? 'Atrasada' : 'Pendente';
              return (
                <li
                  key={i.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div>
                    <p className="font-medium text-slate-900 dark:text-white">{i.title}</p>
                    <p className="text-sm text-slate-600 dark:text-slate-400">
                      {TYPE_LABEL[i.type]} · {i.subjects?.name}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-300">
                      {rotulo}
                    </span>
                    <LinkAtividade
                      to={`${ROTA[i.type]}/${i.id}`}
                      className="inline-flex min-h-11 items-center text-sm font-semibold text-indigo-700 underline dark:text-indigo-300"
                    >
                      Abrir
                    </LinkAtividade>
                  </div>
                </li>
              );
            }}
          </ListaEmPartes>
        )}
      </section>
    </div>
  );
}

function Cartao({ titulo, valor, detalhe }: { titulo: string; valor: string; detalhe: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <p className="text-sm text-slate-600 dark:text-slate-400">{titulo}</p>
      <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{valor}</p>
      <p className="mt-1 text-xs text-slate-500">{detalhe}</p>
    </div>
  );
}
