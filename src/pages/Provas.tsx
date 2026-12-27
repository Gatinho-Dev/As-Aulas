import ListaEmPartes from '../components/ListaEmPartes';
import { useFiltros } from '../lib/useFiltros';
import LinkAtividade from '../components/LinkAtividade';
import { useAgora } from '../lib/useAgora';
import FiltroAno from '../components/FiltroAno';
import ErroDados from '../components/ErroDados';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTurmaPrincipal } from '../lib/useTurmaPrincipal';
import AutorConteudo from '../components/AutorConteudo';
import ProfessorResponsavel from '../components/ProfessorResponsavel';
import {
  addDays,
  noAno,
  dayKey,
  diffDays,
  formatDateTime,
  loadAssignments,
  type AssignmentRow,
} from './assignmentUtils';

type Periodo = 'todas' | 'semana' | 'mes' | 'futuras' | 'historico';

const PERIODOS: { value: Periodo; label: string }[] = [
  { value: 'futuras', label: 'Próximas' },
  { value: 'semana', label: 'Esta semana' },
  { value: 'mes', label: 'Este mês' },
  { value: 'historico', label: 'Histórico' },
  { value: 'todas', label: 'Todas' },
];

export default function Provas() {
  const [items, setItems] = useState<AssignmentRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { parametros, alterar, limpar } = useFiltros();
  const { principalId, principal, minhasTurmas, carregando, erro: erroTurma } = useTurmaPrincipal();
  const turma = parametros.get('turma') ?? principalId ?? '';
  const disciplina = parametros.get('disciplina') ?? '';
  const agora = useAgora();
  const ano = parametros.get('ano') ?? '';
  const anoAtual = dayKey(new Date(agora)).slice(0, 4);
  const periodo =
    PERIODOS.find((p) => p.value === parametros.get('periodo'))?.value ??
    (ano && ano < anoAtual ? 'historico' : 'futuras');

  function mudarAno(valor: string) {
    const novos = Object.fromEntries(parametros);
    novos.ano = valor;
    if (valor && valor < anoAtual && periodo !== 'todas') novos.periodo = 'historico';
    if (valor && valor > anoAtual && periodo !== 'todas') novos.periodo = 'futuras';
    if (ano && ano < anoAtual && (!valor || valor === anoAtual) && periodo === 'historico') novos.periodo = 'futuras';
    limpar(novos);
  }

  useEffect(() => {
    loadAssignments('prova')
      .then(setItems)
      .catch(() => {
        setError('Não foi possível carregar as provas. Verifique sua conexão e tente novamente.');
        setItems([]);
      });
  }, []);

  const turmas = useMemo(() => {
    const mapa = new Map(
      uniq(
        items ?? [],
        (i) => i.class_id,
        (i) => i.classes?.name,
      ),
    );
    for (const t of minhasTurmas ?? []) mapa.set(t.class_id, t.name);
    return [...mapa.entries()];
  }, [items, minhasTurmas]);
  const disciplinas = useMemo(
    () =>
      uniq(
        items ?? [],
        (i) => i.subject_id,
        (i) => i.subjects?.name,
      ),
    [items],
  );

  const filtradas = useMemo(() => {
    const hoje = dayKey(new Date(agora));
    const semanaIni = semanaInicio(hoje);
    const semanaFim = addDays(semanaIni, 6);
    const mesPrefixo = hoje.slice(0, 7);

    return (items ?? [])
      .filter((i) => noAno(i, ano) && (!turma || i.class_id === turma))
      .filter((i) => !disciplina || i.subject_id === disciplina)
      .filter((i) => {
        const dia = dayKey(i.due_at);
        const futura = new Date(i.due_at).getTime() >= agora;
        switch (periodo) {
          case 'futuras':
            return futura;
          case 'semana':
            return dia >= semanaIni && dia <= semanaFim;
          case 'mes':
            return dia.slice(0, 7) === mesPrefixo;
          case 'historico':
            return !futura;
          default:
            return true;
        }
      })
      .sort((a, b) => (periodo === 'historico' ? -1 : 1) * (Date.parse(a.due_at) - Date.parse(b.due_at)));
  }, [items, turma, disciplina, periodo, ano, agora]);

  const proxima = filtradas.find((i) => Date.parse(i.due_at) >= agora);

  if (erroTurma || error) return <ErroDados mensagem={erroTurma || error!} />;
  if (carregando || items === null) {
    return (
      <div className="space-y-3" role="status" aria-label="Carregando provas">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-20 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
        ))}
      </div>
    );
  }

  return (
    <section aria-labelledby="titulo-provas" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 id="titulo-provas" className="text-2xl font-bold">
          Provas e avaliações
        </h1>
      </div>

      {periodo !== 'historico' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          {proxima ? (
            <>
              <p className="text-sm text-slate-600 dark:text-slate-400">Próxima prova</p>
              <LinkAtividade to={`/provas/${proxima.id}`} className="mt-1 block text-lg font-semibold hover:underline">
                {proxima.title}
              </LinkAtividade>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {proxima.subjects?.name} · {proxima.classes?.name} · {formatDateTime(proxima.due_at)}
              </p>
              <p className="mt-3 text-3xl font-bold text-indigo-800 dark:text-indigo-300">
                {contagem(diffDays(dayKey(new Date()), dayKey(proxima.due_at)))}
              </p>
            </>
          ) : (
            <p className="font-medium">Nenhuma prova próxima com esses filtros.</p>
          )}
        </div>
      )}

      {principal && turma === principalId && (
        <p className="text-sm text-slate-600 dark:text-slate-400" role="status">
          Mostrando a turma principal <strong>{principal.name}</strong>. Para ver outra, troque o filtro ou{' '}
          <Link to="/turmas" className="font-medium text-indigo-800 hover:underline dark:text-indigo-300">
            troque a turma principal
          </Link>
          .
        </p>
      )}

      <div className="flex flex-wrap items-end gap-3">
        <FiltroAno itens={items} ano={ano} onChange={mudarAno} />
        <label className="text-sm">
          <span className="mb-1 block font-medium">Filtrar por turma</span>
          <select
            value={turma}
            onChange={(e) => alterar('turma', e.target.value)}
            className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="">Todas as minhas turmas</option>
            {turmas.map(([id, nome]) => (
              <option key={id} value={id}>
                {nome}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Filtrar por disciplina</span>
          <select
            value={disciplina}
            onChange={(e) => alterar('disciplina', e.target.value)}
            className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="">Todas as disciplinas</option>
            {disciplinas.map(([id, nome]) => (
              <option key={id} value={id}>
                {nome}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium">Filtrar por período</span>
          <select
            value={periodo}
            onChange={(e) => alterar('periodo', e.target.value)}
            className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
          >
            {PERIODOS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {filtradas.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">
          <p className="font-medium">Nenhuma prova neste período.</p>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            <button type="button" className="min-h-11 underline" onClick={() => limpar({ periodo: 'todas' })}>
              Ver todas as provas da turma principal
            </button>
          </p>
        </div>
      ) : (
        <ListaEmPartes itens={filtradas} nome="provas" className="space-y-3">
          {(p) => (
            <li
              key={p.id}
              className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
            >
              <LinkAtividade
                to={`/provas/${p.id}`}
                className="font-semibold text-indigo-800 hover:underline dark:text-indigo-300"
              >
                {p.title}
              </LinkAtividade>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                <span
                  className="inline-block size-2.5 rounded-full align-middle"
                  style={{ backgroundColor: p.subjects?.color }}
                  aria-hidden="true"
                />{' '}
                {p.subjects?.name} · {p.classes?.name} · {formatDateTime(p.due_at)}
              </p>
              <ProfessorResponsavel nome={p.professor} className="mt-2" />
              <AutorConteudo autor={p.autor} className="mt-0.5" />
            </li>
          )}
        </ListaEmPartes>
      )}
    </section>
  );
}

function semanaInicio(hoje: string): string {
  const dia = new Date(`${hoje}T12:00:00Z`).getUTCDay();
  return addDays(hoje, -((dia + 6) % 7));
}

function contagem(dias: number): string {
  if (dias === 0) return 'É hoje!';
  if (dias === 1) return 'Falta 1 dia';
  return `Faltam ${dias} dias`;
}

function uniq(
  items: AssignmentRow[],
  id: (i: AssignmentRow) => string | undefined,
  nome: (i: AssignmentRow) => string | undefined,
): [string, string][] {
  const mapa = new Map<string, string>();
  for (const i of items) {
    const k = id(i);
    const n = nome(i);
    if (k && n) mapa.set(k, n);
  }
  return [...mapa.entries()];
}
