import { anosDisponiveis } from '../components/SeletorTurma';
import ErroDados from '../components/ErroDados';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { supabase } from '../lib/supabase';
import { useTurmaPrincipal } from '../lib/useTurmaPrincipal';

export type Turma = {
  id: string;
  name: string;
  school_year: number;
  shift: string | null;
  description: string | null;
};

export const TURNO_LABEL: Record<string, string> = {
  manha: 'Manhã',
  tarde: 'Tarde',
  noite: 'Noite',
  integral: 'Integral',
};

export function anoLabel(ano: number): string {
  return `${ano}º ano`;
}

type TurmaSignup = { requires_approval: boolean; id: string; name: string; school_year: number; shift: string | null };

export default function Turmas() {
  const { profile } = useAuth();
  const ehAdmin = profile?.role === 'admin';
  const { minhasTurmas, pendentes, removidas, principalId, principal, carregando, erro, definirPrincipal, entrarEAtivar } =
    useTurmaPrincipal();

  const [turmas, setTurmas] = useState<TurmaSignup[] | null>(null);
  const [anoEscolhido, setAnoSel] = useState<string | null>(null);
  const emAnalise = turmas?.find(t => pendentes.includes(t.id));
  const anoSel = anoEscolhido ?? String(principal?.school_year ?? emAnalise?.school_year ?? '');
  const [falhaSalas, setFalhaSalas] = useState(false);
  const [pedidoEnviado, setPedidoEnviado] = useState(false);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [erroAcao, setErroAcao] = useState<string | null>(null);
  const [salvandoId, setSalvandoId] = useState<string | null>(null);

  // A mesma lista ordenada do cadastro, sem sintetizar salas pela letra.
  useEffect(() => {
    let ativo = true;
    void supabase.rpc('turmas_disponiveis').then(({ data, error }) => {
      if (!ativo) return;
      setFalhaSalas(!!error);
      if (!error) setTurmas((data ?? []) as TurmaSignup[]);
    });
    return () => { ativo = false; };
  }, []);

  async function escolher(t: TurmaSignup, membro: boolean) {
    if (salvandoId) return;
    setErroAcao(null);
    setMensagem(null);
    setSalvandoId(t.id);
    const { erro: err, pendente } = membro
      ? { erro: await definirPrincipal(t.id), pendente: false }
      : await entrarEAtivar(t.id);
    setSalvandoId(null);
    setPedidoEnviado(pendente);
    if (err) setErroAcao(err);
    else if (pendente) setMensagem('Pedido enviado para ' + t.name + '. Aguarde a aprovação da direção.');
    else setMensagem(t.name + ' é sua turma principal. As atividades e o horário já foram atualizados.');
  }

  if (falhaSalas || erro) return <ErroDados mensagem={erro ?? 'Não foi possível carregar as salas disponíveis.'} />;

  if (carregando || !minhasTurmas || !turmas) {
    return (
      <div className="space-y-3" role="status" aria-label="Carregando turmas">
        {[0, 1].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-xl bg-slate-200 dark:bg-slate-800" />
        ))}
      </div>
    );
  }

  const membros = new Set(minhasTurmas.map(t => t.class_id));
  const salasDoAno = turmas.filter(t => String(t.school_year) === anoSel);
  const anos = anosDisponiveis(turmas);

  return (
    <section aria-labelledby="titulo-turmas" className="space-y-6">
      <div>
        <h1 id="titulo-turmas" className="text-2xl font-bold">
          Turmas
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Selecione o ano e a sala. A turma principal define quais atividades e horários aparecem primeiro.
        </p>
      </div>

      {principal && (
        <div
          className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 dark:border-indigo-900 dark:bg-indigo-950"
          role="status"
        >
          <p className="font-medium text-indigo-900 dark:text-indigo-100">
            Turma principal: {principal.name}
          </p>
          <p className="mt-1 text-sm text-indigo-800 dark:text-indigo-200">
            <Link to={`/turmas/${principal.class_id}`} className="font-medium underline">Ver detalhes da turma</Link> · Para trocar, escolha o ano e a sala abaixo.
          </p>
        </div>
      )}

      {erroAcao && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
          {erroAcao}
        </p>
      )}
      {mensagem && (
        <div role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">
          <p>{mensagem}</p>
          {!pedidoEnviado && <p className="mt-2 flex flex-wrap gap-2">
            <Link to="/licoes" className="rounded-lg bg-emerald-700 px-3 py-1.5 font-medium text-white hover:bg-emerald-800">Ver lições dessa turma</Link>
            <Link to="/" className="rounded-lg border border-emerald-600 px-3 py-1.5 font-medium hover:bg-emerald-100 dark:hover:bg-emerald-900">Ir para o Início</Link>
          </p>}
        </div>
      )}

      {!anos.length && <p role="status">Não há turmas ativas disponíveis. Fale com a escola.</p>}
      <div>
        <h2 className="mb-2 font-semibold">1. Escolha o ano</h2>
        <div className="grid grid-cols-4 gap-2" role="group" aria-label="Escolha o ano">
          {anos.map((a) => {
            const selecionado = anoSel === String(a);
            const ehMeuAno = principal ? String(principal.school_year) === String(a) : false;
            return (
              <button
                key={a}
                type="button"
                disabled={!!salvandoId}
                onClick={() => { setAnoSel(String(a)); setMensagem(null); setErroAcao(null); }}
                aria-pressed={selecionado}
                title={ehMeuAno ? 'Seu ano — toque para ver sua sala' : anoLabel(a)}
                className={`min-h-20 rounded-xl border px-2 py-4 text-center font-bold active:scale-[0.98] ${
                  selecionado
                    ? 'border-indigo-600 bg-indigo-700 text-white shadow'
                    : 'border-slate-300 bg-white hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800'
                }`}
              >
                <span className="block text-xl">{a}º</span>
                <span className="block text-xs font-normal">{anoLabel(a)}</span>
                {ehMeuAno && (
                  <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${selecionado ? 'bg-white text-indigo-800' : 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-200'}`}>
                    ● seu ano
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {!anoSel ? (
        <p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500 dark:border-slate-700">
          Escolha um ano para ver as salas disponíveis.
        </p>
      ) : (
        <div>
          <h2 className="mb-2 font-semibold">2. Escolha a sala do {anoLabel(Number(anoSel))}</h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {salasDoAno.map(t => {
              const atual = t.id === principalId;
              const membro = membros.has(t.id);
              const pendente = pendentes.includes(t.id);
              const removida = removidas.includes(t.id);
              const exigeAprovacao = t.requires_approval && !ehAdmin;
              return (
                <li key={t.id} className={atual
                  ? 'rounded-xl border-2 border-indigo-700 bg-indigo-50 p-4 dark:border-indigo-400 dark:bg-indigo-950'
                  : 'rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900'}>
                  <h3 className="text-lg font-bold">{t.name}</h3>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                    {t.shift && TURNO_LABEL[t.shift] ? TURNO_LABEL[t.shift] + ' · ' : ''}
                    {atual ? 'Turma principal' : membro ? 'Minha turma' : pendente ? 'Aguardando aprovação da direção'
                      : removida ? 'Vínculo encerrado. Fale com a direção.' : exigeAprovacao ? 'Entrada com aprovação' : 'Disponível'}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-3">
                    {!atual && !pendente && !removida && (
                      <button type="button" disabled={!!salvandoId} onClick={() => void escolher(t, membro)}
                        className="min-h-11 rounded-lg bg-indigo-700 px-3 text-sm font-semibold text-white hover:bg-indigo-800 disabled:opacity-60">
                        {salvandoId === t.id ? 'Salvando…' : membro ? 'Definir como principal' : exigeAprovacao ? 'Solicitar entrada' : 'Entrar e definir como principal'}
                      </button>
                    )}
                    {(membro || ehAdmin) && (
                      <Link to={`/turmas/${t.id}`} className="inline-flex min-h-11 items-center text-sm font-semibold text-indigo-800 underline dark:text-indigo-300">
                        Ver turma
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            onClick={() => setAnoSel('')}
            className="mt-3 text-sm font-medium text-slate-500 hover:underline"
          >
            ← Voltar e escolher outro ano
          </button>
        </div>
      )}
    </section>
  );
}
