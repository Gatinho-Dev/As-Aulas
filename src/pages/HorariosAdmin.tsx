import { useEffect, useState, type FormEvent } from 'react';
import { DIAS, MATERIAS, type Linha } from '../data/horario6D';
import { gradeValida, modeloDeGrade, numerarAulas, separarHorario, validarHorarios } from '../lib/grade';
import { supabase } from '../lib/supabase';
import ErroDados from '../components/ErroDados';
import { inputClass } from './Login';

type Sala = { id: string; name: string; active: boolean };

export default function HorariosAdmin({
  alterado,
  setAlterado,
}: {
  alterado: boolean;
  setAlterado: (v: boolean) => void;
}) {
  const [salas, setSalas] = useState<Sala[]>([]);
  const [id, setId] = useState('');
  const [erro, setErro] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    if (!alterado) return;
    const avisar = (evento: BeforeUnloadEvent) => {
      evento.preventDefault();
      evento.returnValue = true;
    };
    window.addEventListener('beforeunload', avisar);
    return () => window.removeEventListener('beforeunload', avisar);
  }, [alterado]);

  useEffect(() => {
    let ativo = true;
    supabase
      .from('classes')
      .select('id, name, active')
      .order('name')
      .then(({ data, error }) => {
        if (!ativo) return;
        setErro(!!error);
        setSalas(data ?? []);
      });
    return () => {
      ativo = false;
    };
  }, []);

  if (erro) return <ErroDados mensagem="Não foi possível carregar as salas." />;
  return (
    <section className="space-y-5">
      <h2 className="text-lg font-bold">Grade semanal</h2>
      <label className="block max-w-sm text-sm font-medium">
        Turma
        <select
          className={inputClass}
          disabled={ocupado}
          value={id}
          onChange={(e) => {
            if (alterado && !window.confirm('Descartar as alterações da grade e trocar de turma?')) return;
            setAlterado(false);
            setId(e.target.value);
          }}
        >
          <option value="">Selecione uma turma</option>
          {salas
            .filter((s) => s.active)
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
        </select>
      </label>
      {id && (
        <Editor
          key={id}
          origens={salas.filter((s) => s.id !== id)}
          sala={salas.find((s) => s.id === id)!}
          ocupado={ocupado}
          setOcupado={setOcupado}
          setAlterado={setAlterado}
        />
      )}
    </section>
  );
}

function Editor({
  sala,
  origens,
  ocupado,
  setOcupado,
  setAlterado,
}: {
  sala: Sala;
  origens: Sala[];
  ocupado: boolean;
  setOcupado: (v: boolean) => void;
  setAlterado: (v: boolean) => void;
}) {
  const [grade, setGrade] = useState<Linha[] | null>(null);
  const [versao, setVersao] = useState<string | null>(null);
  const [erro, setErro] = useState('');
  const [salvo, setSalvo] = useState(false);
  const [origem, setOrigem] = useState('');
  const [incluirDisciplinas, setIncluirDisciplinas] = useState(false);
  const [avisoModelo, setAvisoModelo] = useState('');

  useEffect(() => {
    let ativo = true;
    supabase
      .from('class_schedules')
      .select('grade, updated_at')
      .eq('class_id', sala.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!ativo) return;
        if (error || (data && !gradeValida(data.grade))) {
          setErro('Não foi possível ler a grade. A versão existente foi preservada.');
          return;
        }
        setGrade(data?.grade ?? []);
        setVersao(data?.updated_at ?? null);
      });
    return () => {
      ativo = false;
    };
  }, [sala.id]);

  function alterar(linhas: Linha[]) {
    setGrade(linhas);
    setAvisoModelo('');
    setAlterado(true);
    setSalvo(false);
    setErro('');
  }

  async function carregarModelo() {
    if (!origem || !grade || ocupado || origem === sala.id) return;
    setAvisoModelo('');
    if (
      grade.length &&
      !window.confirm('Substituir a grade que está na tela? A alteração só será publicada depois de salvar.')
    )
      return;
    setOcupado(true);
    const { data, error } = await supabase.from('class_schedules').select('grade').eq('class_id', origem).maybeSingle();
    setOcupado(false);
    if (error || !gradeValida(data?.grade)) {
      setAvisoModelo(
        error
          ? 'Não foi possível buscar a grade. Tente novamente.'
          : 'A turma escolhida não tem uma grade válida. Selecione outra.',
      );
      return;
    }
    alterar(modeloDeGrade(data.grade, incluirDisciplinas));
    setAvisoModelo('Modelo carregado. Revise as aulas e salve para publicar em ' + sala.name + '.');
  }

  function adicionar(tipo: Linha['tipo']) {
    const [, inicio] = separarHorario(grade?.at(-1)?.horario ?? '');
    const horario = inicio + '–';
    alterar([
      ...(grade ?? []),
      tipo === 'intervalo'
        ? { tipo, horario }
        : { tipo, horario, numero: 0, dias: DIAS.map(() => ({ materia: '', professor: '' })) },
    ]);
  }

  async function salvar(e: FormEvent) {
    e.preventDefault();
    if (!grade || ocupado) return;
    const falha = validarHorarios(grade);
    if (falha) return setErro(falha);
    const linhas = numerarAulas(grade);
    setOcupado(true);
    const tabela = supabase.from('class_schedules');
    const query = versao
      ? tabela.update({ grade: linhas }).eq('class_id', sala.id).eq('updated_at', versao)
      : tabela.insert({ class_id: sala.id, grade: linhas });
    const { data, error } = await query.select('updated_at').single();
    setOcupado(false);
    if (error) {
      setErro('Não foi possível salvar. Confira sua conexão e se outra pessoa já alterou a grade.');
      return;
    }
    setErro('');
    setAvisoModelo('');
    setVersao(data.updated_at);
    setGrade(linhas);
    setAlterado(false);
    setSalvo(true);
  }

  if (!grade) return erro ? <ErroDados mensagem={erro} /> : <p role="status">Carregando grade…</p>;
  return (
    <form onSubmit={salvar} className="space-y-4">
      <p className="text-sm">
        Os horários valem de segunda a sexta. Informe a disciplina ou sigla em cada dia. O professor é opcional.
      </p>
      {origens.length > 0 && (
        <details className="min-w-0 rounded-xl border border-slate-300 p-4 text-sm dark:border-slate-700">
          <summary className="cursor-pointer font-semibold text-indigo-800 dark:text-indigo-300">
            Usar a grade de outra turma
          </summary>
          <fieldset disabled={ocupado} className="mt-3 min-w-0 space-y-3">
            <p>Copie os horários e intervalos para um rascunho. Os nomes dos professores ficam em branco.</p>
            <label className="block max-w-sm font-medium">
              Turma de origem
              <select
                value={origem}
                onChange={(e) => {
                  setOrigem(e.target.value);
                  setAvisoModelo('');
                }}
                className={inputClass}
              >
                <option value="">Selecione uma turma</option>
                {origens.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                    {s.active ? '' : ' (inativa)'}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={incluirDisciplinas}
                onChange={(e) => setIncluirDisciplinas(e.target.checked)}
              />
              Incluir as disciplinas da grade
            </label>
            <button
              type="button"
              disabled={!origem}
              onClick={carregarModelo}
              className="min-h-11 rounded-lg border border-slate-300 px-3 font-semibold disabled:opacity-60 dark:border-slate-700"
            >
              Carregar modelo
            </button>
            {avisoModelo && <p role="status">{avisoModelo}</p>}
          </fieldset>
        </details>
      )}
      <datalist id="materias-grade">
        {Object.entries(MATERIAS).map(([sigla, m]) => (
          <option key={sigla} value={sigla}>
            {m.nome}
          </option>
        ))}
      </datalist>
      {grade.map((linha, i) => {
        const [inicio, fim] = separarHorario(linha.horario);
        const substituir = (nova: Linha) => alterar(grade.map((l, j) => (j === i ? nova : l)));
        return (
          <fieldset
            key={i}
            disabled={ocupado}
            className="min-w-0 rounded-xl border border-slate-300 p-4 dark:border-slate-700"
          >
            <legend className="px-2 font-semibold">
              {i + 1} · {linha.tipo === 'aula' ? 'Aula' : 'Intervalo'}
            </legend>
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-sm">
                Início
                <input
                  type="time"
                  required
                  className={inputClass}
                  value={inicio}
                  onChange={(e) => substituir({ ...linha, horario: e.target.value + '–' + fim })}
                />
              </label>
              <label className="text-sm">
                Fim
                <input
                  type="time"
                  required
                  className={inputClass}
                  value={fim}
                  onChange={(e) => substituir({ ...linha, horario: inicio + '–' + e.target.value })}
                />
              </label>
              <button
                type="button"
                onClick={() => alterar(grade.filter((_, j) => i !== j))}
                className="min-h-11 text-sm text-red-700 underline dark:text-red-300"
              >
                Remover horário
              </button>
            </div>
            {linha.tipo === 'aula' && (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                {linha.dias.map((aula, dia) => {
                  const editar = (campo: 'materia' | 'professor', valor: string) =>
                    substituir({
                      ...linha,
                      dias: linha.dias.map((a, j) => (j === dia ? { ...a, [campo]: valor } : a)),
                    });
                  return (
                    <div key={dia} className="space-y-1 text-sm">
                      <p className="font-medium">{DIAS[dia]}</p>
                      <input
                        required
                        list="materias-grade"
                        aria-label={'Disciplina de ' + DIAS[dia]}
                        maxLength={60}
                        placeholder="Disciplina"
                        className={inputClass}
                        value={aula.materia}
                        onChange={(e) => editar('materia', e.target.value)}
                      />
                      <input
                        aria-label={'Professor de ' + DIAS[dia]}
                        maxLength={80}
                        placeholder="Professor"
                        className={inputClass}
                        value={aula.professor}
                        onChange={(e) => editar('professor', e.target.value)}
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </fieldset>
        );
      })}
      <div className="flex flex-wrap gap-3 text-sm">
        <button
          type="button"
          disabled={ocupado}
          className="min-h-11 rounded-lg border px-3"
          onClick={() => adicionar('aula')}
        >
          Adicionar aula
        </button>
        <button
          type="button"
          disabled={ocupado}
          className="min-h-11 rounded-lg border px-3"
          onClick={() => adicionar('intervalo')}
        >
          Adicionar intervalo
        </button>
        <button
          type="submit"
          disabled={ocupado || !grade.length || salvo}
          className="min-h-11 rounded-lg bg-indigo-700 px-4 font-bold text-white disabled:opacity-60"
        >
          {ocupado ? 'Salvando…' : 'Salvar grade de ' + sala.name}
        </button>
      </div>
      {erro && (
        <p role="alert" className="text-red-700 dark:text-red-300">
          {erro}
        </p>
      )}
      {salvo && <p role="status">Grade de {sala.name} atualizada.</p>}
    </form>
  );
}
