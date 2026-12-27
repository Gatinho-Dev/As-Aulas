-- Instalações sem a antiga turma "D" ficaram sem 6º D. Preserva as salas existentes.
insert into public.classes(name, school_year, shift) values ('6º ano D', 6, 'manha')
on conflict (name) do nothing;

-- A direção pode exigir aprovação por sala. Nenhum vínculo existente é promovido ou removido.
alter table public.classes add column if not exists requires_approval boolean not null default false;

create or replace function public.turmas_disponiveis()
returns table (id uuid, name text, school_year smallint, shift text, requires_approval boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, c.name, c.school_year, c.shift, c.requires_approval
    from public.classes c where c.active and not c.is_demo
    order by c.school_year, c.name;
$$;
revoke all on function public.turmas_disponiveis() from public;
grant execute on function public.turmas_disponiveis() to anon, authenticated;

-- Também cobre a criação de conta no Auth, em que ainda não há uma sessão do aluno.
create or replace function public.conferir_ingresso()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  aprovacao boolean;
begin
  if public.is_admin() then return new; end if;
  select c.requires_approval into aprovacao from public.classes c
    where c.id = new.class_id and c.active and not c.is_demo for share;
  if not found then
    raise exception 'Turma inválida. Escolha uma das turmas disponíveis.' using errcode = '22023';
  end if;
  if aprovacao and new.membership_status = 'ativo' then new.membership_status := 'pendente'; end if;
  return new;
end;
$$;
drop trigger if exists conferir_ingresso on public.class_memberships;
create trigger conferir_ingresso before insert on public.class_memberships
  for each row execute function public.conferir_ingresso();

-- Solicitações repetidas não reativam vínculos removidos nem liberam acesso a uma sala pendente.
create or replace function public.solicitar_turma(p_class_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare
  situacao text;
begin
  if not public.is_active_user() or exists (
    select 1 from public.class_memberships m join public.classes c on c.id = m.class_id
      where m.user_id = auth.uid() and m.membership_status = 'ativo' and c.is_demo
  ) or exists (
    select 1 from public.teacher_requests r where r.user_id = auth.uid() and r.status <> 'aprovado'
  ) then
    raise exception 'Vínculo indisponível. Consulte a direção.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.classes where id = p_class_id and active and not is_demo) then
    raise exception 'Turma inválida. Escolha uma das turmas disponíveis.' using errcode = '22023';
  end if;
  insert into public.class_memberships(user_id, class_id)
    values (auth.uid(), p_class_id)
    on conflict (user_id, class_id) do nothing;
  select m.membership_status into situacao from public.class_memberships m
    where m.user_id = auth.uid() and m.class_id = p_class_id for update;
  if situacao = 'pendente' then return situacao; end if;
  if not public.is_class_member(p_class_id) then
    raise exception 'Vínculo indisponível. Consulte a direção.' using errcode = '42501';
  end if;
  insert into public.user_preferences(user_id, preferred_class_id)
    values (auth.uid(), p_class_id)
    on conflict (user_id) do update set preferred_class_id = excluded.preferred_class_id;
  return 'ativo';
end;
$$;
revoke all on function public.solicitar_turma(uuid) from public, anon;
grant execute on function public.solicitar_turma(uuid) to authenticated;

-- Mantém a assinatura usada por clientes anteriores.
create or replace function public.escolher_minha_turma(p_class_id uuid)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  perform public.solicitar_turma(p_class_id);
end;
$$;

-- Na saída, não manter um cargo antigo nem uma preferência que aponta para a sala anterior.
create or replace function public.desvincular_aluno()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.class_representatives where user_id = old.user_id and class_id = old.class_id;
  update public.user_preferences set preferred_class_id = null
    where user_id = old.user_id and preferred_class_id = old.class_id;
  return new;
end;
$$;
drop trigger if exists desvincular_aluno on public.class_memberships;
create trigger desvincular_aluno after update of membership_status on public.class_memberships
  for each row when (old.membership_status = 'ativo' and new.membership_status <> 'ativo')
  execute function public.desvincular_aluno();

-- Confere a versão vista pela direção. Troca o vínculo, o cargo e a preferência na mesma transação.
create or replace function public.gerir_matricula(
  p_matricula uuid, p_versao timestamptz, p_acao text, p_destino uuid default null
) returns void language plpgsql security definer set search_path = '' as $$
declare
  m public.class_memberships%rowtype;
begin
  if not public.is_admin() then raise exception 'Acesso negado.' using errcode = '42501'; end if;
  select v.* into m from public.class_memberships v
    join public.classes c on c.id = v.class_id and not c.is_demo
    join public.profiles p on p.id = v.user_id and p.role = 'student' and p.active
    where v.id = p_matricula and v.updated_at = p_versao for update of v;
  if not found then raise exception 'Matrícula indisponível ou já alterada.' using errcode = '40001'; end if;

  if p_acao = 'transferir' and m.membership_status = 'ativo' then
    if p_destino = m.class_id or not exists (
      select 1 from public.classes where id = p_destino and active and not is_demo
    ) then raise exception 'Destino inválido.' using errcode = '22023'; end if;
    insert into public.class_memberships (user_id, class_id, membership_status)
      values (m.user_id, p_destino, 'ativo')
      on conflict (user_id, class_id) do update set membership_status = 'ativo';
    update public.class_memberships set membership_status = 'removido' where id = m.id;
    insert into public.user_preferences(user_id, preferred_class_id)
      values (m.user_id, p_destino)
      on conflict (user_id) do update set preferred_class_id = excluded.preferred_class_id;
  elsif p_acao = 'ativar' and m.membership_status in ('pendente','removido') and exists (
    select 1 from public.classes where id = m.class_id and active
  ) then
    update public.class_memberships set membership_status = 'ativo' where id = m.id;
    insert into public.user_preferences(user_id, preferred_class_id) values (m.user_id, m.class_id)
      on conflict (user_id) do update set preferred_class_id = excluded.preferred_class_id
      where public.user_preferences.preferred_class_id is null;
  elsif p_acao = 'remover' and m.membership_status in ('pendente','ativo') then
    update public.class_memberships set membership_status = 'removido' where id = m.id;
  else
    raise exception 'Operação inválida.' using errcode = '22023';
  end if;
end;
$$;
revoke all on function public.gerir_matricula(uuid,timestamptz,text,uuid) from public, anon;
grant execute on function public.gerir_matricula(uuid,timestamptz,text,uuid) to authenticated;

-- O cadastro de docente nasce pendente na mesma transação da conta, mesmo quando
-- Auth exige a confirmação por e-mail antes de criar uma sessão.
create or replace function public.registrar_solicitacao_docente()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  pedido jsonb := new.raw_user_meta_data -> 'solicitacao_docente';
  salas uuid[];
  anos smallint[];
begin
  if pedido is null then return new; end if;
  select array_agg(c.id), array_agg(distinct c.school_year)
    into salas, anos from public.classes c
    where c.active and not c.is_demo and c.id in (
      select value::uuid from jsonb_array_elements_text(pedido -> 'salas')
    );
  if salas is null or cardinality(salas) <> jsonb_array_length(pedido -> 'salas') then
    raise exception 'Escolha salas ativas.' using errcode = '22023';
  end if;
  insert into public.teacher_requests(user_id, full_name, subject, email_contact, years, class_ids)
  values (new.id, btrim(new.raw_user_meta_data ->> 'display_name'), btrim(pedido ->> 'materia'), new.email, anos, salas);
  return new;
end;
$$;

-- PostgreSQL executa gatilhos do mesmo tipo em ordem alfabética, após on_auth_user_created.
drop trigger if exists registrar_docente on auth.users;
create trigger registrar_docente after insert on auth.users
  for each row execute function public.registrar_solicitacao_docente();

drop policy if exists teacher_requests_update_own_pending on public.teacher_requests;
drop policy if exists teacher_requests_insert_own on public.teacher_requests;
create policy teacher_requests_insert_own on public.teacher_requests for insert to authenticated
  with check (user_id = auth.uid() and public.is_active_user() and status = 'pendente'
    and reviewed_at is null and reviewed_by is null and admin_note is null);

-- A aprovação e as edições posteriores sincronizam as salas de uma vez.
create or replace function public.sincronizar_acesso_docente()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.status <> 'aprovado' then return new; end if;
  if cardinality(new.class_ids) = 0 or cardinality(new.class_ids) <> (
    select count(*) from public.classes c where c.id = any(new.class_ids) and c.active and not c.is_demo
  ) then
    raise exception 'Escolha salas ativas.' using errcode = '22023';
  end if;
  update public.profiles set role = 'teacher', profile_completed_at = coalesce(profile_completed_at, now())
    where id = new.user_id and role in ('student', 'teacher') and active;
  if not found then raise exception 'Perfil indisponível.' using errcode = '42501'; end if;
  delete from public.teacher_classes where teacher_id = new.user_id and not (class_id = any(new.class_ids));
  insert into public.teacher_classes(teacher_id, class_id)
    select new.user_id, unnest(new.class_ids) on conflict do nothing;
  return new;
end;
$$;

drop trigger if exists sincronizar_acesso_docente on public.teacher_requests;
create trigger sincronizar_acesso_docente after update of status, class_ids on public.teacher_requests
  for each row execute function public.sincronizar_acesso_docente();

create or replace function public.remover_acesso_docente(p_user_id uuid)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Acesso negado.' using errcode = '42501'; end if;
  update public.teacher_requests set status = 'rejeitado', reviewed_by = auth.uid(), reviewed_at = now()
    where user_id = p_user_id and status = 'aprovado';
  update public.profiles set role = 'student' where id = p_user_id and role = 'teacher';
  if not found then raise exception 'Professor não encontrado.' using errcode = '22023'; end if;
  delete from public.teacher_classes where teacher_id = p_user_id;
end;
$$;

-- O aviso e todos os destinatários são gravados juntos. A RLS do usuário continua valendo.
drop policy if exists announcements_teacher_insert on public.announcements;
create policy announcements_teacher_insert on public.announcements for insert to authenticated
  with check (public.is_teacher() and author_id = auth.uid() and not is_global);

create or replace function public.publicar_aviso(
  p_titulo text, p_corpo text, p_categoria text, p_importancia text, p_global boolean, p_turmas uuid[]
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  aviso_id uuid;
begin
  if p_global then
    if not public.is_admin() then raise exception 'Acesso negado.' using errcode = '42501'; end if;
  elsif coalesce(cardinality(p_turmas), 0) = 0 or cardinality(p_turmas) <> (
    select count(*) from public.classes where id = any(p_turmas) and active and not is_demo
  ) then
    raise exception 'Escolha salas ativas.' using errcode = '22023';
  end if;
  insert into public.announcements(title, body, category, importance, is_global, author_id, status, published_at)
    values (btrim(p_titulo), btrim(p_corpo), p_categoria, p_importancia, p_global, auth.uid(), 'publicado', now())
    returning id into aviso_id;
  if not p_global then
    insert into public.announcement_targets(announcement_id, class_id)
      select aviso_id, unnest(p_turmas);
  end if;
  return aviso_id;
end;
$$;

revoke all on function public.publicar_aviso(text,text,text,text,boolean,uuid[]), public.remover_acesso_docente(uuid) from public, anon;
grant execute on function public.publicar_aviso(text,text,text,text,boolean,uuid[]), public.remover_acesso_docente(uuid) to authenticated;
grant execute on function public.list_signup_classes() to anon, authenticated;

-- completed_at::date e o início automático da meta devem usar o mesmo dia do app.
alter function public.sincronizar_conquistas() set timezone to 'America/Sao_Paulo';
alter table public.user_goals alter column start_date set default (now() at time zone 'America/Sao_Paulo')::date;

-- Uma designação antiga não dá permissão depois da saída da turma.
create or replace function public.is_class_representative(p_class_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_class_member(p_class_id) and exists (
    select 1 from public.class_representatives r
      where r.class_id = p_class_id and r.user_id = auth.uid()
  );
$$;

create or replace function public.is_any_class_representative()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.class_representatives r
      where r.user_id = auth.uid() and public.is_class_member(r.class_id)
  );
$$;

create or replace function public.is_teacher_of_class(p_class_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_teacher() and exists (
    select 1 from public.teacher_classes tc
    join public.classes c on c.id = tc.class_id
    where tc.teacher_id = auth.uid() and tc.class_id = p_class_id and c.active and not c.is_demo
  );
$$;

-- Apenas a direção vê os registros de representantes com vínculo antigo.
drop policy if exists class_representatives_select_self on public.class_representatives;
create policy class_representatives_select_self on public.class_representatives for select to authenticated
  using ((user_id = auth.uid() and public.is_class_member(class_id))
    or (public.is_admin() and not public.is_demo_class(class_id)));

-- O autor só pode gerir a publicação enquanto for responsável por todos os seus destinos.
-- A consulta lê também os destinos ocultos pela RLS após uma transferência. A condição
-- de autoria limita a verificação à própria conta. A primeira inserção ainda não tem alvos.
create or replace function public.destinos_permitidos_ao_autor(p_aviso uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select (public.is_teacher() or public.is_any_class_representative()) and not exists (
    select 1 from public.announcement_targets t
    join public.announcements a on a.id = t.announcement_id
    where a.id = p_aviso and a.author_id = auth.uid()
      and not (public.is_teacher_of_class(t.class_id) or public.is_class_representative(t.class_id))
  );
$$;
revoke all on function public.destinos_permitidos_ao_autor(uuid) from public, anon;
grant execute on function public.destinos_permitidos_ao_autor(uuid) to authenticated;

drop policy if exists announcements_teacher_select on public.announcements;
drop policy if exists announcements_representative_select on public.announcements;
drop policy if exists announcements_responsavel_select on public.announcements;
create policy announcements_responsavel_select on public.announcements for select to authenticated
  using (
    (author_id = auth.uid() and not is_global and public.destinos_permitidos_ao_autor(id))
    or exists (
      select 1 from public.announcement_targets t
      where t.announcement_id = announcements.id
        and (public.is_teacher_of_class(t.class_id) or public.is_class_representative(t.class_id))
    )
  );

drop policy if exists announcements_teacher_update on public.announcements;
drop policy if exists announcements_representative_update on public.announcements;
drop policy if exists announcements_autor_update on public.announcements;
create policy announcements_autor_update on public.announcements for update to authenticated
  using (author_id = auth.uid() and not is_global and public.destinos_permitidos_ao_autor(id))
  with check (author_id = auth.uid() and not is_global and public.destinos_permitidos_ao_autor(id));

-- A caixa de entrada e o sino só apontam para publicações que ainda podem ser abertas.
-- Os eventos cancelados conservam um detalhe que explica o cancelamento.
drop policy if exists notifications_conteudo_visivel on public.notifications;
create policy notifications_conteudo_visivel on public.notifications as restrictive for select to authenticated
  using (
    (announcement_id is null or exists (
      select 1 from public.announcements a
      where a.id = notifications.announcement_id and a.status = 'publicado'
        and a.published_at <= now() and (a.expires_at is null or a.expires_at > now())
    ))
    and (assignment_id is null or exists (
      select 1 from public.assignments a
      where a.id = notifications.assignment_id and a.status = 'publicada' and a.published_at <= now()
    ))
  );

-- Cancelar mantém o compromisso no histórico, inclusive nos links já distribuídos.
alter table public.events add column if not exists cancelled_at timestamptz;

create or replace function public.notificar_mudanca_evento()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  resumo text;
begin
  if new.cancelled_at is distinct from old.cancelled_at then
    resumo := case when new.cancelled_at is not null then 'Evento cancelado' else 'Evento reativado' end;
  elsif (new.title, new.starts_at, new.ends_at, new.location, new.description, new.link_url)
    is distinct from (old.title, old.starts_at, old.ends_at, old.location, old.description, old.link_url) then
    resumo := 'Evento atualizado';
  else
    return new;
  end if;
  insert into public.notifications(kind, title, message, link_path, class_id, event_id, dedupe_key)
    values ('evento_importante', left(resumo || ' · ' || new.title, 150),
      to_char(new.starts_at at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') ||
      coalesce(' · ' || new.location, ''), '/calendario?evento=' || new.id, new.class_id, new.id,
      'evento:' || new.id || ':' || new.updated_at);
  return new;
end;
$$;

drop trigger if exists notificar_mudanca_evento on public.events;
create trigger notificar_mudanca_evento after update on public.events
  for each row execute function public.notificar_mudanca_evento();

-- O sino precisa apenas de um número, inclusive depois de anos de notificações.
-- Executa com a RLS da sessão, sem expor títulos, destinatários ou leituras de outros perfis.
create or replace function public.total_notificacoes_nao_lidas()
returns bigint language sql stable security invoker set search_path = '' as $$
  select count(*) from public.notifications n
  join public.profiles p on p.id = auth.uid() and p.active
  where case n.kind
    when 'novo_aviso' then p.notif_avisos
    when 'evento_importante' then p.notif_eventos
    else p.notif_atividades
  end and not exists (
    select 1 from public.notification_reads r
      where r.user_id = auth.uid() and r.notification_id = n.id
  );
$$;
revoke all on function public.total_notificacoes_nao_lidas() from public, anon;
grant execute on function public.total_notificacoes_nao_lidas() to authenticated;
