import { useEffect, useState, type FormEvent } from 'react';
import ErroDados from '../components/ErroDados';
import { todasPaginas } from '../lib/paginacao';
import { supabase } from '../lib/supabase';
import { inputClass } from './Login';

type Disciplina = {
  id: string;
  name: string;
  color: string;
  description: string | null;
  active: boolean;
  updated_at: string;
};
type Sala = { id: string; name: string; active: boolean };
type Vinculo = { id: string; class_id: string; subject_id: string; teacher_name: string | null };
type Dados = { disciplinas: Disciplina[]; salas: Sala[]; vinculos: Vinculo[] };
type Resposta = PromiseLike<{ error: { code: string } | null }>;
type Gravar = (pedido: Resposta, mensagem: string) => Promise<boolean>;
const principal =
  'min-h-11 rounded-xl bg-indigo-700 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-800 disabled:opacity-60';
const secundario =
  'min-h-11 rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold hover:bg-slate-100 dark:border-slate-600 dark:hover:bg-slate-800';
const painel =
  'min-w-0 space-y-4 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900';

async function carregar(): Promise<Dados> {
  const [disciplinas, salas, vinculos] = await Promise.all([
    todasPaginas((i, f) =>
      supabase
        .from('subjects')
        .select('id, name, color, description, active, updated_at', { count: 'exact' })
        .order('name')
        .order('id')
        .range(i, f),
    ),
    todasPaginas((i, f) =>
      supabase.from('classes').select('id, name, active', { count: 'exact' }).order('name').order('id').range(i, f),
    ),
    todasPaginas((i, f) =>
      supabase
        .from('class_subjects')
        .select('id, class_id, subject_id, teacher_name', { count: 'exact' })
        .order('class_id')
        .order('subject_id')
        .range(i, f),
    ),
  ]);
  return { disciplinas, salas, vinculos };
}

export default function DisciplinasAdmin() {
  const [dados, setDados] = useState<Dados | null>(null);
  const [falha, setFalha] = useState(false);
  const [tentativa, repetir] = useState(0);
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState<{ erro: boolean; texto: string } | null>(null);
  const [disciplina, setDisciplina] = useState('');
  const [sala, setSala] = useState('');

  useEffect(() => {
    let ativo = true;
    carregar()
      .then((d) => {
        if (ativo) setDados(d);
      })
      .catch(() => {
        if (ativo) setFalha(true);
      });
    return () => {
      ativo = false;
    };
  }, [tentativa]);

  async function gravar(pedido: Resposta, mensagem: string) {
    if (ocupado) return false;
    setOcupado(true);
    setMsg(null);
    try {
      const { error } = await pedido;
      if (error) {
        const texto =
          error.code === '23505'
            ? 'Esta disciplina ou este vínculo já existe. Confira os dados.'
            : error.code === 'PGRST116'
              ? 'Outra pessoa alterou este cadastro. Recarregue a página antes de editar.'
              : 'Não foi possível salvar. Verifique sua conexão e os dados informados.';
        setMsg({ erro: true, texto });
        return false;
      }
      setMsg({ erro: false, texto: mensagem });
      try {
        setDados(await carregar());
      } catch {
        setFalha(true);
      }
      return true;
    } catch {
      setMsg({ erro: true, texto: 'Confira sua conexão e atualize os dados antes de tentar novamente.' });
      return false;
    } finally {
      setOcupado(false);
    }
  }

  if (falha)
    return (
      <ErroDados
        mensagem={
          msg && !msg.erro
            ? 'Alteração salva. Não foi possível atualizar a lista.'
            : 'Não foi possível carregar as disciplinas.'
        }
        tentar={() => {
          setDados(null);
          setFalha(false);
          repetir((i) => i + 1);
        }}
      />
    );
  if (!dados) return <p role="status">Carregando disciplinas…</p>;
  const edicao = dados.disciplinas.find((d) => d.id === disciplina);
  const turma = dados.salas.find((t) => t.id === sala && t.active);
  return (
    <div className="space-y-4">
      {msg && (
        <p
          role={msg.erro ? 'alert' : 'status'}
          className={
            msg.erro
              ? 'rounded-lg bg-red-50 p-3 text-red-800 dark:bg-red-950 dark:text-red-200'
              : 'rounded-lg bg-emerald-50 p-3 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200'
          }
        >
          {msg.texto}
        </p>
      )}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <fieldset disabled={ocupado} className={painel}>
          <h2 className="font-bold">Cadastro de disciplinas</h2>
          <label className="block text-sm font-medium">
            Criar ou editar disciplina
            <select
              className={inputClass}
              value={disciplina}
              onChange={(e) => {
                setDisciplina(e.target.value);
                setMsg(null);
              }}
            >
              <option value="">Nova disciplina</option>
              {dados.disciplinas.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                  {d.active ? '' : ' (inativa)'}
                </option>
              ))}
            </select>
          </label>
          <Cadastro key={edicao?.updated_at + disciplina} edicao={edicao} gravar={gravar} />
        </fieldset>
        <fieldset disabled={ocupado} className={painel}>
          <h2 className="font-bold">Disciplinas por turma</h2>
          <label className="block text-sm font-medium">
            Turma de destino
            <select
              id="vinc-turma"
              className={inputClass}
              value={turma?.id ?? ''}
              onChange={(e) => {
                setSala(e.target.value);
                setMsg(null);
              }}
            >
              <option value="">Selecione uma turma</option>
              {dados.salas
                .filter((s) => s.active)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
            </select>
          </label>
          {turma ? (
            <MateriasDaTurma key={turma.id} sala={turma} dados={dados} gravar={gravar} />
          ) : (
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Selecione uma turma para vincular matérias, copiar a lista de outra sala ou atualizar os professores.
            </p>
          )}
        </fieldset>
      </div>
    </div>
  );
}

function Cadastro({ edicao, gravar }: { edicao?: Disciplina; gravar: Gravar }) {
  const [nome, setNome] = useState(edicao?.name ?? '');
  const [descricao, setDescricao] = useState(edicao?.description ?? '');
  const [cor, setCor] = useState(edicao?.color ?? '#3563E9');
  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!nome.trim()) return;
    const valores = { name: nome.trim(), description: descricao.trim() || null, color: cor };
    if (edicao) {
      await gravar(
        supabase
          .from('subjects')
          .update(valores)
          .eq('id', edicao.id)
          .eq('updated_at', edicao.updated_at)
          .select('id')
          .single(),
        'Disciplina atualizada.',
      );
    } else if (await gravar(supabase.from('subjects').insert(valores), 'Disciplina cadastrada.')) {
      setNome('');
      setDescricao('');
      setCor('#3563E9');
    }
  }
  return (
    <form className="space-y-3 text-sm" onSubmit={salvar}>
      {edicao && <p>As alterações aparecem em todas as turmas que usam esta disciplina.</p>}
      <label className="block font-medium">
        Nome da disciplina
        <input
          id="disc-nome"
          required
          maxLength={60}
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          className={inputClass}
        />
      </label>
      <label className="flex items-center gap-3 font-medium">
        Cor
        <input
          id="disc-cor"
          type="color"
          value={cor}
          onChange={(e) => setCor(e.target.value)}
          className="h-11 w-20 rounded-lg border border-slate-300"
        />
      </label>
      <label className="block font-medium">
        Descrição
        <textarea
          id="disc-desc"
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
          rows={2}
          maxLength={500}
          className={inputClass}
        />
      </label>
      <button type="submit" className={principal} disabled={!nome.trim()}>
        {edicao ? 'Salvar disciplina' : 'Cadastrar disciplina'}
      </button>
    </form>
  );
}

function MateriasDaTurma({ sala, dados, gravar }: { sala: Sala; dados: Dados; gravar: Gravar }) {
  const [id, setId] = useState('');
  const [professor, setProfessor] = useState('');
  const [origem, setOrigem] = useState('');
  const atuais = new Map(dados.vinculos.filter((v) => v.class_id === sala.id).map((v) => [v.subject_id, v]));
  const opcoes = dados.disciplinas.filter((d) => d.active && !atuais.has(d.id));
  const daOrigem = new Set(dados.vinculos.filter((v) => v.class_id === origem).map((v) => v.subject_id));
  const copiar = opcoes.filter((d) => daOrigem.has(d.id));
  const selecionada = opcoes.find((d) => d.id === id);
  const salasOrigem = dados.salas.filter((s) => s.id !== sala.id);
  const vinculadas = dados.disciplinas.flatMap((d) => {
    const v = atuais.get(d.id);
    return v ? [{ v, d }] : [];
  });

  async function vincular(e: FormEvent) {
    e.preventDefault();
    if (!selecionada) return;
    if (
      await gravar(
        supabase
          .from('class_subjects')
          .insert({ class_id: sala.id, subject_id: selecionada.id, teacher_name: professor.trim() || null }),
        'Disciplina vinculada à turma.',
      )
    ) {
      setId('');
      setProfessor('');
    }
  }

  async function importar() {
    if (!origem || origem === sala.id || !copiar.length) return;
    // Um único INSERT, sem upsert. Uma mudança concorrente não sobrescreve os nomes dos docentes.
    const novos = copiar.map((d) => ({ class_id: sala.id, subject_id: d.id }));
    if (
      await gravar(
        supabase.from('class_subjects').insert(novos),
        'Disciplinas adicionadas em ' + sala.name + '. Confira os professores.',
      )
    ) {
      setOrigem('');
      if (copiar.some((d) => d.id === id)) {
        setId('');
        setProfessor('');
      }
    }
  }

  return (
    <>
      {opcoes.length > 0 && (
        <form onSubmit={vincular} className="space-y-3 text-sm">
          <label className="block font-medium">
            Disciplina para vincular
            <select
              id="vinc-disc"
              required
              className={inputClass}
              value={selecionada?.id ?? ''}
              onChange={(e) => setId(e.target.value)}
            >
              <option value="">Selecione uma disciplina</option>
              {opcoes.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block font-medium">
            Professor(a) responsável (opcional)
            <input
              id="vinc-prof"
              className={inputClass}
              maxLength={80}
              value={professor}
              onChange={(e) => setProfessor(e.target.value)}
            />
          </label>
          <button type="submit" disabled={!selecionada} className={principal}>
            Vincular
          </button>
        </form>
      )}
      {opcoes.length > 0 && salasOrigem.length > 0 && (
        <details className="rounded-xl border border-slate-300 p-3 text-sm dark:border-slate-700">
          <summary className="cursor-pointer font-semibold text-indigo-800 dark:text-indigo-300">
            Copiar disciplinas de outra turma
          </summary>
          <div className="mt-3 space-y-3">
            <p>
              Apenas as disciplinas ativas que faltam em {sala.name} serão adicionadas. A lista atual será mantida.
              Professores, atividades e matrículas não são copiados.
            </p>
            <label className="block font-medium">
              Turma de origem
              <select className={inputClass} value={origem} onChange={(e) => setOrigem(e.target.value)}>
                <option value="">Selecione uma turma</option>
                {salasOrigem.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {s.active ? '' : ' (inativa)'}
                  </option>
                ))}
              </select>
            </label>
            {origem && (
              <p role="status">
                {copiar.length ? copiar.map((d) => d.name).join(', ') : 'Não há disciplinas novas para adicionar.'}
              </p>
            )}
            {copiar.length > 0 && (
              <button type="button" className={principal} onClick={importar}>
                Adicionar {copiar.length} {copiar.length === 1 ? 'disciplina' : 'disciplinas'} em {sala.name}
              </button>
            )}
          </div>
        </details>
      )}
      <h3 className="font-semibold">
        Vínculos de {sala.name} ({vinculadas.length})
      </h3>
      <p className="text-sm text-slate-600 dark:text-slate-400">
        O nome do professor é exibido para a turma. O acesso à área docente é administrado em{' '}
        <strong>Professores</strong>.
      </p>
      {!vinculadas.length ? (
        <p className="text-sm">Nenhuma disciplina vinculada.</p>
      ) : (
        <ul className="divide-y divide-slate-200 dark:divide-slate-700">
          {vinculadas.map(({ v, d }) => (
            <Professor key={v.id ?? v.subject_id} vinculo={v} materia={d} sala={sala} gravar={gravar} />
          ))}
        </ul>
      )}
    </>
  );
}

function Professor({
  vinculo: v,
  materia,
  sala,
  gravar,
}: {
  vinculo: Vinculo;
  materia: Disciplina;
  sala: Sala;
  gravar: Gravar;
}) {
  const [editar, setEditar] = useState(false);
  const [nome, setNome] = useState('');
  function registroAtual(acao: 'remover' | 'alterar') {
    const tabela = supabase.from('class_subjects');
    const filtro = (acao === 'remover' ? tabela.delete() : tabela.update({ teacher_name: nome.trim() || null })).eq(
      'id',
      v.id,
    );
    return (v.teacher_name == null ? filtro.is('teacher_name', null) : filtro.eq('teacher_name', v.teacher_name))
      .select('id')
      .single();
  }

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (await gravar(registroAtual('alterar'), 'Professor de ' + materia.name + ' atualizado em ' + sala.name + '.'))
      setEditar(false);
  }

  function remover() {
    if (
      !window.confirm(
        'Remover ' +
          materia.name +
          ' da turma ' +
          sala.name +
          '? As atividades existentes continuarão registradas, mas podem deixar de mostrar a disciplina e o professor.',
      )
    )
      return;
    void gravar(registroAtual('remover'), 'Vínculo removido.');
  }
  return (
    <li className="space-y-2 py-3 text-sm">
      <h4 className="font-bold">
        {materia.name}
        {materia.active ? '' : ' (inativa)'}
      </h4>
      {editar ? (
        <form onSubmit={salvar} className="space-y-2">
          <label className="block">
            Professor de {materia.name}
            <input
              autoFocus
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              maxLength={80}
              className={inputClass}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={principal}>
              Salvar professor
            </button>
            <button type="button" className={secundario} onClick={() => setEditar(false)}>
              Cancelar
            </button>
          </div>
        </form>
      ) : (
        <>
          <p>{v.teacher_name || 'Professor não informado'}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={secundario}
              onClick={() => {
                setNome(v.teacher_name ?? '');
                setEditar(true);
              }}
            >
              Editar professor <span className="sr-only">de {materia.name}</span>
            </button>
            <button
              type="button"
              onClick={remover}
              className="min-h-11 px-2 font-medium text-red-700 hover:underline dark:text-red-300"
            >
              Remover{' '}
              <span className="sr-only">
                {materia.name} da turma {sala.name}
              </span>
            </button>
          </div>
        </>
      )}
    </li>
  );
}
