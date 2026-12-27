import { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import ErroDados from '../components/ErroDados';
import ListaEmPartes from '../components/ListaEmPartes';
import { padraoBusca, termoBusca } from '../lib/busca';
import { linkAviso, linkEvento } from '../lib/links';
import { todasPaginas } from '../lib/paginacao';
import { supabase } from '../lib/supabase';
import { formatDate, formatDateTime, TYPE_LABEL, type AssignmentType } from './assignmentUtils';

const ROTA_TIPO: Record<AssignmentType, string> = {
  licao_casa: '/licoes',
  trabalho: '/trabalhos',
  prova: '/provas',
};

type Resultado = { id: string; titulo: string; detalhe?: string };
type Grupo = { nome: string; itens: Resultado[] };

async function pesquisar(padrao: string, signal: AbortSignal): Promise<Grupo[]> {
  const agora = new Date().toISOString();
  const [atividades, avisos, eventos, turmas, disciplinas] = await Promise.all([
    todasPaginas((inicio, fim) =>
      supabase
        .from('assignments')
        .select('id, type, title, due_at, classes(name)', { count: 'exact' })
        .eq('status', 'publicada')
        .lte('published_at', agora)
        .regexIMatch('title', padrao)
        .order('due_at', { ascending: false })
        .order('id')
        .range(inicio, fim)
        .abortSignal(signal),
    ),
    todasPaginas((inicio, fim) =>
      supabase
        .from('announcements')
        .select('id, title, published_at', { count: 'exact' })
        .eq('status', 'publicado')
        .lte('published_at', agora)
        .or('expires_at.is.null,expires_at.gt.' + agora)
        .regexIMatch('title', padrao)
        .order('published_at', { ascending: false })
        .order('id')
        .range(inicio, fim)
        .abortSignal(signal),
    ),
    todasPaginas((inicio, fim) =>
      supabase
        .from('events')
        .select('id, title, starts_at, cancelled_at', { count: 'exact' })
        .regexIMatch('title', padrao)
        .order('starts_at', { ascending: false })
        .order('id')
        .range(inicio, fim)
        .abortSignal(signal),
    ),
    todasPaginas((inicio, fim) =>
      supabase
        .from('classes')
        .select('id, name', { count: 'exact' })
        .eq('active', true)
        .regexIMatch('name', padrao)
        .order('name')
        .order('id')
        .range(inicio, fim)
        .abortSignal(signal),
    ),
    todasPaginas((inicio, fim) =>
      supabase
        .from('subjects')
        .select('id, name, class_subjects!inner(class_id)', { count: 'exact' })
        .eq('active', true)
        .regexIMatch('name', padrao)
        .order('name')
        .order('id')
        .range(inicio, fim)
        .abortSignal(signal),
    ),
  ]);

  return [
    {
      nome: 'Atividades',
      itens: atividades.map((a) => {
        const tipo = a.type as AssignmentType;
        const turma = Array.isArray(a.classes) ? a.classes[0] : a.classes;
        return {
          id: ROTA_TIPO[tipo] + '/' + a.id,
          titulo: a.title,
          detalhe: TYPE_LABEL[tipo] + ' · ' + (turma?.name ?? 'Geral') + ' · entrega ' + formatDate(a.due_at),
        };
      }),
    },
    {
      nome: 'Avisos',
      itens: avisos.map((a) => ({
        id: linkAviso(a.id),
        titulo: a.title,
        detalhe: 'Publicado em ' + formatDate(a.published_at),
      })),
    },
    {
      nome: 'Eventos',
      itens: eventos.map((e) => ({
        id: linkEvento(e.id),
        titulo: e.title,
        detalhe: (e.cancelled_at ? 'Cancelado · ' : '') + formatDateTime(e.starts_at),
      })),
    },
    { nome: 'Turmas', itens: turmas.map((t) => ({ id: '/turmas/' + t.id, titulo: t.name })) },
    {
      nome: 'Disciplinas',
      itens: disciplinas.map((d) => ({ id: '/disciplinas?disciplina=' + encodeURIComponent(d.id), titulo: d.name })),
    },
  ];
}

export default function Busca() {
  const [params] = useSearchParams();
  const termo = termoBusca(params.get('q') ?? '');
  const padrao = padraoBusca(termo);
  if (termo.length < 2 || !padrao)
    return (
      <section aria-labelledby="titulo-busca" className="space-y-2">
        <h1 id="titulo-busca" className="text-2xl font-bold">
          Busca
        </h1>
        <p>Digite pelo menos 2 caracteres no campo de busca do topo.</p>
      </section>
    );
  return <Resultados key={termo} termo={termo} padrao={padrao} />;
}

function Resultados({ termo, padrao }: { termo: string; padrao: string }) {
  const { search } = useLocation();
  const [grupos, setGrupos] = useState<Grupo[] | null>(null);
  const [erro, setErro] = useState(false);
  const [tentativa, tentar] = useState(0);

  useEffect(() => {
    const pedido = new AbortController();
    pesquisar(padrao, pedido.signal)
      .then((dados) => {
        if (!pedido.signal.aborted) setGrupos(dados);
      })
      .catch(() => {
        if (!pedido.signal.aborted) setErro(true);
      });
    return () => pedido.abort();
  }, [padrao, tentativa]);

  const total = grupos?.reduce((n, g) => n + g.itens.length, 0) ?? 0;
  return (
    <section aria-labelledby="titulo-busca" className="space-y-6">
      <div>
        <h1 id="titulo-busca" className="text-2xl font-bold">
          Busca
        </h1>
        {!erro && (
          <p role="status" className="text-sm text-slate-600 dark:text-slate-400">
            {!grupos ? 'Buscando…' : total + (total === 1 ? ' resultado' : ' resultados') + ' para “' + termo + '”.'}
          </p>
        )}
      </div>
      {erro && (
        <ErroDados
          mensagem="Não foi possível concluir a busca."
          tentar={() => {
            setErro(false);
            tentar((t) => t + 1);
          }}
        />
      )}
      {grupos && total === 0 && <p>Tente outra palavra ou parte do título.</p>}
      {grupos
        ?.filter((g) => g.itens.length)
        .map(({ nome, itens }) => (
          <section key={nome} aria-label={nome}>
            <h2 className="mb-2 font-semibold">
              {nome} <span className="text-sm text-slate-600 dark:text-slate-400">({itens.length})</span>
            </h2>
            <ListaEmPartes
              itens={itens}
              nome={nome.toLowerCase()}
              campo={nome.toLowerCase()}
              className="grid gap-2 sm:grid-cols-2"
            >
              {(item) => (
                <li key={item.id}>
                  <Link
                    to={item.id}
                    state={{ busca: search, resultado: item.id }}
                    className="block h-full rounded-xl border border-slate-200 bg-white p-3 hover:border-indigo-500 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <span className="block text-sm font-medium">{item.titulo}</span>
                    {item.detalhe && (
                      <span className="mt-1 block text-xs text-slate-600 dark:text-slate-400">{item.detalhe}</span>
                    )}
                  </Link>
                </li>
              )}
            </ListaEmPartes>
          </section>
        ))}
    </section>
  );
}
