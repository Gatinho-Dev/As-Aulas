import { nesteNavegador } from './lib/armazenamento';
const TEMA_KEY = 'as-aulas-tema';
export type Tema = 'escuro' | 'claro' | 'sistema';

export function aplicarTema(tema: Tema) {
  const escuro = tema === 'escuro' || (tema === 'sistema' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', escuro);
  document.documentElement.style.colorScheme = escuro ? 'dark' : 'light';
  nesteNavegador.gravar(TEMA_KEY, tema === 'sistema' ? null : tema);
  return escuro;
}

export function aplicarTemaSalvo(): void {
  const salvo = nesteNavegador.ler(TEMA_KEY);
  aplicarTema(salvo === 'claro' || salvo === 'escuro' ? salvo : 'sistema');
}
