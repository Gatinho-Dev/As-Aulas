import { textoComparavel } from '../lib/busca';
import { useEffect, useState } from 'react';
import ErroDados from '../components/ErroDados';
import { todasPaginas } from '../lib/paginacao';
import { supabase } from '../lib/supabase';
import { inputClass } from './Login';

type Turma = { id: string; name: string; requires_approval: boolean; active: boolean; updated_at: string };
type Situacao = 'pendente' | 'ativo' | 'removido';
type Matricula = {
  id: string;
  class_id: string;
  membership_status: Situacao;
  updated_at: string;
  profiles: { display_name: string; username: string | null };
};
type Acao = 'ativar' | 'transferir' | 'remover';

const colunas = 'id, name, requires_approval, active, updated_at';
const rotulos = { pendente: 'Pendente', ativo: 'Ativa', removido: 'Encerrada' };
const botao =
  'min-h-11 rounded-lg border border-slate-300 px-3 text-sm font-medium hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:hover:bg-slate-800';
const primario =
  'min-h-11 rounded-lg bg-indigo-700 px-3 text-sm font-semibold text-white hover:bg-indigo-800 disabled:opacity-60';

export default function MatriculasAdmin() {
  const [turmas, setTurmas] = useState<Turma[]>([]);
  const [registros, setRegistros] = useState<Matricula[] | null>(null);
  const [atualizar, setAtualizar] = useState(0);
  const [falha, setFalha] = useState(false);
  const [id, setId] = useState('');
  const [situacao, setSituacao] = useState('');
  const [termo, setTermo] = useState('');
  const [transferencia, setTransferencia] = useState('');
  const [destino, setDestino] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [mensagem, setMensagem] = useState('');
  const [erro, setErro] = useState('');

  function carregar() {
    setFalha(false);
    setErro('');
    setRegistros(null);
    setAtualizar((v) => v + 1);
  }

  useEffect(() => {
    let ativo = true;
    Promise.all([
      supabase.from('classes').select(colunas).order('active', { ascending: false }).order('school_year').order('name'),
      todasPaginas((inicio, fim) =>
        supabase
          .from('class_memberships')
          .select('id, class_id, membership_status, updated_at, profiles!inner(display_name, username)', {
            count: 'exact',
          })
          .eq('profiles.role', 'student')
          .eq('profiles.active', true)
          .order('created_at')
          .order('id')
          .range(inicio, fim),
      ),
    ])
      .then(([res, vinculos]) => {
        if (!ativo) return;
        if (res.error) throw res.error;
        const matriculas = vinculos as unknown as Matricula[];
        setTurmas(res.data);
        setRegistros(matriculas);
        const primeiro = matriculas.find((m) => m.membership_status === 'pendente');
        setId((anterior) =>
          res.data.some((t) => t.id === anterior) ? anterior : (primeiro?.class_id ?? res.data[0]?.id ?? ''),
        );
      })
      .catch(() => {
        if (ativo) setFalha(true);
      });
    return () => {
      ativo = false;
    };
  }, [atualizar]);

  async function alternarAprovacao(sala: Turma) {
    const exige = !sala.requires_approval;
    if (
      !exige &&
      !window.confirm(
        'Permitir a entrada direta em ' +
          sala.name +
          ' para novos pedidos? As solicitações pendentes continuarão em análise.',
      )
    )
      return;
    setMensagem('');
    setErro('');
    setOcupado(true);
    const { data, error } = await supabase
      .from('classes')
      .update({ requires_approval: exige })
      .eq('id', sala.id)
      .eq('updated_at', sala.updated_at)
      .select(colunas)
      .single();
    setOcupado(false);
    if (error || !data) return setErro('Não foi possível alterar a opção. Atualize a lista e tente novamente.');
    setTurmas((lista) => lista.map((t) => (t.id === sala.id ? data : t)));
    setMensagem(
      exige
        ? 'Novas matrículas nesta turma precisam de aprovação.'
        : 'Entrada direta liberada para as próximas matrículas nesta turma.',
    );
  }

  async function alterar(m: Matricula, acao: Acao) {
    const origem = turmas.find((t) => t.id === m.class_id)?.name;
    const alvo = turmas.find((t) => t.id === destino);
    const nome = m.profiles.display_name;
    const confirmar =
      acao === 'transferir'
        ? 'Transferir ' +
          nome +
          ' de ' +
          origem +
          ' para ' +
          alvo?.name +
          '? A nova sala será a principal. O acesso e um eventual cargo de representante na sala de origem serão encerrados.'
        : acao === 'remover'
          ? 'Encerrar o vínculo de ' +
            nome +
            ' com ' +
            origem +
            '? O aluno perderá o acesso à turma e precisará da direção para voltar.'
          : 'Liberar o acesso de ' + nome + ' a ' + origem + '?';
    if (ocupado || (acao === 'transferir' && !alvo) || !window.confirm(confirmar)) return;
    setOcupado(true);
    setErro('');
    setMensagem('');
    const { error } = await supabase.rpc('gerir_matricula', {
      p_matricula: m.id,
      p_versao: m.updated_at,
      p_acao: acao,
      p_destino: acao === 'transferir' ? destino : null,
    });
    setOcupado(false);
    if (error)
      return setErro('A matrícula não foi alterada. Atualize a lista e confira se outra pessoa já fez a mudança.');
    setMensagem(
      acao === 'transferir'
        ? 'Transferência de ' + nome + ' para ' + alvo?.name + ' concluída.'
        : acao === 'ativar'
          ? 'Acesso de ' + nome + ' liberado.'
          : 'Vínculo de ' + nome + ' encerrado.',
    );
    setTransferencia('');
    setDestino('');
    carregar();
  }

  if (falha) return <ErroDados mensagem="Não foi possível carregar as matrículas." tentar={carregar} />;
  if (!registros) return <p role="status">Carregando matrículas…</p>;
  if (!turmas.length) return <p>Cadastre uma turma para administrar as matrículas.</p>;
  const atual = turmas.find((t) => t.id === id);
  const pendentes = registros.filter((m) => m.membership_status === 'pendente');
  const sala = registros.filter((m) => m.class_id === id);
  const busca = textoComparavel(termo);
  const visiveis = sala
    .filter(
      (m) =>
        (!situacao || situacao === m.membership_status) &&
        textoComparavel(m.profiles.display_name + ' ' + (m.profiles.username ?? '')).includes(busca),
    )
    .sort(
      (a, b) =>
        Number(b.membership_status === 'pendente') - Number(a.membership_status === 'pendente') ||
        a.profiles.display_name.localeCompare(b.profiles.display_name, 'pt-BR'),
    );

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold">Matrículas por turma</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Pedidos pendentes na escola <strong>{pendentes.length}</strong>
          </p>
        </div>
        <button
          type="button"
          className={botao}
          disabled={ocupado}
          onClick={() => {
            setMensagem('');
            carregar();
          }}
        >
          Atualizar lista
        </button>
      </div>
      <fieldset disabled={ocupado} className="grid min-w-0 gap-3 text-sm font-medium md:grid-cols-3">
        <label>
          Turma
          <select
            className={inputClass}
            value={id}
            onChange={(e) => {
              setId(e.target.value);
              setTermo('');
              setSituacao('');
              setErro('');
              setMensagem('');
              setTransferencia('');
              setDestino('');
            }}
          >
            {turmas.map((t) => {
              const n = pendentes.filter((p) => p.class_id === t.id).length;
              return (
                <option key={t.id} value={t.id}>
                  {t.name}
                  {t.active ? '' : ' (inativa)'}
                  {n ? ' · ' + n + ' em análise' : ''}
                </option>
              );
            })}
          </select>
        </label>
        <label>
          Situação
          <select className={inputClass} value={situacao} onChange={(e) => setSituacao(e.target.value)}>
            <option value="">Todas</option>
            {Object.entries(rotulos).map(([v, nome]) => (
              <option key={v} value={v}>
                {nome}
              </option>
            ))}
          </select>
        </label>
        <label>
          Buscar aluno
          <input
            type="search"
            className={inputClass}
            placeholder="Nome ou nick"
            value={termo}
            onChange={(e) => setTermo(e.target.value)}
          />
        </label>
      </fieldset>
      {atual?.active && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 dark:border-indigo-900 dark:bg-indigo-950">
          <label className="flex items-center gap-3 font-semibold">
            <input
              type="checkbox"
              className="size-5"
              checked={atual.requires_approval}
              disabled={ocupado}
              onChange={() => void alternarAprovacao(atual)}
            />
            Exigir aprovação para entrar em {atual.name}
          </label>
          <p className="mt-2 text-sm">
            A opção vale para novos pedidos. As matrículas e solicitações existentes permanecem como estão.
          </p>
        </div>
      )}
      {erro && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          {erro}
        </p>
      )}
      {mensagem && (
        <p role="status" className="rounded-lg bg-emerald-100 p-3 text-sm text-emerald-900">
          {mensagem}
        </p>
      )}
      <p className="text-sm text-slate-600 dark:text-slate-300">
        Exibindo {visiveis.length} de {sala.length} matrículas
      </p>
      {!visiveis.length && <p className="rounded-xl border border-dashed p-4">Nenhuma matrícula encontrada.</p>}
      <ul className="space-y-3">
        {visiveis.map((m) => (
          <li
            key={m.id}
            className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-semibold">{m.profiles.display_name}</h3>
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  {m.profiles.username ? '@' + m.profiles.username + ' · ' : ''}
                  {rotulos[m.membership_status]}
                </p>
              </div>
              <fieldset disabled={ocupado} className="flex min-w-0 flex-wrap gap-2">
                {m.membership_status !== 'ativo' && atual?.active && (
                  <button type="button" className={primario} onClick={() => void alterar(m, 'ativar')}>
                    {m.membership_status === 'pendente' ? 'Aprovar' : 'Reativar'}
                  </button>
                )}
                {m.membership_status === 'ativo' && (
                  <button
                    type="button"
                    className={botao}
                    aria-expanded={transferencia === m.id}
                    onClick={() => {
                      setTransferencia(transferencia === m.id ? '' : m.id);
                      setDestino('');
                    }}
                  >
                    Transferir
                  </button>
                )}
                {m.membership_status !== 'removido' && (
                  <button type="button" className={botao} onClick={() => void alterar(m, 'remover')}>
                    {m.membership_status === 'pendente' ? 'Recusar' : 'Encerrar vínculo'}
                  </button>
                )}
              </fieldset>
            </div>
            {transferencia === m.id && (
              <fieldset disabled={ocupado} className="mt-3 flex min-w-0 flex-wrap items-end gap-3">
                <label className="min-w-0 flex-1 basis-52 text-sm font-medium">
                  Nova turma de {m.profiles.display_name}
                  <select value={destino} onChange={(e) => setDestino(e.target.value)} className={inputClass}>
                    <option value="">Selecione uma sala</option>
                    {turmas
                      .filter((t) => t.id !== id && t.active)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                  </select>
                </label>
                <button
                  type="button"
                  className={primario}
                  disabled={!destino}
                  onClick={() => void alterar(m, 'transferir')}
                >
                  Confirmar transferência
                </button>
              </fieldset>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
