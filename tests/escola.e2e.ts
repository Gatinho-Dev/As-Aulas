import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const agora = '2027-01-04T12:00:00Z';
const salas = [
  { id: 'a', name: '6º ano A', school_year: 6, active: true },
  { id: 'b', name: '7º ano B', school_year: 7, active: true },
];
const materias = [
  { id: 'mat', name: 'Matemática', color: '#244880', active: true },
  { id: 'geo', name: 'Geografia', color: '#554411', active: true },
];

function tarefa(title: string, type: string, due_at: string, sala = 1) {
  return {
    id: title.split(' ')[0],
    title,
    type,
    due_at,
    class_id: salas[sala].id,
    classes: salas[sala],
    subject_id: materias[sala].id,
    subjects: materias[sala],
    status: 'publicada',
    updated_at: agora,
  };
}

async function escola(page: Page, role = 'student', ativo = true, email = 'teste@alunos.as-aulas.local') {
  const erros: string[] = [];
  page.on('pageerror', (e) => erros.push(e.message));
  await page.clock.setFixedTime(new Date(agora));
  await page.addInitScript((email) => {
    localStorage.setItem(
      'sb-escola-auth-token',
      JSON.stringify({
        access_token: 'teste',
        refresh_token: 'teste',
        expires_at: 2100000000,
        token_type: 'bearer',
        user: { id: 'eu', email },
      }),
    );
  }, email);
  const dados: Record<string, any[]> = {
    profiles: [
      {
        id: 'eu',
        tema: 'sistema',
        display_name: 'Ana Lima',
        username: 'ana',
        active: ativo,
        role,
        tutorial_concluido_em: agora,
        profile_completed_at: agora,
      },
    ],
    class_memberships: salas.map((classes) => ({
      class_id: classes.id,
      classes,
      user_id: 'eu',
      membership_status: 'ativo',
    })),
    user_preferences: [{ user_id: 'eu', preferred_class_id: 'b' }],
    assignments: [
      tarefa('Antiga lição', 'licao_casa', '2027-01-01T02:50:00Z'),
      tarefa('Outra avaliação', 'prova', '2027-01-04T13:00:00Z', 0),
      tarefa('Mapa do Brasil', 'licao_casa', '2027-01-04T18:00:00Z'),
      tarefa('Rios e lagos', 'prova', '2027-01-05T11:00:00Z'),
      tarefa('Pesquisa em grupo', 'trabalho', '2027-01-11T23:59:00Z'),
    ],
    assignment_progress: [
      { assignment_id: 'Mapa', user_id: 'outro', personal_status: 'concluida', completed_at: agora },
    ],
    events: [
      {
        id: 'ev',
        title: 'Reunião da escola',
        location: 'Pátio',
        category: 'reuniao',
        starts_at: '2027-01-05T12:00:00Z',
        class_id: null,
      },
    ],
    announcements: ['Apenas A', 'Apenas B', 'Geral da escola'].map((title, i) => ({
      id: String(i),
      title,
      body: 'Mensagem',
      category: 'geral',
      importance: 'normal',
      status: 'publicado',
      published_at: agora,
      is_global: i === 2,
      announcement_targets: i === 2 ? [] : [{ class_id: salas[i].id, classes: salas[i] }],
    })),
    subjects: materias.map((d) => ({ ...d, updated_at: agora })),
    classes: salas,
    list_signup_classes: salas,
    turmas_disponiveis: salas,
    teacher_classes: salas.map((classes) => ({ class_id: classes.id, teacher_id: 'eu', classes })),
    class_subjects: salas.map((c, i) => ({
      id: 'vinculo-' + i,
      teacher_name: null,
      class_id: c.id,
      subject_id: materias[i].id,
      subjects: materias[i],
      classes: c,
    })),
    notifications: Array.from({ length: 102 }, (_, i) => ({
      id: String(i),
      title: 'Recado ' + i,
      kind: 'novo_aviso',
      link_path: '/avisos',
      created_at: agora,
    })),
    notification_reads: [],
  };
  const gravacoes: { tabela: string; corpo: any }[] = [];
  await page.route('https://fonts.**', (r) => r.abort());
  await page.route('https://escola.test/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const tabela = url.pathname.split('/').at(-1)!;
    const params = url.searchParams;
    if (tabela === 'total_notificacoes_nao_lidas') {
      const lidas = new Set(dados.notification_reads.map((n) => n.notification_id));
      const total =
        dados.profiles[0].notif_avisos === false ? 0 : dados.notifications.filter((n) => !lidas.has(n.id)).length;
      return route.fulfill({ json: total });
    }
    if (
      req.method() !== 'GET' &&
      req.method() !== 'HEAD' &&
      !['list_signup_classes', 'turmas_disponiveis'].includes(tabela)
    ) {
      const corpo = req.postDataJSON();
      gravacoes.push({ tabela, corpo });
      if (tabela === 'profiles' && req.method() === 'PATCH') {
        Object.assign(dados.profiles[0], corpo);
        return route.fulfill({ json: dados.profiles[0] });
      }
      if (tabela === 'solicitar_turma') {
        dados.class_memberships.push({
          id: 'pedido',
          user_id: 'eu',
          class_id: corpo.p_class_id,
          membership_status: 'pendente',
          updated_at: agora,
          profiles: { role: 'student', active: true, display_name: 'Ana Lima', username: 'ana' },
        });
        return route.fulfill({ json: 'pendente' });
      }
      if (tabela === 'gerir_matricula') {
        const m = dados.class_memberships.find((m) => m.id === corpo.p_matricula);
        m.membership_status = corpo.p_acao === 'ativar' ? 'ativo' : 'removido';
        m.classes = salas.find((s) => s.id === m.class_id);
        if (corpo.p_destino)
          dados.class_memberships.push({
            ...m,
            id: 'nova',
            membership_status: 'ativo',
            class_id: corpo.p_destino,
            classes: salas.find((s) => s.id === corpo.p_destino),
          });
        return route.fulfill({ json: null });
      }
      if (tabela === 'class_subjects') {
        if (req.method() === 'POST') {
          for (const novo of Array.isArray(corpo) ? corpo : [corpo]) {
            dados.class_subjects.push({
              id: 'vinculo-' + dados.class_subjects.length,
              teacher_name: null,
              classes: salas.find((c) => c.id === novo.class_id),
              subjects: dados.subjects.find((d) => d.id === novo.subject_id),
              ...novo,
            });
          }
        } else {
          const vinculo = dados.class_subjects.find((v) => v.id === params.get('id')?.slice(3));
          if (
            params.get('teacher_name') !== (vinculo.teacher_name === null ? 'is.null' : 'eq.' + vinculo.teacher_name)
          ) {
            return route.fulfill({ status: 406, json: { code: 'PGRST116', message: 'Sem alteração' } });
          }
          if (req.method() === 'DELETE') dados.class_subjects = dados.class_subjects.filter((v) => v !== vinculo);
          else Object.assign(vinculo, corpo);
        }
        return route.fulfill({ json: { id: 'ok' } });
      }
      if (tabela === 'subjects') {
        if (req.method() === 'PATCH')
          Object.assign(
            dados.subjects.find((d) => d.id === params.get('id')?.slice(3)),
            corpo,
          );
        else dados.subjects.push({ ...corpo, id: 'nova', updated_at: agora, active: true });
        return route.fulfill({ json: { id: 'ok' } });
      }
      if (tabela === 'user_goals') {
        if (req.method() === 'POST') dados.user_goals.unshift({ id: 'nova', status: 'em_andamento', ...corpo });
        else
          Object.assign(
            dados.user_goals.find((meta) => meta.id === params.get('id')?.slice(3)),
            corpo,
          );
        return route.fulfill({ json: { id: 'nova' } });
      }
      if (tabela === 'events') {
        const item =
          req.method() === 'POST'
            ? { id: 'feira', ...corpo, updated_at: agora }
            : { ...dados.events.find((e) => e.id === params.get('id')?.slice(3)), ...corpo };
        dados.events = [...dados.events.filter((e) => e.id !== item.id), item];
        return route.fulfill({ json: item });
      }
      if (tabela === 'notification_reads') dados.notification_reads.push(...corpo);
      if (tabela === 'assignment_progress') {
        dados.assignment_progress = dados.assignment_progress.filter(
          (p) => p.assignment_id !== corpo.assignment_id || p.user_id !== corpo.user_id,
        );
        dados.assignment_progress.push(corpo);
      }
      if (tabela === 'sincronizar_conquistas') return route.fulfill({ json: [] });
      return route.fulfill({ json: { id: 'ok' } });
    }
    let rows = dados[tabela] ?? [];
    for (const [key, val] of params) {
      if (val.startsWith('imatch.')) {
        const filtro = new RegExp(val.slice(7), 'iu');
        rows = rows.filter((r) => filtro.test(r[key]));
      }
      if (val === 'is.null') rows = rows.filter((r) => r[key] == null);
      if (val.startsWith('eq.'))
        rows = rows.filter((r) => String(key.split('.').reduce((v, k) => v?.[k], r)) === val.slice(3));
      if (val.startsWith('in.')) rows = rows.filter((r) => val.slice(4, -1).split(',').includes(r[key]));
    }
    const offset = Number(params.get('offset') ?? 0);
    const limit = Number(params.get('limit') ?? 1000);
    const pagina = rows.slice(offset, offset + limit);
    const single = req.headers().accept?.includes('vnd.pgrst.object');
    return route.fulfill({
      json: single ? (pagina[0] ?? null) : pagina,
      headers: {
        'content-range': '0-' + (rows.length - 1) + '/' + rows.length,
        'access-control-expose-headers': 'content-range',
      },
    });
  });
  return { erros, gravacoes, dados };
}

test('painel escolar, prazos e avisos da turma principal', async ({ page }) => {
  const { erros } = await escola(page);
  await page.goto('/');
  await expect(page.getByText('Olá, Ana!', { exact: false })).toBeVisible();
  await expect(page.getByText('Mapa do Brasil')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Pesquisa em grupo' })).toBeVisible();
  await expect(page.getByText('Outra avaliação')).toHaveCount(0);
  await expect(page.getByText('Apenas A')).toHaveCount(0);
  await expect(page.getByText('Geral da escola')).toBeVisible();
  await expect(page.getByText('Marcar como concluída').first()).toBeVisible();
  await expect(page.getByText('Progresso de 2027 · 0 de 3')).toBeVisible();
  if (process.env.CAPTURAS) await page.screenshot({ path: process.env.CAPTURAS + '/painel-desktop.png' });
  await page.getByText('Marcar como concluída').first().click();
  await expect(page.getByText('Progresso de 2027 · 1 de 3')).toBeVisible();
  await expect(page.getByText('33%', { exact: true })).toBeVisible();
  expect(erros).toEqual([]);
});

test('lições na virada do ano, progresso pessoal e detalhes', async ({ page }) => {
  const { erros } = await escola(page);
  await page.goto('/licoes');
  await page.getByLabel('Ano da entrega').selectOption({ label: '2027' });
  await expect(page.getByText('Antiga lição')).toHaveCount(0);
  await page.getByRole('button', { name: 'Concluir' }).click();
  await page.getByLabel('Situação').selectOption('concluida');
  await expect(page.getByText('Mapa do Brasil')).toBeVisible();
  await page.getByText('Detalhes').click();
  await page.getByRole('button', { name: 'Desfazer conclusão' }).click();
  await expect(page.getByRole('button', { name: 'Marcar como concluída' })).toBeVisible();
  expect(erros).toEqual([]);
});

test('avisos globais e eventos gerais continuam visíveis no celular', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  const { erros } = await escola(page);
  await page.goto('/avisos');
  await expect(page.getByText('Apenas B')).toBeVisible();
  await expect(page.getByText('Geral da escola')).toBeVisible();
  await expect(page.getByText('Apenas A')).toHaveCount(0);
  await page.goto('/calendario');
  await expect(page.getByText(/Reunião da escola/)).toBeVisible();
  await expect(page.getByText(/Outra avaliação/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Mês', exact: true }).click();
  await page.getByRole('button', { name: 'Anterior mês' }).click();
  await expect(page.getByText('dezembro de 2026')).toBeVisible();
  expect(erros).toEqual([]);
});

test('próxima prova respeita os filtros e a turma escolhida', async ({ page }) => {
  const { erros } = await escola(page);
  await page.goto('/provas');
  await expect(page.getByText('Falta 1 dia')).toBeVisible();
  await expect(page.getByText('Outra avaliação')).toHaveCount(0);
  await page.getByLabel('Filtrar por turma').selectOption('a');
  await expect(page.getByText('É hoje!')).toBeVisible();
  await expect(page.getByText('Rios e lagos')).toHaveCount(0);
  await page.getByLabel('Filtrar por disciplina').selectOption('geo');
  await expect(page.getByText('É hoje!')).toHaveCount(0);
  expect(erros).toEqual([]);
});

test('marcar todas inclui as antigas e atualiza o sino', async ({ page }) => {
  const { erros, gravacoes } = await escola(page);
  await page.goto('/notificacoes');
  await expect(page.getByLabel(/Notificações: 102/).first()).toBeVisible();
  await page.getByText('Marcar todas como lidas').click();
  await expect(page.getByText('Tudo em dia.')).toBeVisible();
  await expect(page.getByLabel(/Notificações: 102/)).toHaveCount(0);
  expect(gravacoes.at(-1)?.corpo).toHaveLength(102);
  expect(erros).toEqual([]);
});

test('professor troca de sala, escolhe disciplina e salva no fuso da escola', async ({ page }) => {
  const { erros, gravacoes } = await escola(page, 'teacher');
  await page.goto('/professor');
  await page.getByRole('button', { name: '7º ano B' }).click();
  await page.locator('#ativ-disc').selectOption('geo');
  await expect(page.locator('#ativ-disc option[value=mat]')).toHaveCount(0);
  await page.locator('#ativ-titulo').fill('Estudar clima');
  await page.locator('#ativ-prazo').fill('2027-02-01T09:15');
  await page.getByText('Salvar atividade').click();
  await expect(page.getByText(/publicada para a turma/)).toBeVisible();
  expect(gravacoes.at(-1)?.corpo).toMatchObject({
    class_id: 'b',
    subject_id: 'geo',
    due_at: '2027-02-01T12:15:00.000Z',
  });
  await page.getByRole('tab', { name: 'Avisos da sala' }).click();
  await page.locator('#av-titulo').fill('Teste');
  await page.locator('#av-corpo').fill('Mensagem para a sala');
  await page.getByText('Publicar aviso').click();
  await expect(page.getByText('Aviso publicado.')).toBeVisible();
  expect(gravacoes.at(-1)?.corpo).toMatchObject({ p_turmas: ['b'], p_global: false });
  expect(erros).toEqual([]);
});

test('conta inativa não acessa o painel', async ({ page }) => {
  await escola(page, 'student', false);
  await page.goto('/');
  await expect(page.getByRole('alert')).toContainText('desativada');
  await expect(page.getByText('Mapa do Brasil')).toHaveCount(0);
});

test('a direção cadastra uma grade que o aluno consegue consultar', async ({ page }) => {
  const { erros, gravacoes, dados } = await escola(page, 'admin');
  await page.goto('/admin');
  await page.getByRole('tab', { name: 'Horários' }).click();
  await page.getByRole('combobox', { name: 'Turma' }).selectOption('b');
  await page.getByText('Adicionar aula').click();
  await page.getByLabel('Início', { exact: true }).fill('07:00');
  await page.getByLabel('Fim', { exact: true }).fill('07:50');
  const disciplinas = page.getByLabel(/Disciplina de/);
  for (let i = 0; i < 5; i++) await disciplinas.nth(i).fill(i === 0 ? 'Robótica' : 'MAT');
  await page.getByLabel('Professor de Segunda-feira').fill('Lucas');
  await page.getByText('Adicionar intervalo').click();
  await page.getByLabel('Fim', { exact: true }).last().fill('08:10');
  await page.getByText('Salvar grade de 7º ano B').click();
  await expect(page.getByText('Grade de 7º ano B atualizada.')).toBeVisible();
  expect(gravacoes.at(-1)?.corpo.grade[1].horario).toBe('07:50–08:10');
  dados.class_schedules = [gravacoes.at(-1)?.corpo];
  dados.profiles[0].role = 'student';
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto('/horario');
  await expect(page.getByText('Robótica').first()).toBeVisible();
  await expect(page.getByText('Lucas').first()).toBeVisible();
  await page.getByRole('tab', { name: 'Ter' }).click();
  await expect(page.getByText('MAT').first()).toBeVisible();
  expect(erros).toEqual([]);
});

test('desempenho filtra ano, turma e tipo também no resumo por matéria', async ({ page }) => {
  const { erros } = await escola(page);
  await page.goto('/desempenho');
  await expect(page.getByText('0 de 3 atividades concluídas')).toBeVisible();
  await page.getByLabel('Ano da entrega').selectOption('2026');
  await expect(page.getByText('0 de 1 atividade concluída')).toBeVisible();
  await page.getByLabel('Tipo', { exact: true }).selectOption('trabalho');
  await expect(page.getByText('Nenhuma matéria com atividades publicadas.')).toBeVisible();
  expect(erros).toEqual([]);
});

test('o quadro de trabalhos preserva o andamento escolhido', async ({ page }) => {
  const { erros, gravacoes } = await escola(page);
  await page.goto('/trabalhos');
  await page.getByLabel('Andamento de Pesquisa em grupo').selectOption('em_andamento');
  await expect(page.getByLabel('Andamento de Pesquisa em grupo')).toHaveValue('em_andamento');
  await page.getByRole('button', { name: 'Quadro' }).click();
  await expect(page.getByRole('link', { name: 'Pesquisa em grupo' })).toBeVisible();
  await expect(page.getByLabel('Mover Pesquisa em grupo')).toHaveValue('em_andamento');
  expect(gravacoes.at(-1)?.corpo).toMatchObject({ personal_status: 'em_andamento', completed_at: null, user_id: 'eu' });
  expect(erros).toEqual([]);
});

test('falha na preferência de turma não exibe atividades de outras salas', async ({ page }) => {
  const { erros } = await escola(page);
  await page.route('https://escola.test/rest/v1/user_preferences**', (r) =>
    r.fulfill({ status: 400, json: { message: 'indisponível' } }),
  );
  await page.goto('/licoes');
  await expect(page.getByRole('alert')).toContainText('carregar suas turmas');
  await expect(page.getByText('Mapa do Brasil')).toHaveCount(0);
  expect(erros).toEqual([]);
});

test('as telas principais cabem em um celular estreito', async ({ page }) => {
  const { erros } = await escola(page);
  await page.setViewportSize({ width: 320, height: 720 });
  for (const rota of [
    '/',
    '/licoes',
    '/trabalhos',
    '/provas',
    '/calendario',
    '/avisos',
    '/turmas',
    '/desempenho',
    '/notificacoes',
  ]) {
    await page.goto(rota);
    await expect(page.locator('main h1').first()).toBeVisible();
    await expect(page.locator('main [role=alert]')).toHaveCount(0);
    const largura = await page.evaluate(() => document.documentElement.scrollWidth);
    expect.soft(largura, rota).toBeLessThanOrEqual(320);
    if (process.env.CAPTURAS)
      await page.screenshot({ path: process.env.CAPTURAS + '/' + (rota.slice(1) || 'painel') + '.png' });
  }
  expect(erros).toEqual([]);
});

test('demonstração funciona sem enviar pedidos ao banco', async ({ page }) => {
  const chamadas: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('escola.test')) chamadas.push(r.url());
  });
  await page.goto('/');
  await page.getByRole('link', { name: 'Abrir demonstração' }).click();
  await page.getByText('Detalhes', { exact: true }).first().click();
  await expect(page.getByText(/Desenhe duas figuras/)).toBeVisible();
  await page.getByText('Concluir', { exact: true }).first().click();
  await page.getByRole('button', { name: 'Concluídas', exact: true }).click();
  await expect(page.getByRole('listitem')).toHaveCount(1);
  await page.getByRole('button', { name: 'Reiniciar' }).click();
  await expect(page.getByRole('listitem')).toHaveCount(3);
  expect(chamadas).toEqual([]);
});

test('pedido docente é enviado no cadastro mesmo sem sessão imediata', async ({ page }) => {
  let metadata;
  await page.route('https://escola.test/**', async (route) => {
    const req = route.request();
    if (req.url().includes('list_signup_classes')) return route.fulfill({ json: salas });
    if (req.url().includes('/auth/v1/signup')) {
      metadata = req.postDataJSON().data;
      return route.fulfill({ json: { id: 'docente', email: 'docente@example.org' } });
    }
    return route.fulfill({ status: 400, json: {} });
  });
  await page.goto('/professores?modo=criar');
  await page.locator('#prof-nome').fill('Docente de teste');
  await page.locator('#prof-materia').fill('Ciências');
  await page.locator('#prof-email-novo').fill('docente@example.org');
  await page.locator('#prof-senha-nova').fill('ExemploLocal123');
  await page.getByRole('button', { name: '7º', exact: true }).click();
  await page.getByRole('button', { name: '7º ano B' }).click();
  await page.getByRole('button', { name: 'Enviar solicitação de acesso' }).click();
  await expect(page.getByText(/Verifique seu e-mail/)).toBeVisible();
  expect(metadata).toMatchObject({ solicitacao_docente: { materia: 'Ciências', salas: ['b'] } });
});

test('aviso de cadastro recusado não redireciona para a área do aluno', async ({ page }) => {
  const { dados } = await escola(page, 'student', true, 'docente@example.org');
  dados.teacher_requests = [{ user_id: 'eu', status: 'rejeitado' }];
  dados.profiles[0].profile_completed_at = null;
  await page.goto('/');
  await expect(page.getByText('Solicitação não aprovada')).toBeVisible();
});

test('as páginas restantes abrem no modo escuro sem exceções', async ({ page }) => {
  const { erros } = await escola(page);
  await page.emulateMedia({ colorScheme: 'dark' });
  for (const rota of [
    '/turmas/b',
    '/disciplinas',
    '/busca?q=mapa',
    '/conquistas',
    '/perfil',
    '/configuracoes',
    '/tutor',
  ]) {
    await page.goto(rota);
    await expect(page.locator('main h1').first()).toBeVisible();
    await expect(page.getByText('Não foi possível abrir esta página'), rota).toHaveCount(0);
    await expect(page.locator('html')).toHaveClass(/dark/);
  }
  expect(erros).toEqual([]);
});

test('notificações abrem o aviso da outra sala e o evento mesmo fora do mês atual', async ({ page }) => {
  const { erros, dados } = await escola(page);
  dados.notifications[0].announcement_id = '0';
  dados.notifications[1].event_id = 'ev';
  dados.events[0].starts_at = '2027-03-01T15:00:00Z';
  await page.goto('/notificacoes');
  await page.getByRole('link', { name: 'Abrir Recado 0', exact: true }).click();
  await expect(page.getByText('Apenas A')).toBeVisible();
  await expect(page.getByText('Apenas B')).toHaveCount(0);
  await page.getByRole('link', { name: /Voltar ao mural/ }).click();
  await expect(page.getByText('Apenas B')).toBeVisible();
  await expect(page.getByText('Apenas A')).toHaveCount(0);
  await page.goto('/notificacoes');
  await page.getByRole('link', { name: 'Abrir Recado 1', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Reunião da escola' })).toBeVisible();
  await expect(page.getByText('Pátio')).toBeVisible();
  await expect(page.getByText(/01\/03\/2027.*12:00/)).toBeVisible();
  expect(erros).toEqual([]);
});

test('a direção agenda, corrige e cancela um evento sem apagar o histórico', async ({ page }) => {
  const { erros, dados, gravacoes } = await escola(page, 'admin');
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/admin');
  await page.getByRole('tab', { name: 'Eventos' }).click();
  await page.getByLabel('Nome do evento').fill('Feira de ciências');
  await page.getByLabel('Público').selectOption('b');
  await page.getByLabel('Início', { exact: true }).fill('2027-02-01T09:30');
  await page.getByLabel('Término (opcional)').fill('2027-02-01T09:00');
  await page.getByText('Publicar evento').click();
  await expect(page.getByRole('alert')).toContainText('posterior ao início');
  await page.getByLabel('Término (opcional)').fill('2027-02-01T10:00');
  await page.getByText('Publicar evento').click();
  await expect(page.getByText('Evento publicado no calendário.')).toBeVisible();
  expect(gravacoes.at(-1)?.corpo).toMatchObject({ class_id: 'b', starts_at: '2027-02-01T12:30:00.000Z' });
  const linha = page.getByRole('listitem').filter({ hasText: 'Feira de ciências' });
  await linha.getByRole('button', { name: 'Editar' }).click();
  await expect(page.getByLabel('Início', { exact: true })).toHaveValue('2027-02-01T09:30');
  await page.getByLabel('Local (opcional)').fill('Biblioteca');
  await page.getByText('Salvar alterações').click();
  await expect(linha.getByText('Biblioteca')).toBeVisible();
  page.once('dialog', (dialog) => dialog.accept());
  await linha.getByRole('button', { name: 'Cancelar evento' }).click();
  await expect(page.getByText(/Evento cancelado. Você pode/)).toBeVisible();
  await expect(linha).toHaveCount(0);
  await page.getByLabel('Exibir eventos').selectOption('cancelados');
  await expect(linha.getByText('Reativar evento')).toBeVisible();
  dados.profiles[0].role = 'student';
  await page.goto('/calendario?evento=feira');
  await expect(page.getByText('Este evento foi cancelado.')).toBeVisible();
  await page.getByText('Voltar ao calendário', { exact: false }).click();
  await expect(page.getByText(/Feira de ciências/)).toHaveCount(0);
  expect(erros).toEqual([]);
});

test('o cadastro identifica duas salas com a mesma letra pelo nome completo e ID', async ({ page }) => {
  let metadata: unknown;
  await page.route('https://fonts.**', (r) => r.abort());
  await page.route('https://escola.test/**', async (route) => {
    const req = route.request();
    if (req.url().includes('turmas_disponiveis'))
      return route.fulfill({
        json: [
          { id: 'manha', name: '7º ano A · manhã', school_year: 7 },
          { id: 'tarde', name: '7º ano A · tarde', school_year: 7 },
          { id: 'sala-e', name: '8º ano E', school_year: 8 },
        ],
      });
    if (req.url().includes('/auth/v1/signup')) {
      metadata = req.postDataJSON().data;
      return route.fulfill({ json: { id: 'aluno' } });
    }
    return route.fulfill({ status: 400, json: {} });
  });
  await page.goto('/entrar?modo=criar');
  await page.locator('#nome').fill('Ana Teste');
  await page.locator('#nick').fill('ana.teste');
  await page.locator('#senha').fill('TesteLocal123');
  await page.getByRole('button', { name: '8º', exact: true }).click();
  await page.getByRole('button', { name: '8º ano E' }).click();
  await page.getByRole('button', { name: '7º', exact: true }).click();
  const enviar = page.locator('button[type=submit]').filter({ hasText: 'Criar conta' });
  await enviar.click();
  await expect(page.getByText('Escolha o ano e a sala.')).toBeVisible();
  expect(metadata).toBeUndefined();
  await page.getByRole('button', { name: '7º ano A · tarde' }).click();
  await enviar.click();
  await expect(page.getByText(/Cadastro sem sessão/)).toBeVisible();
  expect(metadata).toMatchObject({ username: 'ana.teste', class_id: 'tarde' });
});

test('a escola recebe o pedido, aprova e transfere o aluno para a sala seguinte', async ({ page }) => {
  const { erros, dados, gravacoes } = await escola(page);
  dados.class_memberships = [];
  dados.user_preferences = [];
  dados.turmas_disponiveis = salas.map((t) => ({ ...t, requires_approval: true }));
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/turmas');
  await page.getByRole('button', { name: /6º ano/ }).click();
  await page.getByText('Solicitar entrada').click();
  await expect(page.getByText(/Pedido enviado para 6º ano A/)).toBeVisible();
  await expect(page.getByText('Aguardando aprovação da direção')).toBeVisible();
  await expect(page.getByText('Ver turma', { exact: true })).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('Aguardando aprovação da direção')).toBeVisible();
  dados.profiles[0].role = 'admin';
  await page.goto('/admin');
  await page.getByRole('tab', { name: 'Matrículas' }).click();
  await expect(page.getByRole('heading', { name: 'Ana Lima' })).toBeVisible();
  await page.getByLabel('Buscar aluno').fill('ana');
  page.on('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: 'Aprovar', exact: true }).click();
  await expect(page.getByText('Acesso de Ana Lima liberado.')).toBeVisible();
  expect(gravacoes.at(-1)?.corpo).toMatchObject({ p_matricula: 'pedido', p_versao: agora, p_acao: 'ativar' });
  await page.getByRole('button', { name: 'Transferir' }).click();
  await page.getByLabel('Nova turma de Ana Lima').selectOption('b');
  await page.getByRole('button', { name: 'Confirmar transferência' }).click();
  await expect(page.getByText(/Transferência de Ana Lima para 7º ano B concluída/)).toBeVisible();
  expect(gravacoes.at(-1)?.corpo).toMatchObject({ p_matricula: 'pedido', p_destino: 'b', p_acao: 'transferir' });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  dados.profiles[0].role = 'student';
  await page.goto('/turmas');
  await expect(page.getByText('Turma principal: 7º ano B')).toBeVisible();
  await page.getByRole('button', { name: /6º ano/ }).click();
  await expect(page.getByText(/Vínculo encerrado/)).toBeVisible();
  await expect(page.getByText('Solicitar entrada')).toHaveCount(0);
  expect(erros).toEqual([]);
});

// Cobre os modos claro e escuro em tamanhos de tela e estados de sessão distintos.
for (const modo of ['light', 'dark'] as const) {
  for (const rota of [
    '/inicio',
    '/',
    '/licoes',
    '/calendario',
    '/admin',
    '/configuracoes',
    '/turmas',
    '/notificacoes',
    '/trabalhos',
    '/provas',
    '/desempenho',
    '/avisos',
    '/demonstracao',
    '/entrar',
    '/professores',
    '/conquistas',
    '/professor',
    '/representante',
    '/turmas/b',
    '/disciplinas',
    '/busca?q=mapa',
    '/perfil',
    '/horario',
    '/licoes/Mapa',
    '/tutor',
    '/admin?aba=matriculas',
    '/admin?aba=horarios',
    '/admin?aba=eventos',
    '/admin?aba=disciplinas',
    '/admin?aba=representantes',
    '/admin?aba=atividades',
    '/admin?aba=avisos',
    '/admin?aba=professores',
  ]) {
    test('acessibilidade ' + modo + ' ' + rota, async ({ page }) => {
      await page.emulateMedia({ colorScheme: modo, reducedMotion: 'reduce' });
      if (modo === 'dark') await page.setViewportSize({ width: 375, height: 812 });
      if (rota === '/inicio' || rota === '/entrar' || rota === '/professores') {
        await page.route('https://fonts.**', (r) => r.abort());
        await page.route('https://escola.test/**', (r) => r.fulfill({ json: salas }));
      } else {
        const { dados } = await escola(
          page,
          rota.startsWith('/admin') ? 'admin' : rota === '/professor' ? 'teacher' : 'student',
        );
        if (rota === '/representante')
          dados.class_representatives = [{ class_id: 'b', user_id: 'eu', classes: salas[1] }];
      }
      await page.goto(rota === '/inicio' ? '/' : rota);
      await expect(page.locator('main h1').first()).toBeVisible();
      await expect(page.locator('[role=status].animate-pulse')).toHaveCount(0);
      await expect(page.getByText('Não foi possível abrir esta página')).toHaveCount(0);
      if (rota.startsWith('/admin?')) {
        await expect(page.getByRole('tab', { selected: true })).not.toHaveText('Turmas');
        if (modo === 'dark')
          expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
      }
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(
        violations.map((v) => ({
          regra: v.id,
          problema: v.help,
          exemplos: v.nodes.slice(0, 3).map((n) => [n.target, n.failureSummary]),
        })),
      ).toEqual([]);
    });
  }
}

test('o tema da conta acompanha cabeçalho, configurações, sistema e nova visita', async ({ page }) => {
  const { dados, erros } = await escola(page);
  await page.emulateMedia({ colorScheme: 'light' });
  dados.profiles[0].tema = 'escuro';
  await page.goto('/configuracoes?aba=aparencia');
  await expect(page.getByLabel('Escuro', { exact: true })).toBeChecked();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.getByRole('button', { name: 'Ativar tema claro' }).click();
  await expect(page.getByLabel('Claro', { exact: true })).toBeChecked();
  await expect(page.getByLabel('Claro', { exact: true })).toBeEnabled();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Ativar tema escuro' })).toBeVisible();
  await page.getByLabel('Igual ao sistema').check();
  await expect(page.getByLabel('Igual ao sistema')).toBeChecked();
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveClass(/dark/);
  expect(dados.profiles[0].tema).toBe('sistema');
  expect(erros).toEqual([]);
});

test('listas mantêm os filtros ao recarregar e voltar dos detalhes', async ({ page }) => {
  const { erros } = await escola(page);
  await page.goto('/licoes');
  await page.getByRole('combobox', { name: 'Disciplina', exact: true }).selectOption('geo');
  await page.getByLabel('Ano da entrega').selectOption('2027');
  await page.getByLabel('Situação').selectOption('pendente');
  await expect(page.getByLabel('Ano da entrega')).toHaveValue('2027');
  await expect(page.getByLabel('Situação')).toHaveValue('pendente');
  await expect(page.getByText('Detalhes')).toHaveCount(1);
  await page.getByText('Detalhes').click();
  await page.getByRole('link', { name: '← Lições de casa' }).click();
  await page.reload();
  await expect(page.getByRole('combobox', { name: 'Disciplina', exact: true })).toHaveValue('geo');
  await expect(page.getByLabel('Ano da entrega')).toHaveValue('2027');
  await expect(page.getByLabel('Situação')).toHaveValue('pendente');
  await page.goto('/trabalhos');
  await page.getByRole('button', { name: 'Quadro' }).click();
  await expect(page.getByRole('button', { name: 'Quadro' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('link', { name: 'Pesquisa em grupo' }).click();
  await page.getByRole('link', { name: '← Trabalhos' }).click();
  await expect(page.getByRole('button', { name: 'Quadro' })).toHaveAttribute('aria-pressed', 'true');
  await page.goto('/provas');
  await page.getByLabel('Filtrar por turma').selectOption('a');
  await page.getByRole('link', { name: 'Outra avaliação' }).first().click();
  await page.getByRole('link', { name: '← Provas' }).click();
  await expect(page.getByLabel('Filtrar por turma')).toHaveValue('a');
  await page.goto('/desempenho');
  await page.getByLabel('Tipo', { exact: true }).selectOption('prova');
  await expect(page.getByLabel('Tipo', { exact: true })).toHaveValue('prova');
  await page.getByRole('link', { name: 'Abrir', exact: true }).click();
  await page.getByRole('link', { name: '← Meu Desempenho' }).click();
  await expect(page.getByLabel('Tipo', { exact: true })).toHaveValue('prova');
  expect(erros).toEqual([]);
});

test('metas manuais e automáticas usam todo o histórico da conta', async ({ page }) => {
  const { dados, erros, gravacoes } = await escola(page);
  dados.user_xp_events = Array.from({ length: 1050 }, (_, i) => ({ id: i, amount: 1, user_id: 'eu' }));
  dados.user_xp_events.push({ id: 1060, amount: 300, user_id: 'outro' });
  dados.assignment_progress = Array.from({ length: 1001 }, (_, i) => ({
    user_id: 'eu',
    assignment_id: String(i),
    personal_status: 'concluida',
    completed_at: agora,
    assignments: { subject_id: i === 1000 ? 'mat' : 'geo' },
  }));
  dados.user_goals = [
    {
      id: 'materia',
      title: 'Matemática',
      user_id: 'eu',
      tracking_type: 'quantidade_atividades',
      target_count: 2,
      subject_id: 'mat',
      status: 'em_andamento',
      start_date: '2027-01-01',
    },
  ];
  await page.goto('/conquistas');
  await expect(page.getByText('1050', { exact: true })).toBeVisible();
  await expect(page.getByText('Progresso: 1 de 2 atividades')).toBeVisible();
  await page.getByRole('button', { name: 'Criar meta' }).click();
  await page.getByLabel('Título da meta').fill('Ler um livro');
  await expect(page.getByLabel('Quantidade de atividades')).toHaveCount(0);
  await page.getByLabel('Tipo de acompanhamento').selectOption('quantidade_atividades');
  await expect(page.getByLabel('Quantidade de atividades')).toBeVisible();
  await page.getByLabel('Tipo de acompanhamento').selectOption('manual');
  await page.getByRole('button', { name: 'Salvar meta' }).click();
  await expect(page.getByText('Ler um livro')).toBeVisible();
  await page.getByRole('button', { name: 'Marcar como concluída' }).click();
  await expect(page.getByText('Concluída em 04/01/2027')).toBeVisible();
  expect(gravacoes.filter((item) => item.tabela === 'user_goals')).toHaveLength(2);
  expect(erros).toEqual([]);
});

test('professor localiza rascunhos e avisos antigos em uma turma com mais de mil itens', async ({ page }) => {
  const { dados, erros } = await escola(page, 'teacher');
  await page.setViewportSize({ width: 360, height: 780 });
  dados.assignments = Array.from({ length: 1001 }, (_, i) => ({
    ...tarefa(i === 1000 ? 'Revisão de equações' : 'Aula ' + i, 'licao_casa', agora, 0),
    id: String(i),
    status: i === 1000 ? 'rascunho' : 'publicada',
  }));
  dados.announcements = Array.from({ length: 1001 }, (_, i) => ({
    ...dados.announcements[0],
    id: String(i),
    author_id: 'eu',
    title: i === 1000 ? 'Reunião de famílias' : 'Aviso ' + i,
  }));
  await page.goto('/professor');
  await expect(page.getByText('Exibindo 12 de 1001')).toBeVisible();
  await page.getByRole('button', { name: 'Mostrar mais atividades' }).click();
  await expect(page.getByText('Exibindo 24 de 1001')).toBeVisible();
  await page.getByLabel('Situação da publicação').selectOption('rascunho');
  await expect(page.getByText('Revisão de equações', { exact: true }).first()).toBeVisible();
  await page.getByLabel('Buscar atividades pelo título').fill('equacoes');
  await expect(page.getByText('Exibindo 1 de 1')).toBeVisible();
  await page.getByRole('link', { name: 'Criar atividade' }).click();
  await expect(page.getByRole('heading', { name: 'Nova atividade' })).toBeInViewport();
  await page.getByRole('tab', { name: 'Avisos da sala' }).click();
  await page.getByLabel('Buscar avisos pelo título').fill('reuniao de familias');
  await expect(page.getByText('Reunião de famílias', { exact: true }).first()).toBeVisible();
  expect(erros).toEqual([]);
});

for (const status of [204, 400]) {
  test('saída remove a sessão local com resposta ' + status + ' do servidor', async ({ page }) => {
    const { erros } = await escola(page);
    let tentativas = 0;
    await page.route('https://escola.test/auth/v1/logout**', (r) => {
      tentativas++;
      return status === 204 ? r.fulfill({ status }) : r.fulfill({ status, json: { message: 'Serviço indisponível' } });
    });
    await page.goto('/');
    await page.getByRole('button', { name: 'Sair', exact: true }).click();
    if (status !== 204) {
      await expect(page.getByText(/Você saiu deste aparelho/)).toBeVisible();
      await expect(page.getByText('Mapa do Brasil')).toHaveCount(0);
      await page.getByRole('button', { name: 'Continuar' }).click();
    }
    await expect(page.getByRole('link', { name: 'Entrar', exact: true }).first()).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('sb-escola-auth-token'))).toBeNull();
    expect(tentativas).toBe(1);
    expect(erros).toEqual([]);
  });
}

test('a escolha do professor sobrevive à recarga e ignora a preferência antiga compartilhada', async ({ page }) => {
  const { erros } = await escola(page, 'teacher');
  await page.addInitScript(() => localStorage.setItem('turma-professor-selecionada', 'b'));
  await page.goto('/professor');
  await expect(page.getByRole('button', { name: '6º ano A' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: '7º ano B' }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: '7º ano B' })).toHaveAttribute('aria-pressed', 'true');
  expect(erros).toEqual([]);
});

test('a turma mostra a entrega posterior a mil registros e mantém a aba ao voltar', async ({ page }) => {
  const { dados, erros } = await escola(page);
  dados.assignments = [
    ...Array.from({ length: 1001 }, (_, i) => ({
      ...tarefa('Exercício ' + i, 'licao_casa', '2026-10-10T18:00:00Z'),
      id: String(i),
    })),
    ...dados.assignments,
  ];
  await page.goto('/turmas/b');
  await expect(page.getByText('Mapa do Brasil')).toBeVisible();
  await page.getByRole('tab', { name: 'Lições de casa' }).click();
  await expect(page.getByText('Mapa do Brasil')).toBeVisible();
  await page.getByLabel('Ano da entrega').selectOption('2027');
  await page.getByText('Mapa do Brasil').click();
  await page.getByRole('link', { name: '← Voltar à turma' }).click();
  await expect(page.getByRole('tab', { name: 'Lições de casa' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByLabel('Ano da entrega')).toHaveValue('2027');
  await expect(page.getByText('Antiga lição')).toHaveCount(0);
  await page.getByRole('tab', { name: 'Avisos' }).click();
  await expect(page.getByRole('link', { name: 'Geral da escola' })).toBeVisible();
  await page.getByRole('link', { name: 'Ver todos os avisos' }).click();
  await expect(page).toHaveURL(/avisos\?turma=b/);
  await expect(page.getByText('Apenas B')).toBeVisible();
  await expect(page.getByText('Apenas A')).toHaveCount(0);
  expect(erros).toEqual([]);
});

test('listas longas abrem em partes, mantêm o ponto de retorno e filtram todo o ano', async ({ page }) => {
  const { dados, erros } = await escola(page);
  dados.assignments = Array.from({ length: 1001 }, (_, i) => ({
    ...tarefa('Lição ' + (i + 1), 'licao_casa', '2027-02-20T17:00:00Z'),
    id: String(i + 1),
    subject_id: i === 1000 ? 'mat' : 'geo',
    subjects: materias[i === 1000 ? 0 : 1],
  }));
  await page.goto('/licoes');
  await expect(page.getByText('Exibindo 30 de 1001')).toBeVisible();
  await expect(page.getByText('Detalhes')).toHaveCount(30);
  await page.getByRole('button', { name: 'Mostrar mais lições' }).click();
  await expect(page.getByText('Detalhes')).toHaveCount(60);
  await expect(page.locator('li').filter({ hasText: 'Lição 31' })).toBeFocused();
  await page.getByRole('link', { name: 'Lição 52', exact: true }).click();
  await page.getByRole('link', { name: '← Lições de casa' }).click();
  await expect(page.getByText('Exibindo 60 de 1001')).toBeVisible();
  await expect(page.locator('li').filter({ hasText: 'Lição 52' })).toBeFocused();
  await expect(page.getByRole('link', { name: 'Lição 52', exact: true })).toBeInViewport();
  await page.getByRole('combobox', { name: 'Disciplina', exact: true }).selectOption('mat');
  await expect(page.getByRole('link', { name: 'Lição 1001', exact: true })).toBeVisible();
  await expect(page.getByText('Detalhes')).toHaveCount(1);
  expect(erros).toEqual([]);
});

test('docente consulta o resultado de uma aprovação na mesma sessão', async ({ page }) => {
  const { dados, erros } = await escola(page, 'student', true, 'docente@example.org');
  dados.teacher_requests = [{ user_id: 'eu', status: 'pendente', full_name: 'Ana Lima' }];
  await page.goto('/professor');
  await expect(page.getByRole('heading', { name: 'Solicitação em análise' })).toBeVisible();
  dados.profiles[0].role = 'teacher';
  dados.teacher_requests[0].status = 'aprovado';
  await page.getByRole('button', { name: 'Verificar aprovação' }).click();
  await expect(page.getByText('Planejamento de Ana')).toBeVisible();
  expect(erros).toEqual([]);
});

test('a busca acessa mais de mil títulos sem perder o ponto de retorno', async ({ page }) => {
  const { dados, erros } = await escola(page);
  dados.assignments = Array.from({ length: 1003 }, (_, i) =>
    tarefa('Estudo' + i + ' de frações', 'licao_casa', '2027-02-03T14:00:00Z'),
  );
  await page.goto('/busca?q=fracoes');
  await expect(page.getByText('1003 resultados para “fracoes”.')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Atividades' }).getByRole('link')).toHaveCount(30);
  await page.getByRole('button', { name: 'Mostrar mais atividades' }).click();
  await page.getByText('Estudo51 de frações', { exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Estudo51 de frações' })).toBeVisible();
  await page.getByRole('link', { name: 'Voltar à busca' }).click();
  await expect(page.locator('main li:focus')).toContainText('Estudo51 de frações');
  await expect(page.locator('#busca-global')).toHaveValue('fracoes');
  await page.reload();
  await expect(page.getByText('Exibindo 60 de 1003')).toBeVisible();
  expect(erros).toEqual([]);
});

test('a busca sem acento no celular abre a disciplina de outra turma, o evento e o aviso certos', async ({ page }) => {
  const { dados, erros } = await escola(page);
  dados.events[0].cancelled_at = agora;
  dados.announcements[0].title = 'Reunião de famílias';
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/');
  const campo = page.locator('#busca-global');
  await campo.fill('matematica');
  await page.getByRole('button', { name: 'Pesquisar', exact: true }).click();
  await page.getByRole('link', { name: 'Matemática', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Matemática' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Geografia' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: '6º ano A', exact: true })).toBeVisible();
  await campo.fill('reuniao');
  await campo.press('Enter');
  await expect(page.getByText('2 resultados para “reuniao”.')).toBeVisible();
  await page.getByRole('link', { name: /Reunião da escola.*Cancelado/ }).click();
  await expect(page.getByText('Este evento foi cancelado.')).toBeVisible();
  await page.getByRole('link', { name: 'Voltar à busca' }).click();
  await page.getByRole('link', { name: /Reunião de famílias/ }).click();
  await expect(page.getByText('Mensagem', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Voltar à busca' }).click();
  await expect(campo).toHaveValue('reuniao');
  await campo.fill('C++');
  await campo.press('Enter');
  await expect(page.getByText('0 resultados para “C++”.')).toBeVisible();
  await expect(page.getByText('Reunião da escola')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  expect(erros).toEqual([]);
});

test('o modelo de grade mantém a origem e exige revisão antes de publicar no destino', async ({ page }) => {
  const { dados, gravacoes, erros } = await escola(page, 'admin');
  const dias = Array.from({ length: 5 }, () => ({ materia: 'Ciências', professor: 'Joana' }));
  dados.class_schedules = [
    {
      class_id: 'a',
      grade: [
        { tipo: 'aula', numero: 1, horario: '07:15–08:00', dias },
        { tipo: 'intervalo', horario: '08:00–08:15' },
      ],
    },
  ];
  await page.setViewportSize({ width: 350, height: 800 });
  await page.goto('/admin?aba=horarios');
  await page.getByRole('combobox', { name: 'Turma', exact: true }).selectOption('b');
  await page.getByText('Usar a grade de outra turma').click();
  await page.getByLabel('Turma de origem').selectOption('a');
  await page.getByLabel('Incluir as disciplinas da grade').check();
  await page.getByRole('button', { name: 'Carregar modelo' }).click();
  await expect(page.getByText(/Modelo carregado/)).toBeVisible();
  await expect(page.getByLabel('Disciplina de Segunda-feira')).toHaveValue('Ciências');
  await expect(page.getByLabel('Professor de Segunda-feira')).toHaveValue('');
  await expect(page.getByLabel('Início', { exact: true }).first()).toHaveValue('07:15');
  expect(gravacoes.filter((g) => g.tabela === 'class_schedules')).toHaveLength(0);
  page.once('dialog', (d) => d.dismiss());
  await page.getByRole('tab', { name: 'Turmas', exact: true }).click();
  await expect(page.getByRole('tab', { name: 'Horários' })).toHaveAttribute('aria-selected', 'true');
  await page.getByLabel('Professor de Segunda-feira').fill('Fernando');
  await page.getByText('Salvar grade de 7º ano B').click();
  await expect(page.getByText('Grade de 7º ano B atualizada.')).toBeVisible();
  const escrita = gravacoes.filter((g) => g.tabela === 'class_schedules');
  expect(escrita).toHaveLength(1);
  expect(escrita[0].corpo.class_id).toBe('b');
  expect(escrita[0].corpo.grade[0].dias[0]).toEqual({ materia: 'Ciências', professor: 'Fernando' });
  expect(escrita[0].corpo.grade[0].dias[1].professor).toBe('');
  expect(dados.class_schedules[0].grade[0].dias[0].professor).toBe('Joana');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(350);
  expect(erros).toEqual([]);
});

test('a direção edita a disciplina, corrige o professor e copia só as matérias ausentes', async ({ page }) => {
  const { dados, erros, gravacoes } = await escola(page, 'admin');
  dados.class_subjects.push({
    ...dados.class_subjects[1],
    id: 'vinculo-2',
    class_id: 'a',
    classes: salas[0],
    teacher_name: 'Lúcia',
  });
  dados.class_subjects[1].teacher_name = 'Felipe';
  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto('/admin?aba=disciplinas');
  await page.getByLabel('Criar ou editar disciplina').selectOption('mat');
  await page.getByLabel('Nome da disciplina').fill('Matemática aplicada');
  await page.getByRole('button', { name: 'Salvar disciplina' }).click();
  await expect(page.getByText('Disciplina atualizada.')).toBeVisible();
  await page.getByLabel('Turma de destino').selectOption('a');
  await page.getByRole('button', { name: 'Editar professor de Matemática aplicada' }).click();
  await page.getByLabel('Professor de Matemática aplicada').fill('Marina');
  await page.getByRole('button', { name: 'Salvar professor' }).click();
  await expect(page.getByText('Marina', { exact: true })).toBeVisible();
  await page.getByLabel('Turma de destino').selectOption('b');
  await page.getByText('Copiar disciplinas de outra turma').click();
  await page.getByLabel('Turma de origem').selectOption('a');
  const adicionar = page.getByRole('button', { name: 'Adicionar 1 disciplina em 7º ano B' });
  await expect(adicionar).toBeVisible();
  expect(dados.class_subjects).toHaveLength(3);
  await adicionar.click();
  await expect(page.getByText('Vínculos de 7º ano B (2)')).toBeVisible();
  await expect(page.getByText('Felipe', { exact: true })).toBeVisible();
  await expect(page.getByText('Professor não informado')).toBeVisible();
  expect(dados.class_subjects[0].teacher_name).toBe('Marina');
  expect(dados.class_subjects[2].teacher_name).toBe('Lúcia');
  expect(gravacoes.at(-1)).toEqual({ tabela: 'class_subjects', corpo: [{ class_id: 'b', subject_id: 'mat' }] });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  expect(erros).toEqual([]);
});

test('uma edição de professor desatualizada preserva o nome salvo pela outra pessoa', async ({ page }) => {
  const { dados, erros } = await escola(page, 'admin');
  await page.goto('/admin?aba=disciplinas');
  await page.getByLabel('Turma de destino').selectOption('a');
  await page.getByRole('button', { name: 'Editar professor de Matemática' }).click();
  await page.getByLabel('Professor de Matemática').fill('Lucas');
  dados.class_subjects[0].teacher_name = 'Júlia';
  await page.getByRole('button', { name: 'Salvar professor' }).click();
  await expect(page.getByRole('alert')).toContainText('Outra pessoa alterou');
  expect(dados.class_subjects[0].teacher_name).toBe('Júlia');
  expect(erros).toEqual([]);
});
