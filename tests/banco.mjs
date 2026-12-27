import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';

// Apenas o contrato do Supabase usado pelas migrações. Banco descartável, sem rede.
const db = new PGlite();
await db.exec(`create role authenticated; create role anon; create role service_role;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(),email text,raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth to authenticated,anon;
alter default privileges in schema public grant all privileges on tables to authenticated;
create schema storage;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid,bucket_id text,name text);
create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;`);
const dir = 'supabase/migrations/';
const arquivos = fs
  .readdirSync(dir)
  .filter((n) => n.endsWith('.sql'))
  .sort();
assert.equal(new Set(arquivos.map((n) => n.split('_')[0])).size, arquivos.length, 'Versões de migração duplicadas');
for (const name of arquivos) {
  try {
    await db.exec(fs.readFileSync(dir + name, 'utf8'));
  } catch (error) {
    throw new Error(name + ': ' + error.message);
  }
}

async function linhas(sql, params = []) {
  return (await db.query(sql, params)).rows;
}

async function usuario(email, meta = {}) {
  const id = randomUUID();
  await db.query('insert into auth.users(id, email, raw_user_meta_data) values ($1, $2, $3)', [id, email, meta]);
  return id;
}

async function entrar(id) {
  await db.exec('reset role; set role authenticated');
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
}

const salas = await linhas('select * from list_signup_classes()');
assert.equal(salas.length, 16);
const [a, b] = salas.map((t) => t.id);
const [grade] = await linhas(
  "select grade from class_schedules join classes on classes.id = class_id where name = '6º ano D'",
);
assert.equal(grade.grade.length, 6);
const admin = await usuario('direcao@example.org');
await db.query("update profiles set role='admin' where id=$1", [admin]);
const aluno = await usuario('aluno@alunos.as-aulas.local', { username: 'teste_aluno', class_id: a });
const colega = await usuario('colega@alunos.as-aulas.local', { username: 'teste_colega' });
const prof = await usuario('prof@example.org', {
  display_name: 'Docente Teste',
  solicitacao_docente: { materia: 'História', salas: [a] },
});
await entrar(aluno);
assert.equal((await linhas('select * from teacher_requests')).length, 0);
await linhas('select escolher_minha_turma($1)', [b]);
assert.equal((await linhas('select preferred_class_id from user_preferences'))[0].preferred_class_id, b);
await entrar(prof);
assert.equal((await linhas('select status from teacher_requests'))[0].status, 'pendente');
assert.deepEqual(await linhas("update teacher_requests set status='aprovado' returning status"), []);
await entrar(admin);
const aprovar =
  "update teacher_requests set status='aprovado', reviewed_by=auth.uid(), reviewed_at=now() where user_id=$1";
await linhas('update teacher_requests set class_ids=$1 where user_id=$2', [[randomUUID()], prof]);
await assert.rejects(linhas(aprovar, [prof]), /salas ativas/);
assert.equal((await linhas('select role from profiles where id=$1', [prof]))[0].role, 'student');
assert.equal((await linhas('select status from teacher_requests'))[0].status, 'pendente');
await linhas('update teacher_requests set class_ids=$1 where user_id=$2', [[a], prof]);
await linhas(aprovar, [prof]);
await linhas('update classes set active=false where id=$1', [a]);
await entrar(prof);
assert.equal((await linhas('select is_teacher_of_class($1) as ok', [a]))[0].ok, false);
await entrar(admin);
await linhas('update classes set active=true where id=$1', [a]);
await entrar(prof);
assert.equal((await linhas('select is_teacher() as ok'))[0].ok, true);
assert.deepEqual(await linhas('select class_id from teacher_classes'), [{ class_id: a }]);
await entrar(admin);
await linhas('update teacher_requests set class_ids=$1 where user_id=$2', [[b], prof]);
await entrar(prof);
assert.deepEqual(await linhas('select class_id from teacher_classes'), [{ class_id: b }]);
const publicar = "select publicar_aviso('Recado', 'Texto', 'geral', 'normal', $1, $2)";
await assert.rejects(linhas(publicar, [true, []]), /Acesso negado/);
await assert.rejects(linhas(publicar, [false, [a, b]]));
assert.equal((await linhas('select * from announcements')).length, 0);
const [{ publicar_aviso: recadoProfessor }] = await linhas(publicar, [false, [b]]);
const [{ publicar_aviso: recadoArquivado }] = await linhas(publicar, [false, [b]]);
const arquivar = "update announcements set status='arquivado' where id=$1 returning id";
assert.equal((await linhas(arquivar, [recadoArquivado])).length, 1);
await entrar(admin);
await linhas('update teacher_requests set class_ids=$1 where user_id=$2', [[a], prof]);
await entrar(prof);
assert.deepEqual(await linhas(arquivar, [recadoProfessor]), []);
assert.deepEqual(await linhas('select id from announcements where id=$1', [recadoProfessor]), []);
await entrar(admin);
await linhas('update teacher_requests set class_ids=$1 where user_id=$2', [[b], prof]);
await linhas(publicar, [true, []]);
await entrar(aluno);
assert.equal((await linhas('select * from announcements')).length, 2);
assert.equal((await linhas('select * from notifications')).length, 2);
assert.deepEqual(await linhas('select id from notifications where announcement_id=$1', [recadoArquivado]), []);
await assert.rejects(linhas(publicar, [false, [b]]));
await entrar(admin);
await linhas('select remover_acesso_docente($1)', [prof]);
assert.deepEqual(await linhas('select * from teacher_classes'), []);
assert.equal((await linhas('select role from profiles where id=$1', [prof]))[0].role, 'student');
assert.equal((await linhas('select status from teacher_requests'))[0].status, 'rejeitado');
await entrar(prof);
assert.deepEqual(await linhas(arquivar, [recadoProfessor]), []);
// Prazo e andamento pessoal, com duas contas na mesma turma e conclusões na virada do ano.
await entrar(admin);
const [{ id: disciplina }] = await linhas(
  "insert into subjects(name,color) values ('Geografia','#6655ee') returning id",
);
await linhas('insert into class_subjects(class_id,subject_id) values ($1,$2)', [b, disciplina]);
const [{ id: atividade }] = await linhas(
  `insert into assignments(title,type,class_id,subject_id,created_by,status,published_at,due_at)
  values ('Mapa','licao_casa',$1,$2,auth.uid(),'publicada','2025-01-01',now()+interval '3 days') returning id`,
  [b, disciplina],
);
await linhas("update assignments set due_at=now()+interval '7 days' where id=$1", [atividade]);
await linhas("insert into events(title,category,starts_at) values ('Reunião','reuniao',now()+interval '1 day')");
await entrar(aluno);
assert.equal((await linhas('select * from notifications where assignment_id=$1', [atividade])).length, 2);
assert.equal((await linhas('select * from events')).length, 1);
await linhas(`insert into user_goals(user_id,title,tracking_type,target_count,start_date)
  values (auth.uid(),'Meta do ano','quantidade_atividades',1,'2027-01-01')`);
await linhas(
  `insert into assignment_progress(assignment_id,user_id,personal_status,completed_at)
  values ($1,auth.uid(),'concluida','2027-01-01T02:59:59Z')`,
  [atividade],
);
await linhas('select * from sincronizar_conquistas()');
assert.equal((await linhas('select status from user_goals'))[0].status, 'em_andamento');
await linhas("update assignment_progress set completed_at='2027-01-01T03:00:00Z' where assignment_id=$1", [atividade]);
await linhas('select * from sincronizar_conquistas()');
assert.equal((await linhas('select status from user_goals'))[0].status, 'concluida');
const xp = await linhas('select * from user_xp_events');
await linhas('select * from sincronizar_conquistas()');
assert.equal((await linhas('select * from user_xp_events')).length, xp.length);
await entrar(prof);
await assert.rejects(linhas('select escolher_minha_turma($1)', [b]), /indisponível/);
await entrar(colega);
await linhas('select escolher_minha_turma($1)', [b]);
assert.deepEqual(await linhas('select * from assignment_progress'), []);
await entrar(admin);
await linhas('insert into class_representatives(class_id,user_id) values ($1,$2)', [b, aluno]);
await entrar(aluno);
assert.equal((await linhas('select is_class_representative($1) as ok', [b]))[0].ok, true);
const [{ publicar_aviso: recadoRepresentante }] = await linhas(publicar, [false, [b]]);
await entrar(admin);
await linhas("update class_memberships set membership_status='removido' where user_id=$1 and class_id=$2", [aluno, b]);
await entrar(aluno);
await assert.rejects(linhas('select escolher_minha_turma($1)', [b]), /indisponível/);
assert.deepEqual(await linhas('select * from assignments where class_id=$1', [b]), []);
assert.equal((await linhas('select is_any_class_representative() as ok'))[0].ok, false);
assert.deepEqual(await linhas('select * from class_representatives'), []);
assert.deepEqual(await linhas(arquivar, [recadoRepresentante]), []);
assert.deepEqual(await linhas('select * from announcements where id=$1', [recadoRepresentante]), []);
assert.deepEqual(await linhas('select * from notifications where class_id=$1', [b]), []);
await entrar(admin);
await linhas("update assignments set status='arquivada' where id=$1", [atividade]);
await entrar(colega);
assert.deepEqual(await linhas('select * from notifications where assignment_id=$1', [atividade]), []);
await entrar(admin);
await linhas("update assignments set status='publicada' where id=$1", [atividade]);
await entrar(aluno);
await assert.rejects(linhas("insert into events(title,category,starts_at) values ('Reunião','reuniao',now())"));
await entrar(admin);
const [{ id: encontro }] = await linhas(
  "insert into events(title,category,class_id,starts_at) values ('Feira','evento',$1,'2027-02-01 16:00Z') returning id",
  [b],
);
await linhas("update events set location='Sala B', starts_at='2027-02-02 12:00Z' where id=$1", [encontro]);
await linhas('update events set cancelled_at=now() where id=$1', [encontro]);
await entrar(aluno);
assert.deepEqual(await linhas('select * from events where id=$1', [encontro]), []);
assert.deepEqual(await linhas('select * from notifications where event_id=$1', [encontro]), []);
await entrar(colega);
const mudancas = await linhas('select title,message from notifications where event_id=$1 order by created_at', [
  encontro,
]);
assert.equal(mudancas.length, 3);
assert.equal(mudancas[1].message, '02/02/2027 09:00 · Sala B');
assert.match(mudancas[2].title, /cancelado/);
assert.deepEqual(await linhas('select * from events where id=$1 and cancelled_at is null', [encontro]), []);
await entrar(admin);
await linhas('update events set cancelled_at=null where id=$1', [encontro]);
await entrar(colega);
assert.equal((await linhas('select * from events where id=$1 and cancelled_at is null', [encontro])).length, 1);
// Para turmas com aprovação, cadastro e troca geram pedidos sem acesso aos materiais.
await entrar(admin);
await linhas('update classes set requires_approval=true where id=$1', [b]);
await db.exec("reset role; select set_config('request.jwt.claim.sub','',false)");
const novato = await usuario('novo@alunos.as-aulas.local', { username: 'estudante.novo', class_id: b });
await entrar(novato);
assert.equal(
  (await linhas('select requires_approval from turmas_disponiveis() where id=$1', [b]))[0].requires_approval,
  true,
);
const [pedido] = await linhas('select * from class_memberships');
assert.equal(pedido.membership_status, 'pendente');
assert.equal((await linhas('select solicitar_turma($1) as resultado', [b]))[0].resultado, 'pendente');
assert.deepEqual(await linhas('select * from assignments'), []);
assert.deepEqual(await linhas('select * from user_preferences'), []);
const gerir = 'select gerir_matricula($1,$2,$3,$4)';
const aprovarAluno = [pedido.id, pedido.updated_at.toISOString(), 'ativar', null];
// Mantém a precisão de microssegundos do carimbo lido pelo PostgREST.
aprovarAluno[1] = (await linhas('select updated_at::text as versao from class_memberships'))[0].versao;
await assert.rejects(linhas(gerir, aprovarAluno), /Acesso negado/);
await entrar(admin);
await linhas(gerir, aprovarAluno);
await assert.rejects(linhas(gerir, aprovarAluno), /já alterada/);
await entrar(novato);
assert.equal((await linhas('select * from assignments'))[0].id, atividade);
assert.equal((await linhas('select preferred_class_id from user_preferences'))[0].preferred_class_id, b);
await entrar(admin);
await linhas('insert into class_representatives(class_id,user_id) values ($1,$2)', [b, novato]);
const versao = (await linhas('select updated_at::text as v from class_memberships where id=$1', [pedido.id]))[0].v;
await assert.rejects(linhas(gerir, [pedido.id, versao, 'transferir', randomUUID()]), /Destino inválido/);
await linhas(gerir, [pedido.id, versao, 'transferir', a]);
await entrar(novato);
assert.equal((await linhas('select preferred_class_id from user_preferences'))[0].preferred_class_id, a);
assert.equal((await linhas('select is_class_member($1) as ok', [b]))[0].ok, false);
assert.equal((await linhas('select is_class_member($1) as ok', [a]))[0].ok, true);
assert.equal((await linhas('select is_any_class_representative() as ok'))[0].ok, false);
assert.deepEqual(await linhas('select * from assignments'), []);
await assert.rejects(linhas('select solicitar_turma($1)', [b]), /indisponível/);
// O contador considera o histórico completo e apenas as leituras e preferências da sessão.
await entrar(admin);
await linhas(
  `insert into notifications(kind,title,message,link_path,class_id,dedupe_key)
  select 'novo_aviso','Aviso','Texto','/avisos',$1,'volume:'||n from generate_series(1,1050) n`,
  [a],
);
await entrar(novato);
const totalNaoLidas = async () => Number((await linhas('select total_notificacoes_nao_lidas() as total'))[0].total);
const total = await totalNaoLidas();
assert.ok(total >= 1050);
await linhas(
  "insert into notification_reads(notification_id,user_id) select id,auth.uid() from notifications where dedupe_key like 'volume:%' limit 1010",
);
assert.equal(await totalNaoLidas(), total - 1010);
await linhas('update profiles set notif_avisos=false where id=auth.uid()');
assert.ok((await totalNaoLidas()) <= total - 1050);
await entrar(aluno);
assert.ok((await totalNaoLidas()) >= 1050);
console.log(
  arquivos.length +
    ' migrações. Turmas, grade, matrícula, aprovação, transferência, docentes, representantes, avisos, eventos, notificações, progresso, metas e XP OK.',
);
await db.close();
