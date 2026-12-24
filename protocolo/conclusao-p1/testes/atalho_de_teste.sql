-- SÓ TESTE (regressao.sh, modo adaptada). Várias suítes antigas concluem sem registrar 'recebida' (atalho). Aqui o recebimento que faltou é gravado antes,
-- em nome de quem conclui, para medir se a guarda mexe em qualquer OUTRA coisa. Nunca instalar fora do laboratório: anula a regra do recebimento.
create or replace function pts_hml._atalho_de_teste() returns trigger language plpgsql security definer set search_path = pts_hml, pg_temp as $$
begin
  if not exists (select 1 from pts_hml.ordem_atividade a where a.ordem = new.ordem and a.fase in ('recebida','sessao_iniciada') and a.por = new.por
      and a.id > coalesce((select max(b.id) from pts_hml.ordem_atividade b where b.ordem = new.ordem and b.fase in ('retomada','impedimento')), 0)) then
    insert into pts_hml.ordem_atividade (ordem, agente, fase, detalhe, sessao, por) values (new.ordem, new.agente, 'recebida', 'atalho de teste', new.sessao, new.por);
    new.id := nextval(pg_get_serial_sequence('pts_hml.ordem_atividade', 'id')); end if;   -- a conclusão já tinha número: sem isto a 'recebida' ficaria depois dela
  return new;
end $$;
create trigger _atalho_de_teste before insert on pts_hml.ordem_atividade for each row when (new.fase = 'conclusao' and new.por <> 'central') execute function pts_hml._atalho_de_teste();
