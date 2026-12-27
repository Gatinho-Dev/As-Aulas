import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CalendarDays, MapPin } from 'lucide-react';
import { Link } from 'react-router-dom';
import ErroDados from '../components/ErroDados';
import { linkEvento, linkWeb } from '../lib/links';
import { todasPaginas } from '../lib/paginacao';
import { supabase } from '../lib/supabase';
import { formatDateTime, prazoISO, prazoLocal } from './assignmentUtils';
import { inputClass } from './Login';

const categorias = {
  evento: 'Evento',
  reuniao: 'Reunião',
  data_comemorativa: 'Data comemorativa',
  outro: 'Outro',
};
type Sala = { id: string; name: string };
type Evento = {
  id: string;
  title: string;
  description: string | null;
  category: keyof typeof categorias;
  class_id: string | null;
  starts_at: string;
  ends_at: string | null;
  cancelled_at: string | null;
  location: string | null;
  link_url: string | null;
  updated_at: string;
};
const colunas =
  'id, title, category, description, class_id, starts_at, ends_at, location, link_url, updated_at, cancelled_at';
const botao =
  'min-h-11 rounded-lg border border-slate-300 px-3 text-sm font-medium hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:hover:bg-slate-800';
const ordenar = (a: Evento, b: Evento) => Date.parse(a.starts_at) - Date.parse(b.starts_at);

export default function EventosAdmin({ autorId }: { autorId: string }) {
  const [salas, setSalas] = useState<Sala[]>([]);
  const [lista, setLista] = useState<Evento[] | null>(null);
  const [falha, setFalha] = useState(false);
  const [edicao, setEdicao] = useState<Evento | null>(null);
  const [filtro, setFiltro] = useState('futuros');
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const [sucesso, setSucesso] = useState('');
  const formulario = useRef<HTMLFormElement>(null);
  const titulo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let ativo = true;
    Promise.all([
      supabase.from('classes').select('id, name').eq('active', true).order('name'),
      todasPaginas((inicio, fim) =>
        supabase.from('events').select(colunas, { count: 'exact' }).order('starts_at').order('id').range(inicio, fim),
      ),
    ])
      .then(([turmas, dados]) => {
        if (!ativo) return;
        if (turmas.error) throw turmas.error;
        setSalas(turmas.data);
        setLista(dados as Evento[]);
      })
      .catch(() => {
        if (ativo) setFalha(true);
      });
    return () => {
      ativo = false;
    };
  }, []);

  function editar(item: Evento | null) {
    setEdicao(item);
    setErro('');
    setSucesso('');
    requestAnimationFrame(() => titulo.current?.focus());
  }

  function atualizar(item: Evento) {
    setLista((atual) => [...(atual ?? []).filter((e) => e.id !== item.id), item].sort(ordenar));
    window.dispatchEvent(new Event('notificacoes-atualizadas'));
  }

  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (ocupado) return;
    const form = new FormData(e.currentTarget);
    const campo = (nome: string) => String(form.get(nome) ?? '').trim();
    const inicio = prazoISO(campo('inicio'));
    const fim = prazoISO(campo('fim'));
    setSucesso('');
    if (!campo('titulo')) return setErro('Informe o nome do evento.');
    if (!inicio || Date.parse(inicio) <= Date.now()) return setErro('Escolha uma data e hora futuras para o início.');
    if (campo('fim') && (!fim || fim <= inicio)) return setErro('O término deve ser posterior ao início.');
    if (campo('link') && !linkWeb(campo('link'))) return setErro('Use um endereço que comece com https:// ou http://.');
    const destino = campo('turma');
    if (!edicao && destino !== 'geral' && !salas.some((s) => s.id === destino)) return setErro('Escolha o público.');
    const valores = {
      title: campo('titulo'),
      description: campo('descricao') || null,
      category: campo('categoria'),
      starts_at: inicio,
      ends_at: fim,
      location: campo('local') || null,
      link_url: campo('link') || null,
    };
    setErro('');
    setOcupado(true);
    const tabela = supabase.from('events');
    const consulta = edicao
      ? tabela.update(valores).eq('id', edicao.id).eq('updated_at', edicao.updated_at)
      : tabela.insert({ ...valores, class_id: destino === 'geral' ? null : destino, created_by: autorId });
    const { data, error } = await consulta.select(colunas).single();
    setOcupado(false);
    if (error || !data)
      return setErro('Não foi possível salvar. Confira a conexão e se outra pessoa já editou o evento.');
    atualizar(data as Evento);
    setSucesso(edicao ? 'Evento atualizado.' : 'Evento publicado no calendário.');
    formulario.current?.reset();
    setEdicao(null);
    setFiltro('futuros');
  }

  async function alterarSituacao(item: Evento) {
    const acao = item.cancelled_at ? 'Reativar' : 'Cancelar';
    if (ocupado || !window.confirm(acao + ' “' + item.title + '”? Os participantes serão avisados.')) return;
    setErro('');
    setSucesso('');
    setOcupado(true);
    const { data, error } = await supabase
      .from('events')
      .update({ cancelled_at: item.cancelled_at ? null : new Date().toISOString() })
      .eq('id', item.id)
      .eq('updated_at', item.updated_at)
      .select(colunas)
      .single();
    setOcupado(false);
    if (error || !data) return setErro('Não foi possível atualizar o evento. Recarregue a página e tente novamente.');
    atualizar(data as Evento);
    setSucesso(
      item.cancelled_at ? 'Evento reativado.' : 'Evento cancelado. Você pode reativá-lo na lista de cancelados.',
    );
  }

  if (falha) return <ErroDados mensagem="Não foi possível carregar os eventos e as turmas." />;
  if (!lista) return <p role="status">Carregando eventos…</p>;
  const visiveis = lista.filter((e) => {
    if (filtro === 'cancelados') return !!e.cancelled_at;
    if (filtro === 'todos') return true;
    return !e.cancelled_at && Date.parse(e.ends_at ?? e.starts_at) >= Date.now();
  });
  const destino = (id: string | null) =>
    id ? (salas.find((s) => s.id === id)?.name ?? 'Turma inativa') : 'Toda a escola';

  return (
    <section className="space-y-4">
      <header>
        <h2 className="text-lg font-bold">Eventos da escola</h2>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Publicações e alterações geram notificações internas para o público escolhido.
        </p>
      </header>
      {sucesso && (
        <p role="status" className="rounded-lg bg-emerald-100 p-3 text-sm text-emerald-900">
          {sucesso}
        </p>
      )}
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <form
          ref={formulario}
          key={edicao?.id ?? 'novo'}
          onSubmit={salvar}
          className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900"
        >
          <fieldset className="min-w-0 space-y-3 text-sm font-medium [&_label]:block" disabled={ocupado}>
            <legend className="mb-3 text-base font-semibold">{edicao ? 'Editar evento' : 'Novo evento'}</legend>
            <label>
              Nome do evento
              <input
                name="titulo"
                ref={titulo}
                className={inputClass}
                maxLength={150}
                required
                defaultValue={edicao?.title}
              />
            </label>
            <label>
              Público
              <select
                name="turma"
                className={inputClass}
                required
                defaultValue={edicao ? (edicao.class_id ?? 'geral') : ''}
                disabled={!!edicao}
              >
                <option value="">Selecione quem participa</option>
                <option value="geral">Toda a escola</option>
                {edicao?.class_id && !salas.some((s) => s.id === edicao.class_id) && (
                  <option value={edicao.class_id}>Turma inativa</option>
                )}
                {salas.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Categoria
              <select name="categoria" className={inputClass} defaultValue={edicao?.category ?? 'evento'}>
                {Object.entries(categorias).map(([v, nome]) => (
                  <option value={v} key={v}>
                    {nome}
                  </option>
                ))}
              </select>
            </label>
            <p className="text-xs text-slate-600 dark:text-slate-400">Use o horário de Brasília.</p>
            <label>
              Início
              <input
                name="inicio"
                type="datetime-local"
                className={inputClass}
                required
                defaultValue={(edicao && prazoLocal(edicao.starts_at)) || ''}
              />
            </label>
            <label>
              Término (opcional)
              <input
                name="fim"
                type="datetime-local"
                className={inputClass}
                defaultValue={edicao?.ends_at ? prazoLocal(edicao.ends_at) : ''}
              />
            </label>
            <label>
              Local (opcional)
              <input name="local" maxLength={150} className={inputClass} defaultValue={edicao?.location ?? ''} />
            </label>
            <label>
              Descrição (opcional)
              <textarea
                name="descricao"
                maxLength={5000}
                className={inputClass}
                defaultValue={edicao?.description ?? ''}
              />
            </label>
            <label>
              Link (opcional)
              <input
                type="url"
                name="link"
                className={inputClass}
                placeholder="https://"
                defaultValue={edicao?.link_url ?? ''}
              />
            </label>
            {erro && (
              <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">
                {erro}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className="min-h-11 rounded-lg bg-indigo-700 px-4 font-semibold text-white disabled:opacity-50"
              >
                {ocupado ? 'Salvando…' : edicao ? 'Salvar alterações' : 'Publicar evento'}
              </button>
              {edicao && (
                <button type="button" className={botao} onClick={() => editar(null)}>
                  Cancelar edição
                </button>
              )}
            </div>
          </fieldset>
        </form>
        <div className="min-w-0 space-y-3">
          <label className="block text-sm font-medium">
            Exibir eventos
            <select className={inputClass} value={filtro} onChange={(e) => setFiltro(e.target.value)}>
              <option value="futuros">Próximos e em andamento</option>
              <option value="cancelados">Cancelados</option>
              <option value="todos">Todos os eventos</option>
            </select>
          </label>
          {!visiveis.length && (
            <p className="rounded-xl border border-dashed p-5 text-sm">Nenhum evento neste filtro.</p>
          )}
          <ul className="space-y-3">
            {visiveis.map((item) => (
              <li
                key={item.id}
                className="space-y-2 rounded-xl border border-slate-200 bg-white p-4 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                <p>
                  {destino(item.class_id)} · {categorias[item.category]}
                  {item.cancelled_at ? ' · Cancelado' : ''}
                </p>
                <Link
                  to={linkEvento(item.id)}
                  className="block text-base font-semibold text-indigo-800 hover:underline dark:text-indigo-300"
                >
                  {item.title}
                </Link>
                <p className="flex items-center gap-2">
                  <CalendarDays aria-hidden className="size-4" />
                  {formatDateTime(item.starts_at)}
                </p>
                {item.location && (
                  <p className="flex items-center gap-2">
                    <MapPin aria-hidden className="size-4" />
                    {item.location}
                  </p>
                )}
                {Date.parse(item.starts_at) > Date.now() && (
                  <div className="flex flex-wrap gap-2">
                    {!item.cancelled_at && (
                      <button
                        type="button"
                        className={botao}
                        disabled={ocupado || !!edicao}
                        onClick={() => editar(item)}
                      >
                        Editar
                      </button>
                    )}
                    <button
                      type="button"
                      className={botao}
                      disabled={ocupado || !!edicao}
                      onClick={() => void alterarSituacao(item)}
                    >
                      {item.cancelled_at ? 'Reativar evento' : 'Cancelar evento'}
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
