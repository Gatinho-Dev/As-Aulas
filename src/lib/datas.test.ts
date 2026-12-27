import { describe, expect, it } from 'vitest';
import { formatDate, formatDateTime } from './datas';
import { mensagemErroPerfil } from './errosPerfil';
import { nestaAba, nesteNavegador } from './armazenamento';

describe('datas em Brasília', () => {
  it('distingue um dia de calendário de um instante em UTC', () => {
    expect(formatDate('2027-01-01')).toBe('01/01/2027');
    expect(formatDate('2027-01-01T01:00:00Z')).toBe('31/12/2026');
    expect(formatDateTime('2027-01-01T03:00:00Z')).toMatch(/01\/01\/2027.*00:00/);
    expect(mensagemErroPerfil('PRAZO_NICK', '2027-01-01T02:59:00Z')).toContain('31 de dezembro de 2026');
  });
  it('evita exibir uma data inválida em materiais do tutor', () => {
    expect(formatDate('data inválida')).toBe('');
  });
});

it('mantém as preferências separadas se o navegador bloquear o armazenamento', () => {
  nestaAba.gravar('tutorial', '1');
  expect(nestaAba.ler('tutorial')).toBe('1');
  expect(nesteNavegador.ler('tutorial')).toBeNull();
  nestaAba.gravar('tutorial', null);
  expect(nestaAba.ler('tutorial')).toBeNull();
});
