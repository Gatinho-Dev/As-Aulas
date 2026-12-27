import { useState } from 'react';
import { BookOpen, Check, ClipboardCheck, FolderKanban, RotateCcw } from 'lucide-react';

const atividades = [
  {
    titulo: 'Frações equivalentes',
    tipo: 'Lição de casa',
    materia: 'Matemática',
    prazo: 'Hoje, 18h',
    icone: BookOpen,
    cor: 'bg-indigo-100 text-indigo-800',
    detalhe: 'Desenhe duas figuras para mostrar por que 1/2 e 2/4 representam a mesma quantidade.',
  },
  {
    titulo: 'Mapa dos biomas brasileiros',
    tipo: 'Trabalho',
    materia: 'Geografia',
    prazo: 'Amanhã, 10h',
    icone: FolderKanban,
    cor: 'bg-emerald-100 text-emerald-800',
    detalhe: 'Em dupla, identifiquem seis biomas brasileiros e montem uma legenda colorida para o mapa.',
  },
  {
    titulo: 'Ciclo da água',
    tipo: 'Prova',
    materia: 'Ciências',
    prazo: 'Daqui a 3 dias, 8h',
    icone: ClipboardCheck,
    cor: 'bg-amber-100 text-amber-800',
    detalhe: 'Revise evaporação, condensação e precipitação. Explique o processo usando um desenho.',
  },
];

// Não cria sessão nem usa uma conta compartilhada. Recarregar restaura os exemplos.
export default function Demonstracao() {
  const [feitas, setFeitas] = useState<string[]>([]);
  const [filtro, setFiltro] = useState('Todas');
  const [aberta, setAberta] = useState<string | null>(null);
  const lista = atividades.filter((a) => filtro === 'Todas' || feitas.includes(a.titulo) === (filtro === 'Concluídas'));
  const completo = feitas.length === atividades.length;
  const avulsa = window.location.protocol === 'file:';
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-6 font-body sm:p-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 font-bold">
          <img src="/logo.png" width="36" height="36" className="rounded-lg" alt="" /> As Aulas
        </div>
        {!avulsa && (
          <a className="text-sm font-semibold underline" href="/">
            Voltar ao início
          </a>
        )}
      </header>
      <section className="relative isolate overflow-hidden rounded-3xl bg-indigo-950 p-6 text-white sm:p-8">
        <div className="fundo-quadriculado fundo-quadriculado-escuro absolute inset-0 -z-10" />
        <p className="text-xs font-semibold uppercase tracking-widest text-indigo-200">Demonstração · 7º ano B</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">{completo ? 'Tudo em dia!' : 'Minha semana'}</h1>
        <p className="mt-2 text-sm text-indigo-100">
          Abra os detalhes e marque o que terminou. Os dados são fictícios e as alterações ficam só nesta página.
        </p>
        <p role="status" className="mt-6 font-semibold">
          {feitas.length} de {atividades.length} atividades concluídas
        </p>
        <div aria-hidden className="mt-2 flex gap-2">
          {atividades.map((a, i) => (
            <span
              key={a.titulo}
              className={`h-2 flex-1 rounded-full ${i < feitas.length ? 'bg-emerald-400' : 'bg-white/20'}`}
            />
          ))}
        </div>
      </section>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Situação" className="flex flex-wrap gap-1 text-sm">
          {['Todas', 'Pendentes', 'Concluídas'].map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={v === filtro}
              className={`min-h-11 rounded-xl px-2 font-medium sm:px-4 ${v === filtro ? 'bg-indigo-700 text-white' : 'hover:bg-indigo-100 dark:hover:bg-slate-800'}`}
              onClick={() => setFiltro(v)}
            >
              {v}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="inline-flex min-h-11 items-center gap-2 text-sm font-medium"
          onClick={() => {
            setFeitas([]);
            setFiltro('Todas');
            setAberta(null);
          }}
        >
          <RotateCcw className="size-4" aria-hidden />
          Reiniciar
        </button>
      </div>
      {!lista.length && (
        <p className="rounded-xl border border-dashed p-6 text-center">Nenhuma atividade com esse filtro.</p>
      )}
      <ul className="space-y-3">
        {lista.map(({ titulo, tipo, materia, prazo, icone: Icon, cor, detalhe }) => {
          const feita = feitas.includes(titulo);
          return (
            <li
              key={titulo}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <div className="flex flex-wrap items-center gap-4">
                <div className={`rounded-2xl p-3 ${cor}`}>
                  <Icon className="size-6" aria-hidden />
                </div>
                <div className="min-w-36 flex-1">
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    {tipo} · {materia}
                  </p>
                  <h2 className="mt-1 font-semibold">{titulo}</h2>
                  <p className="mt-1 text-sm">{feita ? 'Concluída' : prazo}</p>
                </div>
                <div className="flex w-full items-center justify-between gap-3 text-sm sm:w-auto">
                  <button
                    type="button"
                    aria-expanded={aberta === titulo}
                    className="min-h-11 font-medium underline"
                    onClick={() => setAberta(aberta === titulo ? null : titulo)}
                  >
                    Detalhes
                  </button>
                  <button
                    type="button"
                    onClick={() => setFeitas(feita ? feitas.filter((t) => t !== titulo) : [...feitas, titulo])}
                    className={`inline-flex min-h-11 items-center gap-1 rounded-xl px-4 font-semibold ${feita ? 'bg-emerald-100 text-emerald-900' : 'bg-indigo-700 text-white'}`}
                  >
                    {feita && <Check className="size-4" aria-hidden />}
                    {feita ? 'Desfazer' : 'Concluir'}
                  </button>
                </div>
              </div>
              {aberta === titulo && (
                <p className="mt-4 border-t border-slate-200 pt-3 text-sm leading-relaxed dark:border-slate-700">
                  {detalhe}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </main>
  );
}
