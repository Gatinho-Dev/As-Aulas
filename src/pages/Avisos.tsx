import { textoComparavel } from '../lib/busca';
import ListaEmPartes from '../components/ListaEmPartes';
import { linkWeb } from '../lib/links';
import { carregarAvisos, type Aviso } from '../lib/avisos';
import { useFiltros } from '../lib/useFiltros';
import ErroDados from '../components/ErroDados';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTurmaPrincipal } from '../lib/useTurmaPrincipal';
import AutorConteudo from '../components/AutorConteudo';
import { avisoDaTurma, formatDateTime } from './assignmentUtils';

const CATEGORIAS: Record<string, string> = {
  geral: 'Geral',
  tarefa: 'Tarefa',
  prova: 'Prova',
  trabalho: 'Trabalho',
  evento: 'Evento',
  alteracao_horario: 'Alteração de horário',
  comunicado_importante: 'Comunicado importante',
};

export default function Avisos() {
  const { parametros: params, alterar } = useFiltros();
  const alvo = params.get('aviso');
  const [avisos, setAvisos] = useState<Aviso[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busca, setBusca] = useState('');
  const categoria = params.get('categoria') ?? '';
  const escolhaTurma = params.get('turma');
  const { principalId, principal, minhasTurmas, carregando, erro: erroTurma } = useTurmaPrincipal();
  const turma = escolhaTurma ?? principalId ?? '';

  useEffect(() => {
    let ativo = true;
    setAvisos(null);
    setError(null);
    carregarAvisos(alvo)
      .then((lista) => {
        if (ativo) setAvisos(lista);
      })
      .catch(() => {
        if (ativo) setError('Não foi possível carregar os avisos. Verifique sua conexão e tente novamente.');
      });
    return () => {
      ativo = false;
    };
  }, [alvo]);

  const turmas = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const t of minhasTurmas ?? []) mapa.set(t.class_id, t.name);
    for (const a of avisos ?? [])
      for (const t of a.announcement_targets) if (t.classes) mapa.set(t.class_id, t.classes.name);
    return [...mapa.entries()];
  }, [minhasTurmas, avisos]);

  const filtrados = useMemo(() => {
    const termo = textoComparavel(busca);
    return (avisos ?? []).filter((a) => {
      if (alvo) return a.id === alvo;
      if (categoria && a.category !== categoria) return false;
      if (!avisoDaTurma(a, turma)) return false;
      if (termo && !textoComparavel(`${a.title} ${a.body}`).includes(termo)) return false;
      return true;
    });
  }, [avisos, busca, categoria, turma, alvo]);

  if (erroTurma || error) return <ErroDados mensagem={erroTurma || error!} />;
  if (carregando || avisos === null) {
    return (
      <div className="space-y-3" role="status" aria-label="Carregando avisos">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
        ))}
      </div>
    );
  }

  return (
    <section aria-labelledby="titulo-avisos" className="space-y-6">
      <h1 id="titulo-avisos" className="text-2xl font-bold">
        Mural de avisos
      </h1>
      {alvo ? (
        <Link
          to="/avisos"
          className="inline-block text-sm font-semibold text-indigo-800 underline dark:text-indigo-300"
        >
          ← Voltar ao mural de avisos
        </Link>
      ) : (
        <>
          {principal && turma === principalId && (
            <p className="text-sm text-slate-600 dark:text-slate-400" role="status">
              Mostrando a turma principal <strong>{principal.name}</strong>. Para ver outra, troque o filtro ou{' '}
              <Link to="/turmas" className="font-medium text-indigo-800 hover:underline dark:text-indigo-300">
                troque a turma principal
              </Link>
              .
            </p>
          )}

          <div className="flex flex-wrap gap-3">
            <label className="min-w-[12rem] flex-1 text-sm">
              <span className="sr-only">Pesquisar avisos</span>
              <input
                type="search"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Pesquisar avisos"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </label>
            <label className="text-sm">
              <span className="sr-only">Filtrar por categoria</span>
              <select
                value={categoria}
                onChange={(e) => alterar('categoria', e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="">Todas as categorias</option>
                {Object.entries(CATEGORIAS).map(([v, label]) => (
                  <option key={v} value={v}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="sr-only">Filtrar por turma</span>
              <select
                value={turma}
                onChange={(e) => alterar('turma', e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="">Todas as minhas turmas</option>
                {turmas.map(([id, nome]) => (
                  <option key={id} value={id}>
                    {nome}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </>
      )}
      {filtrados.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 p-10 text-center dark:border-slate-700">
          <p className="font-medium">
            {alvo
              ? 'Este aviso expirou ou não está disponível para a sua conta.'
              : avisos.length === 0
                ? 'Ainda não há avisos publicados.'
                : 'Nenhum aviso encontrado com esses filtros.'}
          </p>
        </div>
      ) : (
        <ListaEmPartes itens={filtrados} nome="avisos" className="space-y-3">
          {(a) => {
            const destaque = a.importance !== 'normal';
            return (
              <li
                key={a.id}
                className={`rounded-xl border bg-white p-4 dark:bg-slate-900 ${
                  a.importance === 'urgente'
                    ? 'border-red-300 dark:border-red-800'
                    : a.importance === 'importante'
                      ? 'border-amber-300 dark:border-amber-800'
                      : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium dark:bg-slate-800">
                    {CATEGORIAS[a.category] ?? a.category}
                  </span>
                  {destaque && (
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-200">
                      {a.importance === 'urgente' ? 'Urgente' : 'Importante'}
                    </span>
                  )}
                  <span className="text-slate-500">{formatDateTime(a.published_at)}</span>
                </div>
                <h2 className="mt-2 font-semibold">{a.title}</h2>
                <p className="mt-1 whitespace-pre-line text-sm text-slate-700 dark:text-slate-300">{a.body}</p>
                <AutorConteudo autor={a.autor} className="mt-2" />
                <p className="mt-2 text-xs text-slate-500">
                  {a.is_global
                    ? 'Para toda a escola'
                    : `Turmas: ${a.announcement_targets
                        .map((t) => t.classes?.name)
                        .filter(Boolean)
                        .join(', ')}`}
                </p>
                {linkWeb(a.link_url) && (
                  <a
                    href={a.link_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-block text-sm font-medium text-indigo-800 hover:underline dark:text-indigo-300"
                  >
                    Abrir link relacionado
                  </a>
                )}
              </li>
            );
          }}
        </ListaEmPartes>
      )}
    </section>
  );
}
