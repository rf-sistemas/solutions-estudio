-- ORD-20261228-WRX7440L · bloqueio por orçamento do dia vira ESPERA explícita, não abandono (caso real: mensagem 589). PROPOSTA, NÃO APLICADA.
-- Só acrescenta colunas e funções e troca trechos EXATOS de 4 funções lidas do próprio banco; base diferente = PARA, sem gravar nada.
-- Não muda teto, configuração, segredo, agenda nem linha existente (a 589, já devolvida, fica como está). Volta: volta.sql (devolve o texto original, byte a byte).
begin;
set local lock_timeout = '5s';
do $$ begin
  if to_regclass('joana_memoria.orc_base') is not null then raise exception 'PARAR: o pacote já está instalado'; end if;
  if to_regprocedure('joana_memoria._enc_nao_lida(text,bigint)') is null or to_regprocedure('joana_memoria._enc_comando(text)') is null or to_regprocedure('joana_memoria._enc_confirma(text)') is null
     or to_regprocedure('joana_memoria._enc_norm(text)') is null or to_regprocedure('estudio_joana.mensagem_respondida(text,bigint)') is null or to_regclass('joana_memoria.intencao_leituras') is null
  then raise exception 'PARAR: base diferente (faltam a leitura de veto v1.8.3 ou a caixa do D4 v5.5)'; end if;
end $$;

create table joana_memoria.orc_base (funcao text primary key, original text not null, instalada_md5 text, em timestamptz not null default clock_timestamp());
alter table joana_memoria.orc_base enable row level security;
revoke all on joana_memoria.orc_base from public, anon, authenticated;
alter table joana_memoria.chamadas add column orc_desde timestamptz,        -- esperando orçamento desde (nulo = não espera)
  add column orc_primeira timestamptz, add column orc_esperas int not null default 0,
  add column orc_retomada_em timestamptz,                                   -- o prazo técnico (120 s) recomeça daqui
  add column orc_encerrada_em timestamptz;                                  -- não será retomada (veto depois do pedido); NÃO quer dizer respondida

create function joana_memoria._orc_sem_saldo() returns boolean language sql stable set search_path = joana_memoria, pg_temp as $$
  select coalesce(_gasto_hoje() >= (cfg('teto_dia_usd') #>> '{}')::numeric, true) $$;   -- teto ilegível = sem saldo

-- aviso no mesmo fio, escrito pelo servidor (sem modelo). Um por mensagem, tipo e dia da Bahia; falhou, a espera continua gravada
create function joana_memoria._orc_avisar(p_protocolo text, p_seq bigint, p_tipo text, p_outra bigint default null) returns void language plpgsql security definer set search_path = joana_memoria, public, pg_temp as $$
declare hoje date := (clock_timestamp() at time zone 'America/Bahia')::date; t text;
begin
  t := case p_tipo
    when 'espera' then 'sua mensagem foi recebida, mas AINDA NÃO foi respondida: o limite de gasto autorizado para hoje acabou. Ela está guardada e volta à fila sozinha a partir de 00h00 de ' || to_char(hoje + 1, 'DD/MM') || ' (Bahia), se houver orçamento já autorizado. Não precisa reenviar.'
    when 'total' then 'sua mensagem foi recebida, mas NÃO foi respondida: o limite TOTAL de gasto autorizado acabou. Por aqui ela não volta sozinha; depende de o Renato autorizar mais orçamento.'
    when 'veto' then 'sua mensagem que esperava orçamento NÃO foi retomada, porque depois dela você escreveu outra que para, desiste ou deixa dúvida sobre o pedido. Se ainda quiser, envie o pedido de novo.'
    when 'nao_lida' then 'seu pedido que esperava orçamento NÃO foi retomado: há uma mensagem sua mais nova que não pude conferir. Se ainda quiser, envie o pedido de novo.'
    when 'venceu' then 'sua mensagem esperou orçamento por 48 horas e NÃO foi respondida por aqui. Se ainda precisar, envie de novo.' end;
  perform estudio_joana._evento(p_protocolo, 'andamento', 'servidor', 'rotina:joana-integral', 'Aviso do Estúdio: ' || t,
    jsonb_strip_nulls(jsonb_build_object('aviso_orcamento', p_tipo, 'mensagem', p_seq, 'por_mensagem', p_outra)), 'orcamento:' || p_protocolo || ':' || p_seq || ':' || p_tipo || ':' || hoje);
exception when others then raise warning 'orçamento: aviso da mensagem % não gravado (%)', p_seq, sqlerrm;
end $$;

-- a mensagem passa a esperar. A tentativa técnica que esbarrou no orçamento é devolvida: não foi falha técnica
create function joana_memoria._orc_esperar(p_protocolo text, p_seq bigint) returns boolean language plpgsql security definer set search_path = joana_memoria, public, pg_temp as $$
begin
  update chamadas set orc_desde = clock_timestamp(), orc_primeira = coalesce(orc_primeira, clock_timestamp()), orc_esperas = orc_esperas + 1, tentativas = greatest(1, tentativas - 1), lease_ate = null, motivo = 'aguardando orçamento do dia'
   where protocolo = p_protocolo and seq_origem = p_seq and concluida_em is null and devolvida_em is null and orc_encerrada_em is null and orc_desde is null;
  if not found then return false; end if;
  perform _orc_avisar(p_protocolo, p_seq, 'espera'); return true;
end $$;

-- a mensagem está nas mãos do outro caminho (ChatGPT): reservada agora, ou lida há menos de 30 min. Recebimento técnico não é resposta: passado o prazo, volta
create function joana_memoria._orc_em_outra_mao(p_protocolo text, p_seq bigint) returns boolean language sql stable security definer set search_path = joana_memoria, pg_temp as $$
  select exists (select 1 from estudio_joana.recebimento r where r.protocolo = p_protocolo and r.evento = p_seq and (r.reservado_ate > clock_timestamp() or r.confirmado_em > clock_timestamp() - interval '30 minutes')) $$;

-- C-1 (parecer D3 XJ2Y8ZFL): com mensagem posterior que a nativa não leu, só volta o que com certeza não manda fazer nada: uma pergunta simples ou um cumprimento.
-- Antes era o contrário (barrava só os comandos conhecidos) e o texto de missão, "Pode seguir", "Aprovo" ou "Abra a janela do D1" passavam. Na dúvida não volta: o custo é reenviar.
create function joana_memoria._orc_inofensiva(t text) returns boolean language sql immutable set search_path = pg_catalog, pg_temp as $$
  select n ~ '^(?:(?:oi|ola|bom dia|boa tarde|boa noite|muito obrigad[oa]|obrigad[oa]|valeu|joana)[,!. ]*)+$'
      or (n ~ '^(?:(?:oi|ola|bom dia|boa tarde|boa noite|joana)[,!. ]+)*(?:qual|quais|quem|onde|quando|quant[oa]s?|por ?que|como|o que|cade)\y[^.,;:!?\n]*[?]+$'
          and n !~ '\y(?:missao|missoes|encaminh|prossig|prossegu|segu|sig[ao]|continu|retom|aprov|autoriz|confirm|liber|mand|envi|pass[ae]|repass|pod[ei]|pud|quis|quer|abr|faz|fac|execut|inici|comec|cri[ae]|corri[gj]|implement|public|implant|instal|desenvolv|vamos|bora)')
    from (select joana_memoria._enc_norm(t) n) x $$;

-- retomada: no máximo UMA por passagem da agenda e nenhuma com outra chamada em curso (o custo só é gravado no fim; várias juntas furariam o teto)
create function joana_memoria._orc_retomar() returns jsonb language plpgsql security definer set search_path = joana_memoria, public, pg_temp as $$
declare c record; ev estudio_joana.eventos; ligada boolean := coalesce((cfg('ligada') #>> '{}')::boolean, false); enc boolean := coalesce((cfg('encaminhar') #>> '{}')::boolean, false);
  url text := cfg('url_funcao') #>> '{}'; total boolean := coalesce(_gasto_total() >= (cfg('teto_total_usd') #>> '{}')::numeric, false); v bigint; r bigint; esp int := 0; ret int := 0; fim int := 0;
begin
  if not pg_try_advisory_xact_lock(hashtext('joana_memoria.orc_retomar')) then return jsonb_build_object('ocupado', true); end if;
  for c in select * from chamadas where orc_desde is not null and concluida_em is null and devolvida_em is null and orc_encerrada_em is null order by seq_origem for update skip locked loop
    if _respondida(c.protocolo, c.seq_origem) then update chamadas set concluida_em = clock_timestamp(), motivo = null where protocolo = c.protocolo and seq_origem = c.seq_origem; fim := fim + 1; continue; end if;
    if not ligada or not _projeto_ligado(c.protocolo) then
      update chamadas set devolvida_em = clock_timestamp(), motivo = 'desligada durante a espera por orçamento' where protocolo = c.protocolo and seq_origem = c.seq_origem; fim := fim + 1; continue; end if;
    -- vetado, suspenso ou cancelado depois do pedido: não volta
    select min(l.seq) into v from intencao_leituras l where l.protocolo = c.protocolo and l.seq > c.seq_origem and l.efeito <> 'nenhum';
    if v is not null or exists (select 1 from intencoes i where i.protocolo = c.protocolo and i.seq = c.seq_origem and (i.estado = 'cancelada' or i.suspensa_em is not null)) then
      update chamadas set orc_encerrada_em = clock_timestamp(), motivo = 'não retomada: veto, desistência ou dúvida posterior' where protocolo = c.protocolo and seq_origem = c.seq_origem;
      perform _orc_avisar(c.protocolo, c.seq_origem, 'veto', v); fim := fim + 1; continue; end if;
    if c.orc_primeira < clock_timestamp() - interval '48 hours' or total then
      update chamadas set devolvida_em = clock_timestamp(), motivo = case when total then 'teto total de teste atingido' else 'espera por orçamento venceu (48 h)' end where protocolo = c.protocolo and seq_origem = c.seq_origem;
      perform _orc_avisar(c.protocolo, c.seq_origem, case when total then 'total' else 'venceu' end); fim := fim + 1; continue; end if;
    esp := esp + 1;
  end loop;
  if esp > 0 and url is not null and not _orc_sem_saldo()
     and not exists (select 1 from chamadas x where x.concluida_em is null and x.devolvida_em is null and x.orc_desde is null and x.orc_encerrada_em is null and (x.lease_ate > clock_timestamp() or coalesce(x.ultima_em, x.em) > clock_timestamp() - interval '90 seconds')) then
    -- em cada conversa, a mensagem MAIS NOVA primeiro: um "pare" que também esperou é lido antes do pedido que ele veta
    for c in select * from chamadas w where w.orc_desde is not null and w.concluida_em is null and w.devolvida_em is null and w.orc_encerrada_em is null
               and not exists (select 1 from chamadas y where y.protocolo = w.protocolo and y.seq_origem > w.seq_origem and y.concluida_em is null and y.devolvida_em is null and y.orc_encerrada_em is null)
             order by w.orc_primeira, w.seq_origem for update skip locked loop
      continue when _orc_em_outra_mao(c.protocolo, c.seq_origem);
      select * into ev from estudio_joana.eventos where protocolo = c.protocolo and seq = c.seq_origem;
      v := case when enc then _enc_nao_lida(c.protocolo, c.seq_origem) end;
      if v is not null and not coalesce(_orc_inofensiva(ev.texto), false) then   -- mensagem posterior sem leitura de veto: só pergunta simples ou cumprimento volta
        update chamadas set orc_encerrada_em = clock_timestamp(), motivo = 'não retomada: mensagem posterior sem leitura' where protocolo = c.protocolo and seq_origem = c.seq_origem;
        perform _orc_avisar(c.protocolo, c.seq_origem, 'nao_lida', v); fim := fim + 1; esp := esp - 1; continue; end if;
      update chamadas set orc_desde = null, orc_retomada_em = clock_timestamp(), ultima_em = clock_timestamp(), motivo = null where protocolo = c.protocolo and seq_origem = c.seq_origem;
      select net.http_post(url := url, body := jsonb_build_object('protocolo', c.protocolo, 'seq', c.seq_origem),
        headers := jsonb_build_object('content-type', 'application/json', 'x-joana-segredo', (select decrypted_secret from vault.decrypted_secrets where name = 'joana_integral_segredo')), timeout_milliseconds := 60000) into r;
      ret := 1; esp := esp - 1; exit;
    end loop;
  end if;
  return jsonb_build_object('esperando', esp, 'retomadas', ret, 'encerradas', fim);
exception when others then raise warning 'orçamento: retomada falhou (%)', sqlerrm; return jsonb_build_object('erro', left(sqlerrm, 200));   -- nunca derruba a recuperação técnica
end $$;

-- só leitura: recebida (tecnicamente) é uma coisa, respondida é outra
create function joana_memoria.situacao_mensagem(p_protocolo text, p_seq bigint) returns jsonb language sql stable security definer set search_path = joana_memoria, pg_temp as $$
  select jsonb_build_object('estado', case when rc.situacao = 'respondida' then 'respondida' when rc.situacao = 'tratada' then 'tratada_sem_resposta' when c.orc_encerrada_em is not null then 'nao_retomada'
      when c.devolvida_em is not null then 'devolvida' when c.orc_desde is not null and c.concluida_em is null then 'aguardando_orcamento' when c.lease_ate > clock_timestamp() then 'em_andamento' when c.protocolo is null then 'sem_chamada' else 'na_fila' end,
    'recebida_tecnicamente_em', rc.confirmado_em, 'respondida', coalesce(rc.situacao = 'respondida', false), 'respondida_em', rc.respondido_em, 'resposta', rc.resposta,
    'esperando_desde', case when c.concluida_em is null and c.devolvida_em is null and c.orc_encerrada_em is null then c.orc_desde end, 'esperas', c.orc_esperas, 'tentativas_tecnicas', c.tentativas, 'motivo', c.motivo)
    from (select 1) z left join chamadas c on c.protocolo = p_protocolo and c.seq_origem = p_seq left join estudio_joana.recebimento rc on rc.protocolo = p_protocolo and rc.evento = p_seq $$;
revoke all on function joana_memoria._orc_sem_saldo(), joana_memoria._orc_avisar(text, bigint, text, bigint), joana_memoria._orc_esperar(text, bigint), joana_memoria._orc_em_outra_mao(text, bigint), joana_memoria._orc_inofensiva(text), joana_memoria._orc_retomar(), joana_memoria.situacao_mensagem(text, bigint) from public, anon, authenticated;

-- trocas exatas nas funções em uso
create function pg_temp.trocar(f regprocedure, variadic t text[]) returns void language plpgsql set search_path = pg_catalog as $$   -- nomes sempre com esquema em orc_base
declare d text := pg_get_functiondef(f); i int;
begin
  insert into joana_memoria.orc_base (funcao, original) values (f::text, d);
  for i in 1 .. array_length(t, 1) by 2 loop
    if (length(d) - length(replace(d, t[i], ''))) / length(t[i]) <> 1 then raise exception 'PARAR: % não é a base esperada (trecho %)', f, (i + 1) / 2; end if;
    d := replace(d, t[i], t[i + 1]);
  end loop;
  execute d; update joana_memoria.orc_base set instalada_md5 = md5(pg_get_functiondef(f)) where funcao = f::text;
end $$;
select pg_temp.trocar('joana_memoria._integral_cuida(text,bigint)', 'c.devolvida_em is null', 'c.devolvida_em is null and (c.orc_desde is null or c.concluida_em is not null or c.orc_encerrada_em is not null)');   -- enquanto espera, o caminho do ChatGPT (já autorizado, sem custo de API) continua podendo responder; a vetada não é repassada
select pg_temp.trocar('public.joana_integral_trava(text,jsonb)',
  $a$    if coalesce((cfg('ligada') #>> '{}')::boolean, false) is not true or not _projeto_ligado(prot) then$a$,
  $b$    if c.orc_encerrada_em is not null then return jsonb_build_object('status', 200, 'pode', false, 'motivo', 'nao_retomada'); end if;
    if c.orc_desde is not null then return jsonb_build_object('status', 200, 'pode', false, 'motivo', 'aguardando_orcamento'); end if;   -- só a recuperação tira da espera
    if coalesce((cfg('ligada') #>> '{}')::boolean, false) is not true or not _projeto_ligado(prot) then$b$,
  $a$      return jsonb_build_object('status', 200, 'pode', false, 'motivo', 'teto_total'); end if;$a$,
  $b$      perform _orc_avisar(prot, sq, 'total');
      return jsonb_build_object('status', 200, 'pode', false, 'motivo', 'teto_total'); end if;$b$,
  $a$    update chamadas set lease_ate = clock_timestamp() + interval '90 seconds'$a$,
  $b$    if _orc_sem_saldo() then perform _orc_esperar(prot, sq); return jsonb_build_object('status', 200, 'pode', false, 'motivo', 'aguardando_orcamento'); end if;
    update chamadas set lease_ate = clock_timestamp() + interval '90 seconds'$b$,
  $a$  elsif op = 'falhar' then$a$,
  $b$  elsif op = 'falhar' then
    if p->>'motivo' = 'teto diário' and _orc_esperar(prot, sq) then return jsonb_build_object('status', 200, 'devolvida', false, 'aguardando_orcamento', true); end if;   -- o saldo acabou entre a trava e o núcleo$b$);
select pg_temp.trocar('public.joana_integral_recuperar()',
  $a$where concluida_em is null and devolvida_em is null and$a$, $b$where concluida_em is null and devolvida_em is null and orc_desde is null and orc_encerrada_em is null and$b$,
  $a$c.em < clock_timestamp() - make_interval(secs => (cfg('devolver_apos_s')$a$, $b$greatest(c.em, c.orc_retomada_em) < clock_timestamp() - make_interval(secs => (cfg('devolver_apos_s')$b$,
  $a$'concluidas', nc);$a$, $b$'concluidas', nc, 'orcamento', _orc_retomar());$b$);
select pg_temp.trocar('estudio_joana._situacao(text)', $a$'aprovado','aprovacao_visual')
$a$, $b$'aprovado','aprovacao_visual') and not e.dados ? 'aviso_orcamento'
$b$);   -- o aviso não é andamento de desenvolvimento
commit;
