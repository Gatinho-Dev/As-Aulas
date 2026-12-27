import { DIAS, type Linha } from '../data/horario6D';

// A grade original usa meia-risca. Algumas importações antigas usam hífen ou travessão.
export function separarHorario(horario: string): [string, string] {
  const partes = horario.trim().split(/\s*[–—-]\s*/);
  return partes.length === 2 ? [partes[0], partes[1]] : ['', ''];
}

export function gradeValida(valor: unknown): valor is Linha[] {
  if (!Array.isArray(valor) || !valor.length) return false;
  return valor.every((linha) => {
    if (typeof linha?.horario !== 'string') return false;
    if (linha.tipo === 'intervalo') return true;
    return (
      linha.tipo === 'aula' &&
      Number.isInteger(linha.numero) &&
      Array.isArray(linha.dias) &&
      linha.dias.length === DIAS.length &&
      linha.dias.every(
        (aula: { materia?: unknown; professor?: unknown } | null) =>
          typeof aula?.materia === 'string' && typeof aula.professor === 'string',
      )
    );
  });
}

export function validarHorarios(grade: Linha[]): string | null {
  if (!grade.some((l) => l.tipo === 'aula')) return 'Inclua pelo menos uma aula.';
  let anterior = '';
  for (const [i, linha] of grade.entries()) {
    const [inicio, fim] = separarHorario(linha.horario);
    const hora = /^([01]\d|2[0-3]):[0-5]\d$/;
    if (!hora.test(inicio) || !hora.test(fim) || inicio >= fim) return `Confira o início e o fim do horário ${i + 1}.`;
    if (inicio < anterior) return `O horário ${i + 1} começa antes do fim do anterior.`;
    if (linha.tipo === 'aula') {
      const vazio = linha.dias.findIndex((d) => !d.materia.trim());
      if (vazio >= 0) return `Informe a disciplina de ${DIAS[vazio]} no horário ${i + 1}.`;
    }
    anterior = fim;
  }
  return null;
}

export function numerarAulas(grade: Linha[]): Linha[] {
  let numero = 0;
  return grade.map((linha) => {
    const horario = separarHorario(linha.horario).join('–');
    return linha.tipo === 'intervalo'
      ? { ...linha, horario }
      : {
          ...linha,
          horario,
          numero: ++numero,
          dias: linha.dias.map((d) => ({ materia: d.materia.trim(), professor: d.professor.trim() })),
        };
  });
}

// O modelo nunca vincula docentes. Os nomes precisam ser conferidos no destino.
export function modeloDeGrade(grade: Linha[], incluirDisciplinas: boolean): Linha[] {
  return grade.map((linha) =>
    linha.tipo === 'intervalo'
      ? { ...linha }
      : {
          ...linha,
          dias: linha.dias.map(({ materia }) => ({ materia: incluirDisciplinas ? materia : '', professor: '' })),
        },
  );
}
