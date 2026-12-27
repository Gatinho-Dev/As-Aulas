// Integração opcional. Recebe a configuração de um Supabase local descartável pela entrada padrão.
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import fs from 'node:fs';

if (process.stdin.isTTY)
  throw new Error('Use supabase status -o json | node tests/integracao-local.mjs em um ambiente de testes.');
let dados;
try {
  dados = JSON.parse(fs.readFileSync(0, 'utf8'));
} catch {
  throw new Error('A entrada precisa ser a saída JSON de supabase status.');
}
const api = dados.API_URL;
assert.ok(
  ['http://127.0.0.1:54321', 'http://localhost:54321'].includes(api),
  'Use somente um projeto local na porta 54321.',
);
const anon = dados.ANON_KEY ?? dados.PUBLISHABLE_KEY;
const servico = dados.SERVICE_ROLE_KEY ?? dados.SECRET_KEY;
assert.ok(anon && servico, 'Faltam chaves da instalação de testes.');
const client = (key = anon) =>
  createClient(api, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
const gestor = client(servico);

async function ler(req, etapa) {
  const { data, error } = await req;
  if (error) throw new Error(etapa + ' — ' + error.message);
  return data;
}

const limpar = [];
const tag = randomUUID().slice(0, 8);
const banco = client();
try {
  const iniciais = await ler(banco.rpc('turmas_disponiveis'), 'Turmas anônimas');
  assert.ok(iniciais.some((t) => t.name === '6º ano D'));
  async function salaTeste(ano, restrita) {
    const nova = await ler(
      gestor
        .from('classes')
        .insert({
          school_year: ano,
          name: 'Teste ' + ano + ' ' + tag,
          requires_approval: restrita,
        })
        .select('id,name,requires_approval')
        .single(),
      'Criar sala de teste',
    );
    limpar.push(() => gestor.from('classes').delete().eq('id', nova.id));
    return nova;
  }
  const sala = await salaTeste(7, true);
  const outra = await salaTeste(8, false);
  const todas = await ler(banco.rpc('turmas_disponiveis'), 'Listar turmas');
  assert.equal(todas.find((t) => t.id === sala.id)?.requires_approval, true);
  console.log('Acesso público às turmas OK');
  async function cadastrar(nome, dados = {}, estudante = false) {
    const email = randomUUID() + (estudante ? '@alunos.as-aulas.local' : '@example.org');
    const password = randomUUID() + 'Aa7!';
    const cli = client();
    const { user, session } = await ler(
      cli.auth.signUp({ email, password, options: { data: { display_name: nome, ...dados } } }),
      'Cadastro de teste',
    );
    assert.ok(user?.id);
    const id = user.id;
    limpar.push(() => gestor.auth.admin.deleteUser(id));
    assert.ok(session, 'O ambiente local precisa permitir sessão imediata.');
    return { id, cli, email, password };
  }
  const admin = await cadastrar('Direcao', { username: 'dir' + tag });
  await ler(gestor.from('profiles').update({ role: 'admin' }).eq('id', admin.id).select('id').single(), 'direcao');
  const docente = await cadastrar('Docente', { solicitacao_docente: { materia: 'Geografia', salas: [sala.id] } });
  const req = await ler(
    admin.cli.from('teacher_requests').select('id,class_ids,status').eq('user_id', docente.id).single(),
    'pedido docente',
  );
  assert.equal(req.status, 'pendente');
  await ler(
    admin.cli
      .from('teacher_requests')
      .update({ status: 'aprovado', reviewed_by: admin.id, reviewed_at: new Date().toISOString() })
      .eq('id', req.id)
      .select('id')
      .single(),
    'aprovar',
  );
  const salasProf = await ler(
    docente.cli.from('teacher_classes').select('class_id,classes(name)').eq('teacher_id', docente.id),
    'vínculos professor',
  );
  assert.equal(salasProf[0].class_id, sala.id);
  const { id: materia } = await ler(
    admin.cli
      .from('subjects')
      .insert({ name: 'Ciências ' + tag, color: '#365bea' })
      .select('id')
      .single(),
    'disciplina',
  );
  limpar.push(() => gestor.from('subjects').delete().eq('id', materia));
  await ler(
    admin.cli.from('class_subjects').insert({ class_id: sala.id, subject_id: materia, teacher_name: 'Docente' }),
    'vincular',
  );
  limpar.push(() => gestor.from('class_subjects').delete().eq('class_id', sala.id).eq('subject_id', materia));
  console.log('Auth, atribuição de salas e aprovação docente OK');
  const estudante = await cadastrar('Lia', { username: 'lia' + tag, class_id: sala.id }, true);
  const matricula = await ler(
    admin.cli
      .from('class_memberships')
      .select('id,membership_status,updated_at,profiles!inner(display_name, username)')
      .eq('user_id', estudante.id)
      .eq('profiles.role', 'student')
      .eq('profiles.active', true)
      .single(),
    'matriculas admin',
  );
  assert.equal(matricula.membership_status, 'pendente');
  const { id: atividade } = await ler(
    docente.cli
      .from('assignments')
      .insert({
        title: 'Atividade ' + tag,
        type: 'licao_casa',
        class_id: sala.id,
        subject_id: materia,
        due_at: new Date(Date.now() + 86400000).toISOString(),
        created_by: docente.id,
        status: 'publicada',
        published_at: new Date().toISOString(),
      })
      .select('id')
      .single(),
    'publicar atividade',
  );
  limpar.push(() => gestor.from('assignments').delete().eq('id', atividade));
  const aviso = await ler(
    docente.cli.rpc('publicar_aviso', {
      p_titulo: 'Aviso ' + tag,
      p_corpo: 'Recado da turma',
      p_categoria: 'geral',
      p_importancia: 'normal',
      p_global: false,
      p_turmas: [sala.id],
    }),
    'publicar aviso',
  );
  limpar.push(() => gestor.from('announcements').delete().eq('id', aviso));
  const tarefas = () =>
    ler(
      estudante.cli
        .from('assignments')
        .select(
          'id,title,subjects(name),autor:profiles!assignments_created_by_fkey(display_name,avatar_path,accent_color)',
        )
        .eq('id', atividade),
      'consultar tarefa',
    );
  assert.deepEqual(await tarefas(), []);
  const gerir = async (m, p_acao, p_destino = null) =>
    ler(
      admin.cli.rpc('gerir_matricula', { p_matricula: m.id, p_versao: m.updated_at, p_acao, p_destino }),
      'gerir matrícula ' + p_acao,
    );
  await gerir(matricula, 'ativar');
  assert.equal((await tarefas()).length, 1);
  const recado = await ler(
    estudante.cli
      .from('announcements')
      .select(
        'id,autor:profiles!announcements_author_id_fkey(display_name),announcement_targets(class_id,classes(name))',
      )
      .eq('id', aviso)
      .single(),
    'ler aviso',
  );
  assert.equal(recado.announcement_targets[0].class_id, sala.id);
  console.log('Aluno pendente, aprovação, publicação, aviso e consulta com relacionamentos OK');
  await ler(
    estudante.cli
      .from('assignment_progress')
      .upsert(
        {
          assignment_id: atividade,
          user_id: estudante.id,
          personal_status: 'concluida',
          completed_at: new Date().toISOString(),
        },
        { onConflict: 'assignment_id,user_id' },
      ),
    'conclusão',
  );
  await ler(estudante.cli.rpc('sincronizar_conquistas'), 'conquistas');
  const contador = () => ler(estudante.cli.rpc('total_notificacoes_nao_lidas'), 'sino');
  const antes = await contador();
  assert.ok(antes >= 2);
  const notifs = await ler(
    estudante.cli.from('notifications').select('id').eq('announcement_id', aviso).single(),
    'notificação de aviso',
  );
  await ler(
    estudante.cli.from('notification_reads').insert({ user_id: estudante.id, notification_id: notifs.id }),
    'marcar como lida',
  );
  assert.equal(await contador(), antes - 1);
  const email = await ler(banco.rpc('email_de_login_por_nick', { p_nick: 'lia' + tag }), 'login pelo nick');
  assert.equal(email, estudante.email);
  await ler(estudante.cli.auth.signOut(), 'sair');
  await ler(estudante.cli.auth.signInWithPassword({ email, password: estudante.password }), 'entrar');
  console.log('Pontuação, progresso, leitura, saída e reentrada pelo nick OK');
  const evento = await ler(
    admin.cli
      .from('events')
      .insert({
        title: 'Feira de ciências ' + tag,
        category: 'evento',
        class_id: sala.id,
        created_by: admin.id,
        starts_at: new Date(Date.now() + 86400000).toISOString(),
      })
      .select('id')
      .single(),
    'Agendar evento',
  );
  limpar.push(() => gestor.from('events').delete().eq('id', evento.id));
  await ler(
    admin.cli
      .from('events')
      .update({ cancelled_at: new Date().toISOString() })
      .eq('id', evento.id)
      .select('id')
      .single(),
    'Cancelar evento',
  );
  const detalhe = await ler(
    estudante.cli.from('events').select('cancelled_at').eq('id', evento.id).single(),
    'Consultar cancelamento',
  );
  assert.ok(detalhe.cancelled_at);
  const bucket = estudante.cli.storage.from('avatars');
  const caminho = estudante.id + '/' + tag + '.png';
  const foto = fs.readFileSync(new URL('../public/logo.png', import.meta.url));
  await ler(bucket.upload(caminho, foto, { contentType: 'image/png' }), 'Gravar avatar');
  limpar.push(() => gestor.storage.from('avatars').remove([caminho]));
  const volta = await ler(bucket.download(caminho), 'Ler avatar');
  assert.deepEqual(Buffer.from(await volta.arrayBuffer()), foto);
  await ler(bucket.remove([caminho]), 'Remover avatar');
  limpar.pop();
  console.log('Cancelamento de evento e armazenamento de avatar OK');
  const atual = await ler(
    admin.cli.from('class_memberships').select('id,updated_at').eq('id', matricula.id).single(),
    'matricula',
  );
  await gerir(atual, 'transferir', outra.id);
  assert.deepEqual(await tarefas(), []);
  assert.equal(
    (await ler(estudante.cli.from('user_preferences').select('preferred_class_id').single(), 'preferência'))
      .preferred_class_id,
    outra.id,
  );
  await ler(admin.cli.rpc('remover_acesso_docente', { p_user_id: docente.id }), 'remover acesso');
  assert.deepEqual(await ler(docente.cli.from('teacher_classes').select('class_id'), 'remover salas'), []);

  console.log('Transferência e encerramento docente OK');
} finally {
  // Só os IDs gerados por esta execução. Tenta todos os passos mesmo se um deles falhar.
  for (const remover of limpar.reverse()) {
    try {
      await ler(remover(), 'Limpeza da massa de teste');
    } catch (erro) {
      console.error(erro.message);
      process.exitCode = 1;
    }
  }
}
