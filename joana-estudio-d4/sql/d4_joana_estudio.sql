-- D4 · Demanda nº 20 · Integração Joana × Estúdio × Maestro — PROPOSTA v5.5 + C-3c (etapa 8 + recebimento automático v0.2 do D1 + monitor + sessões manuais + recuperação + ajuste da conversa), NÃO APLICADA. Contratos: estudio_joana/4 (canal, Motor e
-- cadastro: SEM mudança no Motor) e estudio_joana.aprovacoes/1 (C-2, sol.aprovacoes-visuais/1 do D6 39ef4ca).
-- v5.2 (recebimento automático, estudio_joana.recebimento/1): caixa por mensagem (sem cursor), reserva do recebedor, reentrega depois de
--   queda, resposta ligada à mensagem (responde_a: reentrega não duplica), situação recebida/respondida/pendente, tempos, reserva do
--   encaminhamento (uma tarefa por pedido). Contrato do canal estudio_joana/4 inalterado (Motor intocado).
-- v5.1 (conferência do 4040970): CV-2 só o login próprio da Joana (mcp_acessos.papel = 'joana') responde/encaminha e só os comentários dela
--   (mcp_log) aparecem ao solicitante; I-1 só o service_role executa a porta, conferência no fim ABORTA se sobrar permissão (psql -1);
--   I-2 cadeia, idem e trava do C-2 por (projeto, revisão, demanda). Evolução da v4 implantada: evolucao-v4-v5/ROTEIRO-V5.md.
-- v5 (etapa 8, aprovada pelo Renato): C-2 + guarda do Maestro + uma conversa por demanda. Motor, chaves e controles de custo intocados.
--   C-2  estudio_joana.revisores_visuais (cadastro ESTUDIO-CADASTRO/1 revisor … assinado pela passkey, como o B-1) e aprovacoes_visuais
--        (SÓ DE INSERÇÃO, cadeia SHA-256 própria, publicacao_autorizada sempre falso). Decide só quem tem acesso dono/coordenacao E é revisor.
--        A rota monta o evento (canonico do D6), assina com a chave do servidor (ECDSA P-256, cofre) e grava por aprovacao_gravar, que confere
--        TUDO de novo sob trava: quem, papel, seq, anterior, hora, hash = SHA-256(canonico) e canonico = evento. idem repetido = mesmo recibo.
--   Guarda do Maestro: guarda_maestro_visual(projeto, revisao, demanda, hash_conteudo) = ok | sem_aprovacao (428) | outro_conteudo/revogada (409).
--        A REVISÃO entra na chave (além do guia §3.2): o D6 numera as demandas DV-001… dentro de cada revisão, então só (projeto, demanda)
--        misturaria a DV-001 de duas revisões — uma aprovação de uma liberaria a outra.
--        Pedido ligado a demanda visual (pedidos.demanda_visual) só se encaminha por 'vincular' com o hash aprovado; tarefa que só cita o
--        protocolo NÃO se liga (vinculo_recusado). Cada decisão com protocolo vira evento do pedido (aprovacao_visual; pedido_correcao →
--        correcao_solicitada), autor 'servidor'.
--   Uma conversa por demanda: registrar aceita demanda_visual (DV-001…) + revisao_visual; a mesma demanda da mesma revisão no mesmo projeto
--        nunca abre segundo pedido.
-- v4 resolve o parecer D3 966e5eb (N-1, N-2, V-1, B-1) e, no lado do D4, o D5 1dacd07 (G-3, G-5, G-10). Motor Claude e chaves PRESERVADOS.
--   N-1  continuação do Motor só para o pedido do Motor ligado a um uso consumido (vinculos_motor) e com limite (continuacoes_motor, 12 por uso);
--        a guarda confere de novo a passkey e a validade ASSINADA antes de continuar.
--   N-2  autorizacoes_motor: nada pode ser alterado depois de gravado (só usos +1 e revogar); usos_motor, vinculos e continuações só de inserção;
--        na gravação, usos_max e expira_em têm de bater com o corpo assinado. A guarda lê usos/horas/em do CORPO ASSINADO e conta os usos
--        pelos registros só de inserção (o maior entre usos_motor e eventos motor_uso): UPDATE não amplia nada.
--   V-1  PARECER só vira aprovado/correção se vier de ordem revisar/auditar endereçada ao REVISOR (desenvolvedor-3 ou o revisor da tarefa,
--        nunca o executor), citar a PRÓPRIA ordem e o commit da ÚLTIMA entrega registrada; senão fica 'revisao' com motivo só para a Joana.
--   B-1  cadastro (autorizar_acesso) e ciência (registrar_ciencia) exigem corpo ESTUDIO-CADASTRO/1 assinado pela passkey; a rota confere a
--        assinatura com a chave fixada a cada pedido (op cadastro_para_conferir). Revogar continua sem passkey (só reduz acesso).
-- v3 resolve o parecer D3 0281c11 (solutions-tests claude/project-thread-wintq1) sobre 49e7e84. Contrato: estudio_joana/3 (op 'versao').
--   I-3/M-3 acesso só com AUTORIZAÇÃO INDIVIDUAL por pessoa e projeto (estudio_joana.acessos, op autorizar_acesso/revogar_acesso, só o Renato).
--        Sem cadastro = 403 (antes: sem projeto_membros, qualquer login entrava). Com public.projeto_membros, vale também o papel de lá.
--   M-1  situação íntegra (VINCULO/1.1, R-V1): 'entrega' só da ordem EXECUTAR com a linha "ENTREGA: repo= ramo= commit=<40>";
--        ordem REVISAR/AUDITAR vira 'revisao' (em_revisao); "PARECER: CORRIGIR …" = correcao_solicitada; "PARECER: APROVADO …" = aprovado.
--        Ordens informar/parar/credencial/controle não entram na conversa.
--   M-2  o solicitante vê texto PADRONIZADO nos fatos do Maestro e da revisão (lista fechada); o texto integral fica só para a Joana.
--   M-4  autorizar_motor não confia mais em "passkey_conferida": exige a ASSINATURA WebAuthn (credencial, autenticador, cliente, assinatura),
--        confere aqui que o desafio é o SHA-256 do corpo e guarda a assinatura; a guarda do Motor confere a assinatura com a chave
--        PÚBLICA FIXADA do Renato antes de consumir (pode_motor com texto devolve as autorizações + assinaturas; consumir_motor por id).
--   B-1  anexos guardados por DONO: estudio-joana/<projeto>/<solicitante>/<sha256>; citar o hash de outra pessoa não alcança o arquivo dela.
--   B-3  conteúdo de anexo (imagem, áudio) só vai à Joana (provedor externo) com CIÊNCIA registrada do Renato por projeto (412 sem ela).
-- v2 resolve o parecer independente do D5 (solutions-tests @a6a8300, achados A-1..A-16). Resumo do que mudou desde c047563:
--   A-1  tarefa PTS só se liga ao pedido se for do MESMO projeto e citar o PROTOCOLO (ou vier de 'vincular' pela Joana); recusa vira aviso
--   A-2/A-3 Motor pago: autorização INDIVIDUAL (protocolo + projeto + SHA-256 do texto exato), LIMITADA (1 a 3 usos, até 24 h, revogável)
--        e RASTREÁVEL (cada uso consumido vira evento na cadeia; uso repetido pelo mesmo `uso` não consome de novo). Sem protocolo: nunca.
--   A-4  pedido_id que caiu na "provável duplicata" vira APELIDO do protocolo: reenvio tardio devolve o mesmo protocolo
--   A-5/A-6 membros por projeto conferidos em TODA operação do solicitante; tabela fora do contrato (projeto, pessoa, papel) = 503 controlado
--   A-7  cada evento guarda a hora de ORIGEM; linha do tempo e situação por hora de origem e por precedência (o fluxo vence a conversa)
--   A-9  duplicata por texto normalizado (espaços); mensagem repetida de propósito passa com `repetir`
--   A-10 `desde` inválido = 422; A-16 caixa da Joana sincroniza só pedidos com novidade; recusas do Motor limitadas a 1 por minuto
--   item 7: anexos, imagens marcadas (D6) e áudio (com transcrição do próprio navegador) registrados por SHA-256; o conteúdo fica no
--        Storage privado do Estúdio (rota), nunca passa pelo Motor
-- Só objetos NOVOS no schema estudio_joana + public.estudio_joana(op, p) (só service_role). Fora do schema, ESCREVE apenas linhas em
-- public.demandas e public.demanda_eventos (as que a Joana já lê). Só LÊ projetos, auth.users, pts_hml.tarefas/ordens/ordem_atividade/eventos.
-- Não emite ordem, não aciona agente, não chama o Motor, não publica, não usa segredo. Volta: d4_joana_estudio_volta.sql.

create schema if not exists estudio_joana;
revoke all on schema estudio_joana from public, anon, authenticated;

create table if not exists estudio_joana.pedidos (
  protocolo text primary key check (protocolo ~ '^DEM-[0-9]{8}-[0-9A-Z]{8}$'),
  pedido_id text not null unique check (pedido_id ~ '^ped-[0-9a-f]{24}$'),
  demanda bigint not null unique references public.demandas(id),
  projeto text not null,
  solicitante uuid not null,
  solicitante_nome text not null check (length(solicitante_nome) between 1 and 120),
  texto_sha256 text not null check (texto_sha256 ~ '^[0-9a-f]{64}$'),      -- do texto NORMALIZADO (espaços)
  trabalho text unique check (trabalho ~ '^[A-Z]{3}-[0-9]{8}-[0-9]{4,6}$'),  -- A-14: id do trabalho no núcleo do D8 (ex.: AGD-20261221-0001)
  canal text not null default 'joana' check (canal = 'joana'),
  criado_em timestamptz not null default now(),
  demanda_visual text check (demanda_visual ~ '^DV-[0-9]{3}$'),             -- v5 (etapa 8): uma conversa por demanda visual do D6
  revisao_visual text check (length(revisao_visual) between 1 and 120),     --   … da REVISÃO dela (o D6 numera DV-001… por revisão)
  check ((demanda_visual is null) = (revisao_visual is null)));
alter table estudio_joana.pedidos add column if not exists demanda_visual text check (demanda_visual ~ '^DV-[0-9]{3}$');
alter table estudio_joana.pedidos add column if not exists revisao_visual text check (length(revisao_visual) between 1 and 120);
create unique index if not exists pedidos_demanda_visual on estudio_joana.pedidos (projeto, revisao_visual, demanda_visual) where demanda_visual is not null;
create index if not exists pedidos_dup on estudio_joana.pedidos (solicitante, projeto, texto_sha256, criado_em desc);

-- A-4: outro pedido_id que caiu num pedido existente fica preso a ele para sempre
create table if not exists estudio_joana.pedido_apelidos (
  pedido_id text primary key check (pedido_id ~ '^ped-[0-9a-f]{24}$'),
  protocolo text not null references estudio_joana.pedidos(protocolo),
  em timestamptz not null default now());

create table if not exists estudio_joana.eventos (
  seq bigint generated always as identity primary key,
  protocolo text not null references estudio_joana.pedidos(protocolo),
  tipo text not null check (tipo in ('pedido','mensagem_solicitante','resposta_joana','encaminhado','andamento','entrega','impedimento',
                                     'correcao_solicitada','motor_autorizado','motor_uso','motor_revogado','motor_recusado','vinculo_recusado',
                                     'revisao','aprovado','aprovacao_visual','recebimento_confirmado')),
  autor text not null check (autor in ('solicitante','joana','maestro','revisor','renato','sistema','servidor')),
  por text not null,
  texto text check (length(texto) <= 4000),
  dados jsonb not null default '{}'::jsonb,
  fonte text not null unique,                                     -- idempotência: a mesma origem nunca entra duas vezes
  origem_em timestamptz not null,                                 -- A-7: hora do fato na ORIGEM (não a da consulta)
  em timestamptz not null default clock_timestamp(),
  anterior text not null, hash text not null);
create index if not exists eventos_protocolo on estudio_joana.eventos (protocolo, origem_em, seq);
-- v5: sobre um banco com a v4 já aplicada, os dois checks ganham o tipo aprovacao_visual e o autor servidor
alter table estudio_joana.eventos drop constraint if exists eventos_tipo_check, drop constraint if exists eventos_autor_check;
alter table estudio_joana.eventos add constraint eventos_tipo_check check (tipo in ('pedido','mensagem_solicitante','resposta_joana','encaminhado','andamento',
  'entrega','impedimento','correcao_solicitada','motor_autorizado','motor_uso','motor_revogado','motor_recusado','vinculo_recusado','revisao','aprovado','aprovacao_visual',
  'recebimento_confirmado')),
  add constraint eventos_autor_check check (autor in ('solicitante','joana','maestro','revisor','renato','sistema','servidor'));

create table if not exists estudio_joana.encaminhamentos (
  protocolo text not null references estudio_joana.pedidos(protocolo),
  tarefa text not null unique,                                    -- A-1: uma tarefa pertence a UM pedido
  modo text not null check (modo in ('protocolo_na_tarefa','vinculo_joana')),
  em timestamptz not null default now(),
  aprovacao text check (aprovacao ~ '^sha256:[0-9a-f]{64}$'),      -- v5: evento do C-2 que a guarda do Maestro aceitou (demanda visual)
  primary key (protocolo, tarefa));
alter table estudio_joana.encaminhamentos add column if not exists aprovacao text check (aprovacao ~ '^sha256:[0-9a-f]{64}$');

-- item 7: só metadados; o conteúdo fica no Storage privado em estudio-joana/<projeto>/<solicitante>/<sha256> (B-1; a rota grava e confere o SHA-256)
create table if not exists estudio_joana.anexos (
  protocolo text not null references estudio_joana.pedidos(protocolo),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  seq_evento bigint not null,
  nome text not null check (length(nome) between 1 and 200),
  tipo text not null check (tipo in ('image/png','image/jpeg','image/webp','image/gif','application/pdf','text/plain',
                                     'audio/webm','audio/ogg','audio/mp4','audio/mpeg','audio/wav')),
  tamanho bigint not null check (tamanho between 1 and 26214400),
  origem text not null check (origem in ('anexo','imagem_marcada','audio')),
  duracao_s int check (duracao_s between 1 and 600),
  transcricao text check (length(transcricao) <= 4000),           -- do reconhecimento de voz do PRÓPRIO navegador (sem custo)
  hash_original text check (hash_original ~ '^[0-9a-f]{64}$'),    -- imagem marcada do D6: hash da versão sem marcação
  primary key (protocolo, sha256));
-- v5.5 · item 3: o MESMO arquivo (mesmo SHA-256) enviado de novo noutra mensagem do mesmo pedido era guardado uma vez só (chave
-- protocolo+sha256, da v4) e a 2ª mensagem ficava SEM o anexo: a Joana recebia a mensagem sem a imagem. Agora cada mensagem tem o seu
-- vínculo (só inclusão); o arquivo continua guardado uma vez, e `anexos.seq_evento` continua sendo a 1ª mensagem (como na v4).
create table if not exists estudio_joana.anexos_mensagens (
  protocolo text not null, sha256 text not null, seq_evento bigint not null,
  em timestamptz not null default clock_timestamp(),
  primary key (protocolo, sha256, seq_evento),
  foreign key (protocolo, sha256) references estudio_joana.anexos (protocolo, sha256));
insert into estudio_joana.anexos_mensagens (protocolo, sha256, seq_evento) select protocolo, sha256, seq_evento from estudio_joana.anexos
  on conflict do nothing;

-- A-2: autorização do Motor pago — individual, limitada e rastreável
create table if not exists estudio_joana.autorizacoes_motor (
  id bigint generated always as identity primary key,
  protocolo text not null references estudio_joana.pedidos(protocolo),
  projeto text not null,
  texto_sha256 text not null check (texto_sha256 ~ '^[0-9a-f]{64}$'),
  usos_max int not null check (usos_max between 1 and 3),
  usos int not null default 0 check (usos >= 0),
  expira_em timestamptz not null,
  por text not null, corpo text not null unique,
  assinatura jsonb not null,                                      -- M-4: WebAuthn do Renato sobre `corpo`; a guarda do Motor confere com a chave fixada
  em timestamptz not null default now(),
  revogada_em timestamptz,
  check (usos <= usos_max));
create table if not exists estudio_joana.usos_motor (
  uso text primary key check (uso ~ '^[A-Za-z0-9_-]{8,80}$'),
  autorizacao bigint not null references estudio_joana.autorizacoes_motor(id),
  em timestamptz not null default now());
-- N-1 (v4): o pedido do Motor (public.pedidos.id) que cada uso abriu ou ajustou; e cada continuação interna desse trabalho
create table if not exists estudio_joana.vinculos_motor (
  uso text primary key references estudio_joana.usos_motor(uso),
  pedido_motor bigint not null check (pedido_motor > 0),
  em timestamptz not null default now());
create table if not exists estudio_joana.continuacoes_motor (
  id bigint generated always as identity primary key,
  uso text not null references estudio_joana.vinculos_motor(uso),
  pedido_motor bigint not null,
  em timestamptz not null default now());

-- I-3/M-3: autorização INDIVIDUAL por pessoa e projeto (cadastro do Renato). Sem linha ativa = sem acesso.
create table if not exists estudio_joana.acessos (
  projeto text not null,
  pessoa uuid not null,
  papel text not null check (papel in ('dono','coordenacao','desenvolvimento','teste','leitura')),
  autorizado_por text not null,
  em timestamptz not null default now(),
  revogado_em timestamptz,
  corpo text not null,                                            -- B-1 (v4): ESTUDIO-CADASTRO/1 … assinado pela passkey do Renato
  assinatura jsonb not null,
  primary key (projeto, pessoa));

-- B-3: ciência do Renato, por projeto, de que o conteúdo dos anexos vai à Joana (ChatGPT, provedor externo)
create table if not exists estudio_joana.ciencias (
  id bigint generated always as identity primary key,
  projeto text not null,
  escopo text not null check (escopo = 'anexos_para_joana'),
  por text not null,
  texto text not null,
  em timestamptz not null default now(),
  revogada_em timestamptz,
  corpo text not null unique,                                     -- B-1 (v4): ESTUDIO-CADASTRO/1 ciencia … assinado pela passkey
  assinatura jsonb not null);

-- B-1 (v4): todo corpo ESTUDIO-CADASTRO/1 assinado só serve UMA vez (reapresentação = 409), só de inserção
create table if not exists estudio_joana.cadastro_assinaturas (corpo text primary key, em timestamptz not null default now());

-- v5 · C-2: quem DECIDE nas demandas visuais (aprova, pede correção, aceita, revoga), por projeto. Só com ESTUDIO-CADASTRO/1 revisor …
-- assinado pela passkey do Renato (como o B-1); a rota confere a assinatura com a chave fixada a cada pedido (cadastro_para_conferir).
create table if not exists estudio_joana.revisores_visuais (
  projeto text not null,
  pessoa uuid not null,
  incluido_por text not null,
  em timestamptz not null default now(),
  revogado_em timestamptz,
  corpo text not null,
  assinatura jsonb not null,
  primary key (projeto, pessoa));

-- v5 · C-2: histórico persistente das decisões (sol.aprovacoes-visuais/1). SÓ DE INSERÇÃO; o `evento` é o objeto exatamente como foi
-- assinado; `canonico` é o texto (chaves ordenadas, como DemandasCore.canonico) cujo SHA-256 é o `hash`.
-- v5.1 (I-2): UMA CADEIA POR (projeto, revisão, demanda) — seq e anterior contam só dentro dela; o idem também vale só dentro dela.
-- Assim nada de outro projeto, revisão ou demanda aparece num recibo (nem o hash anterior, nem a contagem), nenhuma decisão de uma
-- demanda trava ou recusa a de outra, e o idem do D6 (pessoa, tipo, demanda, hash — sem projeto nem revisão) não colide entre revisões.
create table if not exists estudio_joana.aprovacoes_visuais (
  id bigint generated always as identity primary key,
  seq bigint not null check (seq >= 1),
  idem text not null check (idem ~ '^apv-[0-9a-f]{24}$'),
  tipo text not null check (tipo in ('aprovacao','pedido_correcao','aceite_entrega','revogacao')),
  por uuid not null,
  papel text not null check (papel in ('dono','coordenacao')),
  projeto text not null,
  revisao text not null check (length(revisao) between 1 and 120),
  demanda text not null check (demanda ~ '^DV-[0-9]{3}$'),
  protocolo text references estudio_joana.pedidos(protocolo),
  hash_conteudo text not null check (hash_conteudo ~ '^sha256:[0-9a-f]{64}$'),
  evento jsonb not null,
  canonico text not null,
  anterior text not null,
  hash text not null unique check (hash ~ '^sha256:[0-9a-f]{64}$'),
  assinatura text not null check (assinatura ~ '^[A-Za-z0-9+/]{40,200}={0,2}$'),
  kid text not null check (kid ~ '^c2-[0-9a-f]{16}$'),
  publicacao_autorizada boolean not null default false check (publicacao_autorizada = false),
  gravado_em timestamptz not null default clock_timestamp(),
  unique (projeto, revisao, demanda, seq),
  unique (projeto, revisao, demanda, anterior),
  unique (projeto, revisao, demanda, idem));

-- v5.2 · RECEBIMENTO AUTOMÁTICO (estudio_joana.recebimento/1), para o recebimento automático da Joana (D1). Uma linha por mensagem ou
-- aviso que chega à Joana, criada pelo gatilho dos eventos (não depende de cursor: nada se perde se dois eventos gravam fora de ordem).
-- Situação: pendente (nunca entregue) → recebida (entregue ao recebedor, sem resposta) → respondida | tratada. A reserva (reservado_ate)
-- impede dois recebedores de tratar a mesma mensagem; vencida a reserva, ela volta a ser entregue (recuperação depois de queda).
-- Tempos: disponivel_em (chegou ao servidor), primeira_entrega (o recebedor pegou), respondido_em/tratado_em.
create table if not exists estudio_joana.recebimento (
  evento bigint primary key references estudio_joana.eventos(seq),
  protocolo text not null references estudio_joana.pedidos(protocolo),
  tipo text not null,
  exige_resposta boolean not null,
  disponivel_em timestamptz not null,
  situacao text not null default 'pendente' check (situacao in ('pendente','respondida','tratada')),
  entregas int not null default 0 check (entregas >= 0),
  primeira_entrega timestamptz, ultima_entrega timestamptz,
  reservado_por text check (reservado_por ~ '^[a-z0-9][a-z0-9._-]{0,39}$'), reservado_ate timestamptz,
  respondido_em timestamptz, resposta bigint references estudio_joana.eventos(seq),
  tratado_em timestamptz, tratado_por text, motivo text check (length(motivo) <= 500), tarefa text,
  check ((situacao = 'respondida') = (respondido_em is not null and resposta is not null)),
  check ((situacao = 'tratada') = (tratado_em is not null)));
create index if not exists recebimento_pendentes on estudio_joana.recebimento (situacao, evento) where situacao = 'pendente';
create index if not exists recebimento_protocolo on estudio_joana.recebimento (protocolo, evento);
-- v5.2 · item 5: um encaminhamento por vez para cada pedido (dois recebedores, ou uma reentrega, não criam duas tarefas)
create table if not exists estudio_joana.reservas_encaminhamento (
  protocolo text primary key references estudio_joana.pedidos(protocolo),
  chave text not null check (chave ~ '^[a-z0-9-]{8,64}$'),
  em timestamptz not null default clock_timestamp());

-- v5.3 · confirmação TÉCNICA de recebimento (separada da resposta da Joana): uma por mensagem, nunca duas (reentrega não repete)
alter table estudio_joana.recebimento add column if not exists confirmado_em timestamptz,
  add column if not exists confirmacao bigint references estudio_joana.eventos(seq);
-- v5.5 · item 1: a confirmação técnica fica SÓ no registro interno (esta linha, protegida): de onde veio (v0.2 = entrega 2xx do evento à
-- Joana; manual = op recebimento_confirmar). Nenhuma mensagem automática entra na conversa. `confirmacao` (o evento da v5.3) fica nulo.
alter table estudio_joana.recebimento add column if not exists confirmacao_origem text check (confirmacao_origem in ('v0.2', 'manual'));
-- v5.4 · RECUPERAÇÃO de mensagem ENTREGUE (à Joana pelo v0.2, ou ao recebedor pela caixa) que ficou sem resposta nem tratamento:
-- quantas vezes voltou à frente da caixa e quando (o contador só sobe)
alter table estudio_joana.recebimento add column if not exists recuperacoes int not null default 0 check (recuperacoes >= 0),
  add column if not exists recuperado_em timestamptz;

-- v5.4 · SESSÕES MANUAIS (contrato SESSAO-MANUAL/1 do D6, 6dff85a): a linha "SESSÃO:" reconhecida no canal vira evento e vai ao D1
-- (dono da gravação, POST /pts/v1/sessoes). Esta é só a CAIXA DE SAÍDA do canal: guarda o evento até o D1 confirmar (rota do D1 ainda não
-- publicada = fica na fila; reenvio idêntico não duplica, a chave é a do contrato: sessao_id|tipo|em|dev). O canal não grava sessão própria.
create table if not exists estudio_joana.sessoes_saida (
  chave text primary key check (length(chave) between 10 and 200),
  evento jsonb not null check (evento->>'formato' = 'SESSAO-MANUAL/1'),
  por text not null check (por ~ '^[A-Za-z0-9._:-]{3,60}$'),
  criado_em timestamptz not null default clock_timestamp(),
  tentativas int not null default 0 check (tentativas >= 0),
  proxima_em timestamptz not null default clock_timestamp(),
  ultimo_status int, ultimo_erro text check (length(ultimo_erro) <= 300),
  enviado_em timestamptz, resposta jsonb,
  recusado_em timestamptz);
create index if not exists sessoes_saida_pendentes on estudio_joana.sessoes_saida (proxima_em) where enviado_em is null and recusado_em is null;
create or replace function estudio_joana._sessao_protegida() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'sessoes_saida: não se apaga (%)', old.chave; end if;
  if new.chave <> old.chave or new.evento <> old.evento or new.por <> old.por or new.criado_em <> old.criado_em or new.tentativas < old.tentativas then
    raise exception 'sessoes_saida: o evento guardado não muda (%)', old.chave; end if;
  if (old.enviado_em is not null or old.recusado_em is not null) and (new.enviado_em is distinct from old.enviado_em or new.recusado_em is distinct from old.recusado_em) then
    raise exception 'sessoes_saida: resultado final não muda (%)', old.chave; end if;
  return new;
end $$;
drop trigger if exists sessao_protegida on estudio_joana.sessoes_saida;
create trigger sessao_protegida before update or delete on estudio_joana.sessoes_saida for each row execute function estudio_joana._sessao_protegida();

-- A-16: marcas d'água da sincronização incremental (com sobreposição de 10 min; tudo é idempotente pela fonte)
create table if not exists estudio_joana.marcas (chave text primary key, valor timestamptz not null);

alter table estudio_joana.pedidos enable row level security;
alter table estudio_joana.pedido_apelidos enable row level security;
alter table estudio_joana.eventos enable row level security;
alter table estudio_joana.encaminhamentos enable row level security;
alter table estudio_joana.anexos enable row level security;
alter table estudio_joana.autorizacoes_motor enable row level security;
alter table estudio_joana.usos_motor enable row level security;
alter table estudio_joana.vinculos_motor enable row level security;
alter table estudio_joana.continuacoes_motor enable row level security;
alter table estudio_joana.marcas enable row level security;
alter table estudio_joana.cadastro_assinaturas enable row level security;
alter table estudio_joana.acessos enable row level security;
alter table estudio_joana.ciencias enable row level security;
alter table estudio_joana.revisores_visuais enable row level security;
alter table estudio_joana.aprovacoes_visuais enable row level security;
alter table estudio_joana.recebimento enable row level security;
alter table estudio_joana.reservas_encaminhamento enable row level security;
revoke all on all tables in schema estudio_joana from public, anon, authenticated;

create or replace function estudio_joana._imutavel() returns trigger language plpgsql as $$
begin raise exception 'estudio_joana.eventos é só de inserção'; end $$;
drop trigger if exists eventos_imutaveis on estudio_joana.eventos;
create trigger eventos_imutaveis before update or delete on estudio_joana.eventos for each row execute function estudio_joana._imutavel();

-- N-2 (v4): registros do Motor pago só de inserção; a autorização gravada não muda (só usos +1, um por vez, e revogar uma vez)
create or replace function estudio_joana._so_insercao() returns trigger language plpgsql as $$
begin raise exception 'estudio_joana.% é só de inserção', tg_table_name; end $$;
drop trigger if exists usos_motor_imutaveis on estudio_joana.usos_motor;
create trigger usos_motor_imutaveis before update or delete on estudio_joana.usos_motor for each row execute function estudio_joana._so_insercao();
drop trigger if exists vinculos_motor_imutaveis on estudio_joana.vinculos_motor;
create trigger vinculos_motor_imutaveis before update or delete on estudio_joana.vinculos_motor for each row execute function estudio_joana._so_insercao();
drop trigger if exists cadastro_assinaturas_imutaveis on estudio_joana.cadastro_assinaturas;
create trigger cadastro_assinaturas_imutaveis before update or delete on estudio_joana.cadastro_assinaturas for each row execute function estudio_joana._so_insercao();
drop trigger if exists continuacoes_motor_imutaveis on estudio_joana.continuacoes_motor;
create trigger continuacoes_motor_imutaveis before update or delete on estudio_joana.continuacoes_motor for each row execute function estudio_joana._so_insercao();
-- v5 · C-2: o histórico de aprovações é só de inserção (update, delete e truncate barrados)
drop trigger if exists aprovacoes_visuais_imutaveis on estudio_joana.aprovacoes_visuais;
create trigger aprovacoes_visuais_imutaveis before update or delete on estudio_joana.aprovacoes_visuais for each row execute function estudio_joana._so_insercao();
drop trigger if exists aprovacoes_visuais_sem_truncate on estudio_joana.aprovacoes_visuais;
create trigger aprovacoes_visuais_sem_truncate before truncate on estudio_joana.aprovacoes_visuais for each statement execute function estudio_joana._so_insercao();
create or replace function estudio_joana._autorizacao_protegida() returns trigger language plpgsql as $$
declare m text[];
begin
  if tg_op = 'DELETE' then raise exception 'autorização do Motor não se apaga (revogue)'; end if;
  m := regexp_match(new.corpo, '^ESTUDIO-MOTOR-AUTORIZA/2 (DEM-[0-9]{8}-[0-9A-Z]{8}) ([a-z0-9-]+) ([0-9a-f]{64}) ([1-3]) ([0-9]{1,2}) ([^ ]+)$');
  if tg_op = 'INSERT' then
    if m is null or m[1] <> new.protocolo or m[2] <> new.projeto or m[3] <> new.texto_sha256 or m[4]::int <> new.usos_max
       or m[5]::int not between 1 and 24 or new.usos <> 0 or new.revogada_em is not null
       or new.expira_em > estudio_joana._ts(m[6]) + make_interval(hours => m[5]::int) + interval '11 minutes' then
      raise exception 'autorização do Motor fora do corpo assinado (usos, validade, protocolo, projeto ou texto)'; end if;
    return new;
  end if;
  if (new.id, new.protocolo, new.projeto, new.texto_sha256, new.usos_max, new.expira_em, new.por, new.corpo, new.assinatura, new.em)
     is distinct from (old.id, old.protocolo, old.projeto, old.texto_sha256, old.usos_max, old.expira_em, old.por, old.corpo, old.assinatura, old.em) then
    raise exception 'autorização do Motor não pode ser alterada depois de gravada (N-2)'; end if;
  if new.usos <> old.usos and new.usos <> old.usos + 1 then raise exception 'usos só aumentam de 1 em 1'; end if;
  if old.revogada_em is not null and new.revogada_em is distinct from old.revogada_em then raise exception 'revogação não se desfaz'; end if;
  return new;
end $$;
drop trigger if exists autorizacoes_motor_protegidas on estudio_joana.autorizacoes_motor;
create trigger autorizacoes_motor_protegidas before insert or update or delete on estudio_joana.autorizacoes_motor for each row execute function estudio_joana._autorizacao_protegida();

create or replace function estudio_joana._sha(t text) returns text language sql immutable as $$ select encode(sha256(convert_to(t, 'UTF8')), 'hex') $$;
-- A-9: o texto é comparado sem diferença de espaços (o texto gravado continua o original, só sem espaços nas pontas)
create or replace function estudio_joana._norm(t text) returns text language sql immutable as $$ select regexp_replace(btrim(coalesce(t, '')), '\s+', ' ', 'g') $$;

-- o MESMO corte do estudio-motor (String.trim do JavaScript): o SHA-256 do texto autorizado bate com o do texto que iria ao Motor
create or replace function estudio_joana._trim(t text) returns text language sql immutable as $$ select regexp_replace(coalesce(t, ''), '^\s+|\s+$', '', 'g') $$;

create or replace function estudio_joana._protocolo(p_pedido_id text, p_dia text) returns text language sql immutable as $$
  select 'DEM-' || p_dia || '-' || string_agg(substr('0123456789ABCDEFGHJKMNPQRSTVWXYZ',
           1 + (get_byte(decode(estudio_joana._sha('estudio-pedido:' || p_pedido_id), 'hex'), i) % 32), 1), '' order by i)
  from generate_series(0, 7) i $$;

create or replace function estudio_joana._calc_hash(ant text, e estudio_joana.eventos) returns text language sql immutable as $$
  select estudio_joana._sha(ant || '|' || e.protocolo || '|' || e.tipo || '|' || e.autor || '|' || e.por || '|' || coalesce(e.texto, '') || '|'
    || e.dados::text || '|' || e.fonte || '|' || to_char(e.origem_em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US')) $$;

create or replace function estudio_joana._evento(p_protocolo text, p_tipo text, p_autor text, p_por text, p_texto text, p_dados jsonb, p_fonte text,
  p_origem_em timestamptz default null)
returns jsonb language plpgsql security definer set search_path = estudio_joana, public, pg_temp as $$
declare ant text; e estudio_joana.eventos; ja bigint;
begin
  perform pg_advisory_xact_lock(hashtext('estudio_joana.cadeia'));
  select seq into ja from estudio_joana.eventos where fonte = p_fonte;
  if found then return jsonb_build_object('seq', ja, 'novo', false); end if;
  select hash into ant from estudio_joana.eventos order by seq desc limit 1;
  ant := coalesce(ant, repeat('0', 64));
  e.protocolo := p_protocolo; e.tipo := p_tipo; e.autor := p_autor; e.por := p_por; e.texto := p_texto; e.dados := coalesce(p_dados, '{}'::jsonb);
  e.fonte := p_fonte; e.origem_em := coalesce(p_origem_em, clock_timestamp());
  insert into estudio_joana.eventos (protocolo, tipo, autor, por, texto, dados, fonte, origem_em, anterior, hash)
    values (e.protocolo, e.tipo, e.autor, e.por, e.texto, e.dados, e.fonte, e.origem_em, ant, estudio_joana._calc_hash(ant, e)) returning seq into ja;
  return jsonb_build_object('seq', ja, 'novo', true);
end $$;

-- tipos que o SOLICITANTE não vê (operação interna da Joana e do Motor); a Joana vê tudo
create or replace function estudio_joana._interno(t text) returns boolean language sql immutable as $$ select t in ('vinculo_recusado','motor_recusado','recebimento_confirmado') $$;
-- v5.5 · item 1: recebimento_confirmado (só existe em banco que rodou a v5.3/v5.4) é interno: o solicitante não o vê na conversa.

-- M-2: o que o SOLICITANTE lê nos fatos do Maestro e da revisão é texto PADRONIZADO (lista fechada); o integral fica só para a Joana
create or replace function estudio_joana._texto_solicitante(e estudio_joana.eventos) returns text language sql immutable as $$
  select case e.tipo
    when 'andamento' then case e.dados->>'fase' when 'emitida' then 'Ordem emitida.' when 'recebida' then 'O agente recebeu a ordem.'
      when 'sessao_iniciada' then 'O agente começou a sessão.' when 'execucao' then 'Em execução.' when 'retomada' then 'Ordem retomada.'
      when 'conclusao' then 'O agente concluiu uma etapa; a entrega formal ainda não foi registrada.' else 'Em andamento.' end
    when 'impedimento' then case e.dados->>'fase' when 'cancelada' then 'Ordem cancelada. A Joana vai avaliar e falar com você.'
      when 'acionamento_falhou' then 'O agente não pôde ser acionado. A Joana vai avaliar e falar com você.'
      else 'A equipe registrou um impedimento. A Joana vai avaliar e falar com você.' end
    when 'entrega' then 'Entrega registrada. Confira e, se precisar, peça correção.'   -- v5.5 · item 2: o commit fica no registro, não na mensagem
    when 'revisao' then 'A entrega está em revisão.'
    when 'aprovado' then 'A revisão aprovou a entrega.'
    when 'correcao_solicitada' then 'A revisão pediu correções. A equipe vai ajustar.'
    else 'Atualização da equipe.' end $$;

-- v5.5 · item 2: o que a JOANA escreve chega ao solicitante sem protocolo, registro nem auditoria (o texto gravado na cadeia NÃO muda:
-- a Joana, a auditoria e o Maestro continuam lendo o original; isto é só a projeção para a tela). Saem: linhas técnicas inteiras
-- (ENTREGA:, PARECER:, SESSÃO:, PROTOCOLO:, REGISTRO:, AUDITORIA:, EVENTO:, IDEM:, HASH:, SHA256:, COMMIT:, RAMO:, SELO:, RECIBO:,
-- ASSINATURA:), "protocolo DEM-…" e o próprio DEM-…, hashes/commits (40 ou 64 hex), ids de evento (evt_…) e de idempotência (abc-<24 hex>).
create or replace function estudio_joana._texto_sem_registro(t text) returns text language sql immutable as $$
  select coalesce(nullif(btrim(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(
           regexp_replace(coalesce(t, ''), E'\r\n?', E'\n', 'g'),
           '^[ \t]*(ENTREGA|PARECER|SESS[ÃA]O|PROTOCOLO|REGISTRO|AUDITORIA|EVENTO|IDEM|HASH|SHA-?256|COMMIT|RAMO|SELO|RECIBO|ASSINATURA)[ \t]*:[^\n]*(\n|$)', '', 'gin'),
           '[ \t]*\(?(com o |no |do |o |pelo |sob o )?protocolo:?[ \t]+DEM-[0-9]{8}-[0-9A-Z]{8}\)?', '', 'gi'),
           '[ \t]*\(?DEM-[0-9]{8}-[0-9A-Z]{8}\)?', '', 'g'),
           '[ \t]*\(?\m([0-9a-f]{64}|[0-9a-f]{40}|evt_[a-z]+_[0-9a-f]{8,}|[a-z]{3}-[0-9a-f]{24})\M\)?', '', 'g'),
           '[ \t]+([.,;:!?])', '\1', 'g'),
           '[ \t]{2,}', ' ', 'g'),
           E'\n{3,}', E'\n\n', 'g'),
           '\(\s*\)', '', 'g')), ''), 'Mensagem registrada.') $$;

-- projeção FECHADA: nada de uuid, hash, fonte, texto de ordem, selo, sessão ou caminho de arquivo. integral = leitor Joana (vê o texto cru)
create or replace function estudio_joana._para_tela(e estudio_joana.eventos, integral boolean default true) returns jsonb language sql stable as $$
  select jsonb_strip_nulls(jsonb_build_object('seq', e.seq, 'tipo', e.tipo, 'autor', e.autor,
    'por', case when not integral and e.autor in ('maestro','revisor') then 'equipe' else e.por end,
    'texto', case when integral then e.texto when e.autor in ('maestro','revisor') then estudio_joana._texto_solicitante(e)
                  when e.tipo = 'encaminhado' then 'Pedido encaminhado à equipe.'                         -- v5.5 · item 2: sem o número da tarefa
                  when e.autor = 'joana' then estudio_joana._texto_sem_registro(e.texto) else e.texto end, 'em', e.origem_em,
    'texto_ajustado', case when not integral and e.autor = 'joana' and e.tipo <> 'encaminhado' and estudio_joana._texto_sem_registro(e.texto) <> e.texto then true end,
    'ordem', e.dados->>'ordem', 'fase', e.dados->>'fase', 'tarefa', e.dados->>'tarefa', 'commit', e.dados->>'commit', 'veredito', e.dados->>'veredito',
    'restante', e.dados->'restante', 'expira_em', e.dados->>'expira_em',
    'vinculo_recusado', case when integral then e.dados->>'vinculo_recusado' end,                 -- V-1 (v4): motivo só para a Joana
    'demanda_visual', e.dados->>'demanda_visual', 'decisao', e.dados->>'decisao', 'hash_conteudo', e.dados->>'hash_conteudo',   -- v5 · C-2
    'recibo', e.dados->>'recibo',
    -- v5.4 · item 4 / v5.5 · item 1: só a RESPOSTA DEFINITIVA da Joana é marcada (natureza resposta_definitiva = "concluída" na regra do
    -- D5/Central 2.3.0); o recebimento técnico não é mais mensagem: vira só o ESTADO da mensagem do solicitante (enviada → recebida
    -- tecnicamente → respondida/tratada), sem texto automático
    'natureza', case e.tipo when 'resposta_joana' then 'resposta_definitiva' end,
    'definitiva', case e.tipo when 'resposta_joana' then true end,
    'responde_a', (e.dados->>'responde_a')::bigint,   -- v5.5 · item 5: a resposta diz a que mensagem responde (quando se sabe)
    'acompanhamento', (select jsonb_strip_nulls(jsonb_build_object(
        'estado', case rc.situacao when 'respondida' then 'respondida' when 'tratada' then 'tratada'
                    else case when rc.confirmado_em is not null then 'recebida_tecnicamente' else 'enviada' end end,
        'recebida_tecnicamente_em', rc.confirmado_em, 'respondida_em', rc.respondido_em, 'resposta', rc.resposta, 'tratada_em', rc.tratado_em))
      from estudio_joana.recebimento rc where rc.evento = e.seq and rc.exige_resposta),
    'anexos', (select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('sha256', a.sha256, 'nome', a.nome, 'tipo', a.tipo, 'tamanho', a.tamanho,
                 'origem', a.origem, 'duracao_s', a.duracao_s, 'transcricao', a.transcricao, 'hash_original', a.hash_original)) order by a.nome, a.sha256)
               from estudio_joana.anexos a where a.protocolo = e.protocolo
                and (a.seq_evento = e.seq or exists (select 1 from estudio_joana.anexos_mensagens v   -- v5.5 · item 3: o vínculo desta mensagem
                                                      where v.protocolo = a.protocolo and v.sha256 = a.sha256 and v.seq_evento = e.seq))))) $$;

-- A-7: situação pela hora de ORIGEM e por precedência: um fato do fluxo (Maestro, revisão, correção) vence a conversa
create or replace function estudio_joana._situacao(p_protocolo text) returns text language sql stable as $$
  select coalesce(
    (select case e.tipo when 'encaminhado' then 'encaminhado' when 'andamento' then 'em_execucao' when 'entrega' then 'entregue'
                        when 'impedimento' then 'impedido' when 'correcao_solicitada' then 'correcao_solicitada'
                        when 'revisao' then 'em_revisao' when 'aprovado' then 'aprovado'
                        when 'aprovacao_visual' then case e.dados->>'decisao' when 'revogacao' then 'aprovacao_revogada'
                                                       when 'aceite_entrega' then 'entrega_aceita' else 'aprovado_visualmente' end end
       from estudio_joana.eventos e where e.protocolo = p_protocolo
        and e.tipo in ('encaminhado','andamento','entrega','impedimento','correcao_solicitada','revisao','aprovado','aprovacao_visual')
      order by e.origem_em desc, e.seq desc limit 1),
    (select case e.tipo when 'pedido' then 'recebido' when 'mensagem_solicitante' then 'aguardando_joana' when 'resposta_joana' then 'em_conversa' end
       from estudio_joana.eventos e where e.protocolo = p_protocolo and e.tipo in ('pedido','mensagem_solicitante','resposta_joana')
      order by e.origem_em desc, e.seq desc limit 1),
    'recebido') $$;

-- I-3/M-3 (3ª missão): acesso só com AUTORIZAÇÃO INDIVIDUAL do Renato por pessoa e projeto (estudio_joana.acessos). Sem cadastro = 403.
-- A-5/A-6 continuam: se public.projeto_membros existir, vale TAMBÉM o papel de lá (contrato projeto text, pessoa uuid, papel text);
-- fora do contrato = recusa controlada (503), nunca exceção. O mais restritivo vence.
create or replace function estudio_joana._membro(p_projeto text, p_pessoa uuid, p_acao text) returns jsonb
language plpgsql stable security definer set search_path = estudio_joana, public, pg_temp as $$
declare n int; pap text; pode text[];
begin
  pode := case p_acao when 'decidir' then array['dono','coordenacao']                         -- v5 · C-2: quem pode decidir (além de ser revisor)
                      when 'criar' then array['dono','coordenacao','desenvolvimento']
                      when 'conversar' then array['dono','coordenacao','desenvolvimento','teste']
                      else array['dono','coordenacao','desenvolvimento','teste','leitura'] end;   -- 'ver'
  -- B-1 (v4): a linha só vale com o corpo ESTUDIO-CADASTRO/1 desta pessoa/projeto/papel e a assinatura ligada a ele (a rota confere o ECDSA)
  select a.papel into pap from estudio_joana.acessos a where a.projeto = p_projeto and a.pessoa = p_pessoa and a.revogado_em is null
     and a.corpo ~ ('^ESTUDIO-CADASTRO/1 acesso ' || p_projeto || ' ' || p_pessoa::text || ' ' || a.papel || ' [^ ]+$')
     and estudio_joana._assinatura_ligada(a.assinatura, a.corpo);
  if pap is null then return jsonb_build_object('status', 403, 'erro', 'sem autorização individual para este projeto (cadastro ausente); peça ao Renato'); end if;
  if not pap = any(pode) then return jsonb_build_object('status', 403, 'erro', 'o papel ' || pap || ' não pode ' || p_acao); end if;
  if to_regclass('public.projeto_membros') is null then return null; end if;
  select count(*) into n from information_schema.columns where table_schema = 'public' and table_name = 'projeto_membros'
     and ((column_name = 'projeto' and data_type = 'text') or (column_name = 'pessoa' and data_type = 'uuid') or (column_name = 'papel' and data_type = 'text'));
  if n <> 3 then return jsonb_build_object('status', 503, 'erro', 'projeto_membros fora do contrato (projeto text, pessoa uuid, papel text); nada foi gravado'); end if;
  pap := null;
  execute 'select papel from public.projeto_membros where projeto = $1 and pessoa = $2 limit 1' into pap using p_projeto, p_pessoa;
  if pap is null then return jsonb_build_object('status', 403, 'erro', 'o solicitante não é membro do projeto'); end if;
  if not pap = any(pode) then return jsonb_build_object('status', 403, 'erro', 'o papel ' || pap || ' não pode ' || p_acao); end if;
  return null;
end $$;

-- M-4: assinatura WebAuthn ligada ao corpo (o desafio é o SHA-256 do corpo, em base64url). A ASSINATURA em si é conferida pela guarda do
-- Motor com a chave pública FIXADA do Renato (custodia/ordens-core.mjs conferirPasskey): o banco não tem ECDSA.
create or replace function estudio_joana._b64u(b bytea) returns text language sql immutable as $$
  select rtrim(translate(replace(encode(b, 'base64'), E'\n', ''), '+/', '-_'), '=') $$;
create or replace function estudio_joana._assinatura_ligada(a jsonb, corpo text) returns boolean language plpgsql immutable as $$
declare c text; cd jsonb;
begin
  if a is null or jsonb_typeof(a) <> 'object' then return false; end if;
  if exists (select 1 from jsonb_object_keys(a) k where k not in ('credencial','autenticador','cliente','assinatura')) then return false; end if;
  if coalesce(a->>'credencial', '') !~ '^[A-Za-z0-9_-]+$' or coalesce(a->>'autenticador', '') !~ '^[A-Za-z0-9_-]+$'
     or coalesce(a->>'cliente', '') !~ '^[A-Za-z0-9_-]+$' or coalesce(a->>'assinatura', '') !~ '^[A-Za-z0-9_-]+$'
     or length(a->>'credencial') not between 8 and 200 or length(a->>'autenticador') not between 49 and 400
     or length(a->>'cliente') not between 20 and 3000 or length(a->>'assinatura') not between 60 and 200 then return false; end if;
  c := translate(a->>'cliente', '-_', '+/'); c := c || repeat('=', (4 - length(c) % 4) % 4);
  cd := convert_from(decode(c, 'base64'), 'UTF8')::jsonb;
  return cd->>'type' = 'webauthn.get' and cd->>'challenge' = estudio_joana._b64u(sha256(convert_to(corpo, 'UTF8')));
exception when others then return false;
end $$;

-- v5 · C-2: revisor visual válido = linha ativa com o corpo ESTUDIO-CADASTRO/1 revisor desta pessoa/projeto e a assinatura ligada a ele
create or replace function estudio_joana._revisor_valido(p_projeto text, p_pessoa uuid) returns boolean
language sql stable security definer set search_path = estudio_joana, public, pg_temp as $$
  select exists (select 1 from estudio_joana.revisores_visuais r where r.projeto = p_projeto and r.pessoa = p_pessoa and r.revogado_em is null
    and r.corpo ~ ('^ESTUDIO-CADASTRO/1 revisor ' || p_projeto || ' ' || p_pessoa::text || ' [^ ]+$') and estudio_joana._assinatura_ligada(r.assinatura, r.corpo)) $$;

-- v5.1 · CV-2: só a PRÓPRIA Joana responde como coordenação. O login do MCP tem papel em public.mcp_acessos (C-05 da Central: só o
-- papel 'joana' emite ordens como Joana); aqui vale o mesmo para responder ao solicitante e encaminhar ao Maestro. O login do Renato
-- (papel 'renato') e qualquer outro NÃO falam como a Joana. Sem mcp_acessos no banco = ninguém (falha fechada).
create or replace function estudio_joana._login_joana(p_uid text) returns boolean
language plpgsql stable security definer set search_path = estudio_joana, public, pg_temp as $$
declare ok boolean;
begin
  if coalesce(p_uid, '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or to_regclass('public.mcp_acessos') is null then return false; end if;
  execute 'select exists (select 1 from public.mcp_acessos where user_id = $1 and papel = ''joana'' and ativo)' into ok using p_uid::uuid;
  return coalesce(ok, false);
exception when others then return false;
end $$;

-- v5.1 · CV-2: uma linha de public.demanda_eventos com por = 'joana' (comentar_demanda do MCP do D1, que grava 'joana' para QUALQUER login)
-- só vira resposta da Joana na conversa se o registro do MCP (mcp_log, gravado pelo próprio servidor MCP) mostra o comentar_demanda
-- desta demanda e deste texto, com sucesso, por um login de papel 'joana', até 2 minutos depois. Sem isso, não aparece ao solicitante.
create or replace function estudio_joana._comentario_da_joana(p_demanda bigint, p_texto text, p_quando timestamptz) returns boolean
language plpgsql stable security definer set search_path = estudio_joana, public, pg_temp as $$
declare ok boolean;
begin
  if to_regclass('public.mcp_log') is null or to_regclass('public.mcp_acessos') is null then return false; end if;
  execute 'select exists (select 1 from public.mcp_log l join public.mcp_acessos a on a.user_id = l.user_id and a.papel = ''joana''
             where l.ferramenta = ''comentar_demanda'' and l.ok and l.args->>''id'' = $1::text and l.args->>''texto'' = $2
               and l.quando between $3 and $3 + interval ''2 minutes'')' into ok using p_demanda, p_texto, p_quando;
  return coalesce(ok, false);
exception when others then return false;
end $$;

-- v5 · guarda do Maestro (INTEGRACAO-D4-D7 §3.2): só encaminha a demanda visual cuja ÚLTIMA decisão (fora o aceite da entrega) é a
-- aprovação — ou o pedido de correção — DESTE MESMO conteúdo. ok | sem_aprovacao (428) | revogada / outro_conteudo (409).
create or replace function estudio_joana.guarda_maestro_visual(p_projeto text, p_revisao text, p_demanda text, p_hash text) returns jsonb
language plpgsql stable security definer set search_path = estudio_joana, public, pg_temp as $$
declare u estudio_joana.aprovacoes_visuais;
begin
  select * into u from estudio_joana.aprovacoes_visuais a where a.projeto = p_projeto and a.revisao = p_revisao and a.demanda = p_demanda and a.tipo <> 'aceite_entrega'
   order by a.seq desc limit 1;
  if u.seq is null then return jsonb_build_object('ok', false, 'status', 428, 'resultado', 'sem_aprovacao', 'erro', 'sem aprovação registrada no servidor'); end if;
  if u.tipo = 'revogacao' then return jsonb_build_object('ok', false, 'status', 409, 'resultado', 'revogada', 'erro', 'aprovação revogada'); end if;
  if u.hash_conteudo is distinct from p_hash then
    return jsonb_build_object('ok', false, 'status', 409, 'resultado', 'outro_conteudo', 'erro', 'a aprovação registrada é de outro conteúdo'); end if;
  return jsonb_build_object('ok', true, 'status', 200, 'resultado', 'ok', 'evento', u.hash, 'tipo', u.tipo);
end $$;

-- v5 · C-2: confere as cadeias das decisões (anterior → hash, hash = SHA-256 do canônico, canônico = evento sem o hash).
-- v5.1 (I-2): uma cadeia por (projeto, revisão, demanda); só as do projeto pedido (null = todas, para a conferência do Renato).
-- A contagem devolvida é só a desse projeto (nada de outro projeto vaza pela conferência).
drop function if exists estudio_joana._cadeia_aprovacoes();
create or replace function estudio_joana._cadeia_aprovacoes(p_projeto text) returns jsonb language plpgsql stable security definer set search_path = estudio_joana, public, pg_temp as $$
declare a record; ant text; n int := 0; k int := 0; ch text := null; cur text := null;
begin
  for a in select * from estudio_joana.aprovacoes_visuais where p_projeto is null or projeto = p_projeto order by projeto, revisao, demanda, seq loop
    if ch is distinct from (a.projeto || '|' || a.revisao || '|' || a.demanda) then ch := a.projeto || '|' || a.revisao || '|' || a.demanda; ant := repeat('0', 64); k := 0; end if;
    n := n + 1; k := k + 1; cur := a.revisao || ' ' || a.demanda || ' #' || a.seq;
    if a.seq <> k or a.anterior <> ant or a.hash <> 'sha256:' || estudio_joana._sha(a.canonico) or a.canonico::jsonb <> a.evento - 'hash'
       or a.evento->>'hash' <> a.hash or a.evento->>'anterior' <> a.anterior or (a.evento->>'seq')::bigint <> a.seq
       or a.evento->>'projeto' <> a.projeto or a.evento->>'revisao' <> a.revisao or a.evento->>'demanda' <> a.demanda then
      return jsonb_build_object('ok', false, 'quebra', cur); end if;
    ant := a.hash;
  end loop;
  return jsonb_build_object('ok', true, 'eventos', n);
exception when others then return jsonb_build_object('ok', false, 'quebra', cur);
end $$;

-- v5.2 · recebimento/1: o que entra na caixa da Joana. Mensagem do solicitante exige RESPOSTA; os avisos (impedimento, vínculo recusado,
-- aprovado, aprovação visual) exigem só TRATAMENTO. Uma resposta da Joana (responder OU comentar_demanda importado) responde todas as
-- mensagens pendentes daquele pedido que vieram antes dela — é o fio da conversa.
create or replace function estudio_joana._tipo_entrada(t text) returns text language sql immutable as $$
  select case when t in ('pedido','mensagem_solicitante','correcao_solicitada') then 'resposta'
              when t in ('impedimento','vinculo_recusado','aprovado','aprovacao_visual') then 'tratamento' end $$;
create or replace function estudio_joana._recebimento_evento() returns trigger language plpgsql security definer set search_path = estudio_joana, public, pg_temp as $$
begin
  if estudio_joana._tipo_entrada(new.tipo) is not null then
    insert into estudio_joana.recebimento (evento, protocolo, tipo, exige_resposta, disponivel_em)
      values (new.seq, new.protocolo, new.tipo, estudio_joana._tipo_entrada(new.tipo) = 'resposta', new.em) on conflict (evento) do nothing;
  elsif new.tipo = 'resposta_joana' then
    -- v5.5 · item 5: a resposta só cobre o que ela pode ter respondido. Sem responde_a (comentário importado, porta antiga): só o que
    -- chegou até a hora de ORIGEM da resposta. v5.5 · C-3c: com responde_a (MCP, recebedor ou Joana integral do D1), SÓ aquela mensagem —
    -- nem as anteriores (antes: o fio até ela): fora de ordem, simultâneas e recuperação, cada mensagem recebe a sua resposta.
    update estudio_joana.recebimento set situacao = 'respondida', respondido_em = new.em, resposta = new.seq, reservado_por = null, reservado_ate = null
     where protocolo = new.protocolo and exige_resposta and situacao = 'pendente' and evento < new.seq
       and case when new.dados ? 'responde_a' then evento = (new.dados->>'responde_a')::bigint else disponivel_em <= new.origem_em end;
  end if;
  return null;
end $$;
drop trigger if exists eventos_recebimento on estudio_joana.eventos;
create trigger eventos_recebimento after insert on estudio_joana.eventos for each row execute function estudio_joana._recebimento_evento();
-- a linha do recebimento não volta atrás: o evento, o pedido, o tipo e a hora de chegada nunca mudam; respondida/tratada não reabre
create or replace function estudio_joana._recebimento_protegido() returns trigger language plpgsql as $$
begin
  if tg_op = 'DELETE' then raise exception 'recebimento: não se apaga (evento %)', old.evento; end if;
  if new.evento <> old.evento or new.protocolo <> old.protocolo or new.tipo <> old.tipo or new.exige_resposta <> old.exige_resposta
     or new.disponivel_em <> old.disponivel_em or new.primeira_entrega is distinct from coalesce(old.primeira_entrega, new.primeira_entrega)
     or new.entregas < old.entregas then raise exception 'recebimento: campo de origem não muda (evento %)', old.evento; end if;
  if old.situacao <> 'pendente' and (new.situacao <> old.situacao or new.resposta is distinct from old.resposta or new.respondido_em is distinct from old.respondido_em
     or new.tratado_em is distinct from old.tratado_em) then raise exception 'recebimento: % não reabre (evento %)', old.situacao, old.evento; end if;
  if old.confirmado_em is not null and (new.confirmado_em is distinct from old.confirmado_em or new.confirmacao is distinct from old.confirmacao
     or new.confirmacao_origem is distinct from old.confirmacao_origem) then
    raise exception 'recebimento: a confirmação de recebimento não muda (evento %)', old.evento; end if;
  if new.recuperacoes < old.recuperacoes then raise exception 'recebimento: o contador de recuperações só sobe (evento %)', old.evento; end if;
  return new;
end $$;
drop trigger if exists recebimento_protegido on estudio_joana.recebimento;

create trigger recebimento_protegido before update or delete on estudio_joana.recebimento for each row execute function estudio_joana._recebimento_protegido();
-- carga inicial (sobre a v4/v5.1 já com dados): mensagem já seguida de resposta = respondida; aviso antigo = tratado (anterior ao
-- recebimento/1); mensagem antiga SEM resposta fica pendente (é exatamente o que a Joana ainda deve)
insert into estudio_joana.recebimento (evento, protocolo, tipo, exige_resposta, disponivel_em, situacao, respondido_em, resposta, tratado_em, tratado_por, motivo)
select e.seq, e.protocolo, e.tipo, estudio_joana._tipo_entrada(e.tipo) = 'resposta', e.em,
       case when estudio_joana._tipo_entrada(e.tipo) = 'resposta' then case when r.seq is null then 'pendente' else 'respondida' end else 'tratada' end,
       case when estudio_joana._tipo_entrada(e.tipo) = 'resposta' then r.em end, case when estudio_joana._tipo_entrada(e.tipo) = 'resposta' then r.seq end,
       case when estudio_joana._tipo_entrada(e.tipo) = 'tratamento' then e.em end, case when estudio_joana._tipo_entrada(e.tipo) = 'tratamento' then 'carga' end,
       case when estudio_joana._tipo_entrada(e.tipo) = 'tratamento' then 'anterior ao recebimento/1' end
  from estudio_joana.eventos e
  left join lateral (select x.seq, x.em from estudio_joana.eventos x where x.protocolo = e.protocolo and x.tipo = 'resposta_joana' and x.seq > e.seq order by x.seq limit 1) r on true
 where estudio_joana._tipo_entrada(e.tipo) is not null
on conflict (evento) do nothing;

-- o item como o recebedor o vê: a mensagem, o pedido e o CONTEXTO (as últimas 30 falas da conversa, visão integral da Joana)
create or replace function estudio_joana._item_recebimento(rc estudio_joana.recebimento) returns jsonb
language sql stable security definer set search_path = estudio_joana, public, pg_temp as $$
  select jsonb_build_object('evento', rc.evento, 'protocolo', rc.protocolo, 'tipo', rc.tipo, 'exige', case when rc.exige_resposta then 'resposta' else 'tratamento' end,
    'situacao', case when rc.situacao = 'pendente' and rc.entregas > 0 then 'recebida' else rc.situacao end, 'entregas', rc.entregas, 'reentrega', rc.entregas > 1,
    'disponivel_em', rc.disponivel_em, 'primeira_entrega', rc.primeira_entrega, 'reservado_ate', rc.reservado_ate, 'confirmado_em', rc.confirmado_em,
    'recuperacoes', rc.recuperacoes, 'recuperado_em', rc.recuperado_em,
    'idem_resposta', 'jna-' || left(estudio_joana._sha('estudio_joana.recebimento/1 resposta ' || rc.evento), 24),
    'mensagem', (select estudio_joana._para_tela(e) from estudio_joana.eventos e where e.seq = rc.evento),
    'pedido', (select jsonb_strip_nulls(jsonb_build_object('projeto', x.projeto, 'demanda', x.demanda, 'solicitante_nome', x.solicitante_nome,
                 'demanda_visual', x.demanda_visual, 'revisao_visual', x.revisao_visual, 'situacao', estudio_joana._situacao(x.protocolo),
                 'tarefas', (select jsonb_agg(en.tarefa order by en.em) from estudio_joana.encaminhamentos en where en.protocolo = x.protocolo)))
               from estudio_joana.pedidos x where x.protocolo = rc.protocolo),
    'contexto', (select coalesce(jsonb_agg(estudio_joana._para_tela(z) order by z.seq), '[]'::jsonb)
                   from (select * from estudio_joana.eventos e where e.protocolo = rc.protocolo and e.seq <= greatest(rc.evento, coalesce(rc.resposta, 0))
                         order by e.seq desc limit 30) z)) $$;

-- v5.3 · confirmação TÉCNICA de uma mensagem (linha já travada por quem chama). Uma só por mensagem: a fonte do evento é única e a linha
-- guarda a confirmação; não muda a situação nem conta como resposta. Resposta já dada = dispensada (nada é gravado).
create or replace function estudio_joana._confirmar_recebimento(rc estudio_joana.recebimento, p_quando timestamptz default null) returns jsonb
language plpgsql security definer set search_path = estudio_joana, public, pg_temp as $$
declare x jsonb;
begin
  if not rc.exige_resposta then return jsonb_build_object('status', 422, 'erro', 'é um aviso interno: não há o que confirmar ao solicitante'); end if;
  if rc.confirmado_em is not null then
    return jsonb_build_object('status', 200, 'ja_confirmado', true, 'evento', rc.evento, 'confirmado_em', rc.confirmado_em, 'origem', rc.confirmacao_origem); end if;
  if rc.situacao <> 'pendente' then return jsonb_build_object('status', 200, 'dispensada', true, 'evento', rc.evento, 'situacao', rc.situacao); end if;
  -- v5.5 · item 1: nada entra na conversa (antes: evento recebimento_confirmado com texto automático); só o registro interno
  update estudio_joana.recebimento set confirmado_em = coalesce(p_quando, clock_timestamp()), confirmacao_origem = case when p_quando is null then 'manual' else 'v0.2' end
   where evento = rc.evento returning * into rc;
  return jsonb_build_object('status', 201, 'evento', rc.evento, 'confirmado_em', rc.confirmado_em, 'origem', rc.confirmacao_origem, 'na_conversa', false);
end $$;

-- v5.3 · a confirmação técnica vem do RECEBIMENTO AUTOMÁTICO v0.2 do D1 (prova_eventos, f3e6a01), SÓ LENDO as tabelas dele: quando um
-- evento solutions.estudio.mensagem desta mensagem foi ENTREGUE (HTTP 2xx no callback da Joana), a mensagem ganha a confirmação técnica
-- com a hora da entrega. Reentrega, nova tentativa ou duas assinaturas = a mesma confirmação (uma por mensagem). Sem o v0.2 no banco, nada.
create or replace function estudio_joana._confirmar_pelos_eventos(p_protocolo text default null) returns int
language plpgsql security definer set search_path = estudio_joana, public, pg_temp as $$
declare r record; rc estudio_joana.recebimento; n int := 0;
begin
  if to_regclass('prova_eventos.envios') is null or to_regclass('prova_eventos.assinaturas') is null then return 0; end if;
  for r in execute $q$
    select rc0.evento, min(v.entregue_em) quando from estudio_joana.recebimento rc0
      join prova_eventos.envios v on v.event_id like 'evt_est_%' and v.entregue_em is not null
       and (v.corpo::jsonb #>> '{data,protocolo}') = rc0.protocolo and (v.corpo::jsonb #>> '{data,seq}') = rc0.evento::text
      join prova_eventos.assinaturas s on s.id = v.assinatura and s.nome = 'solutions.estudio.mensagem'
     where rc0.situacao = 'pendente' and rc0.exige_resposta and rc0.confirmado_em is null and ($1 is null or rc0.protocolo = $1)
     group by rc0.evento order by rc0.evento$q$ using p_protocolo loop
    select * into rc from estudio_joana.recebimento where evento = r.evento and confirmado_em is null and situacao = 'pendente' for update skip locked;
    if rc.evento is not null then perform estudio_joana._confirmar_recebimento(rc, r.quando); n := n + 1; end if;
    rc := null;
  end loop;
  return n;
end $$;

-- traz para o pedido o que aconteceu fora; idempotente pela fonte; a hora de origem vem da origem
create or replace function estudio_joana._sincronizar(p_protocolo text) returns int
language plpgsql security definer set search_path = estudio_joana, public, pg_temp as $$
declare pd estudio_joana.pedidos; r record; n int := 0; x jsonb; tipo text; motivo text; autor text; ent text; par text[]; vin text; ult jsonb;
begin
  select * into pd from estudio_joana.pedidos where protocolo = p_protocolo;
  if pd.protocolo is null then return 0; end if;
  -- 1. respostas da Joana pelo comentar_demanda de hoje (por = 'joana'); as do estudio_responder entram direto ('joana:estudio')
  --    v5.1 · CV-2: só as que o registro do MCP mostra vindas do login PRÓPRIO da Joana (_comentario_da_joana)
  for r in select id, texto, quando from public.demanda_eventos where demanda = pd.demanda and por = 'joana'
             and estudio_joana._comentario_da_joana(pd.demanda, texto, quando) order by id loop
    x := estudio_joana._evento(pd.protocolo, 'resposta_joana', 'joana', 'joana', left(r.texto, 4000), '{}'::jsonb, 'demanda_evento:' || r.id, r.quando);
    n := n + (x->>'novo')::boolean::int;
  end loop;
  -- 2. A-1: tarefa com `demanda` deste pedido só se liga se for do MESMO projeto e citar o PROTOCOLO no título ou na descrição
  for r in select t.id, t.projeto, t.criado_em, coalesce(t.envelope #>> '{tarefa,titulo}', '') || ' ' || coalesce(t.envelope #>> '{tarefa,descricao}', '') txt
             from pts_hml.tarefas t where t.envelope #>> '{tarefa,demanda}' = pd.demanda::text
              and not exists (select 1 from estudio_joana.encaminhamentos en where en.tarefa = t.id) order by t.criado_em, t.id loop
    motivo := case when r.projeto is distinct from pd.projeto then 'a tarefa é do projeto ' || coalesce(r.projeto, '?') || ' e o pedido é do projeto ' || pd.projeto
                   when position(pd.protocolo in r.txt) = 0 then 'a tarefa não cita o protocolo ' || pd.protocolo || ' (use estudio_encaminhar ou escreva o protocolo na descrição)'
                   -- v5: demanda visual só se encaminha pela guarda do Maestro (estudio_encaminhar com o hash do conteúdo aprovado)
                   when pd.demanda_visual is not null then 'o pedido é da demanda visual ' || pd.demanda_visual || ' (' || pd.revisao_visual || '): encaminhe com estudio_encaminhar e o hash do conteúdo aprovado (guarda do Maestro)'
              end;
    if motivo is null then
      insert into estudio_joana.encaminhamentos (protocolo, tarefa, modo) values (pd.protocolo, r.id, 'protocolo_na_tarefa') on conflict do nothing;
    else
      x := estudio_joana._evento(pd.protocolo, 'vinculo_recusado', 'sistema', 'estudio', 'Tarefa ' || r.id || ' NÃO ligada: ' || motivo || '.',
             jsonb_build_object('tarefa', r.id), 'vinculo_recusado:' || r.id, r.criado_em);
    end if;
  end loop;
  for r in select en.tarefa, t.criado_em from estudio_joana.encaminhamentos en join pts_hml.tarefas t on t.id = en.tarefa where en.protocolo = pd.protocolo loop
    x := estudio_joana._evento(pd.protocolo, 'encaminhado', 'joana', 'joana', 'Pedido encaminhado ao Maestro como tarefa ' || r.tarefa || '.',
           jsonb_build_object('tarefa', r.tarefa), 'tarefa:' || r.tarefa, r.criado_em);
    n := n + (x->>'novo')::boolean::int;
  end loop;
  -- 3. fases das ordens dessas tarefas (Maestro). M-1 (VINCULO/1.1, R-V1): o PAPEL da ordem decide o que o fato significa.
  --    executar: conclusão só é 'entrega' com a linha ENTREGA: repo= ramo= commit=<40>; sem ela é andamento.
  --    revisar/auditar: 'revisao' (em_revisao), e a conclusão com PARECER: CORRIGIR|APROVADO vira correcao_solicitada|aprovado.
  --    informar, parar, credencial, controle: não entram na conversa do pedido.
  --    V-1 (v4): o PARECER só vale ligado — ordem endereçada ao REVISOR (desenvolvedor-3 ou o revisor da tarefa; nunca o executor da tarefa
  --    nem quem fez a entrega), `ordem=` é a PRÓPRIA ordem e `commit=` é o da ÚLTIMA entrega registrada antes dele. Senão: 'revisao' + motivo.
  for r in select a.id, a.fase, a.detalhe, a.por, a.em, o.codigo, o.ordem_id, o.tarefa, o.tipo otipo, o.para, t.executor, t.revisor from pts_hml.ordem_atividade a
             join pts_hml.ordens o on o.id = a.ordem join estudio_joana.encaminhamentos en on en.tarefa = o.tarefa and en.protocolo = pd.protocolo
             join pts_hml.tarefas t on t.id = o.tarefa
            where a.fase in ('emitida','recebida','sessao_iniciada','execucao','retomada','impedimento','acionamento_falhou','conclusao','cancelada')
              and o.tipo in ('executar','revisar','auditar')
            order by a.id loop
    ent := null; par := null;
    if r.otipo = 'executar' then
      -- v5.3: a forma é a da trava original do D1 (63a50e3, pts_hml.d1_entrega_motivo) e do leitor do laço (lerEntrega): espaços e tabs
      -- entre os campos, repo dono/nome, sha de 40 minúsculos; vale a ÚLTIMA linha. Antes (v5.2) só a forma exata: a entrega aceita pela
      -- trava do D1 com espaço a mais virava "andamento" para o solicitante. O \r final cobre a conclusão em CRLF: a trava do D1 parte as
      -- linhas em \r?\n e aceita; a Central grava o \r; sem ele aqui o solicitante veria "andamento" (sonda TE-2, caso CRLF).
      if r.fase = 'conclusao' then ent := (select t.m[1] from regexp_matches(coalesce(r.detalhe, ''),
          '(?n)^[ \t]*ENTREGA:[ \t]*repo=[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+[ \t]+ramo=[^ \t]+[ \t]+commit=([0-9a-f]{40})[ \t\r]*$', 'g') with ordinality t(m, i)
          order by t.i desc limit 1); end if;
      tipo := case when r.fase = 'conclusao' and ent is not null then 'entrega' when r.fase = 'conclusao' then 'andamento'
                   when r.fase in ('impedimento','acionamento_falhou','cancelada') then 'impedimento' else 'andamento' end;
      autor := 'maestro';
    else
      if r.fase = 'conclusao' then
        par := regexp_match(coalesce(r.detalhe, ''), '(?n)^PARECER: (APROVADO|CORRIGIR) ordem=([^ \t]+) commit=([0-9a-f]{40}) parecer=([^ \t@]+@[0-9a-f]{40}/[^ \t]+) sha256=([0-9a-f]{64})[ \t]*$');
      end if;
      vin := null;
      if par is not null then
        select e.dados into ult from estudio_joana.eventos e where e.protocolo = pd.protocolo and e.tipo = 'entrega' order by e.seq desc limit 1;
        vin := case when r.para is distinct from 'desenvolvedor-3' and r.para is distinct from r.revisor then 'a ordem não é do revisor (' || coalesce(r.para, '?') || ')'
                    when r.para = r.executor then 'a ordem é do próprio executor da tarefa'
                    when ult is null then 'parecer antes de qualquer entrega registrada'
                    when r.para = (select o2.para from pts_hml.ordens o2 where coalesce(o2.ordem_id, o2.codigo) = ult->>'ordem' limit 1) then 'quem audita é quem entregou'
                    when par[2] is distinct from coalesce(r.ordem_id, r.codigo) and par[2] is distinct from r.codigo then 'o parecer cita outra ordem (' || par[2] || ')'
                    when par[3] is distinct from ult->>'commit' then 'o parecer cita o commit ' || par[3] || ', não o da última entrega (' || coalesce(ult->>'commit', '?') || ')'
               end;
        if vin is not null then par := null; end if;
      end if;
      tipo := case when par[1] = 'CORRIGIR' then 'correcao_solicitada' when par[1] = 'APROVADO' then 'aprovado' else 'revisao' end;
      autor := 'revisor';
    end if;
    x := estudio_joana._evento(pd.protocolo, tipo, autor, r.por,
           case r.fase when 'emitida' then 'Ordem emitida.' when 'recebida' then 'O agente recebeu a ordem.' when 'sessao_iniciada' then 'O agente começou a sessão.'
             when 'execucao' then 'Em execução.' when 'retomada' then 'Ordem retomada.' when 'cancelada' then 'Ordem cancelada.'
             else left(coalesce(r.detalhe, ''), 2000) end,
           jsonb_strip_nulls(jsonb_build_object('ordem', coalesce(r.ordem_id, r.codigo), 'fase', r.fase, 'tarefa', r.tarefa, 'papel', r.otipo,
             'commit', coalesce(ent, par[3]), 'veredito', par[1], 'vinculo_recusado', vin)), 'atividade:' || r.id, r.em);
    n := n + (x->>'novo')::boolean::int;
  end loop;
  -- 4. parecer do D3 reprovando = correção vinda da revisão (emissor d3-hml E ator desenvolvedor-3)
  for r in select ev.tarefa, ev.seq, ev.gravado_em, ev.dados->>'texto' texto, substring(ev.dados->>'texto' from '^\[D3\] PARECER/1 reprovado ([0-9a-f]{40})') commit
             from pts_hml.eventos ev join estudio_joana.encaminhamentos en on en.tarefa = ev.tarefa and en.protocolo = pd.protocolo
            where ev.tipo = 'nota' and ev.emissor = 'd3-hml' and ev.por = 'desenvolvedor-3' and ev.dados->>'texto' ~ '^\[D3\] PARECER/1 reprovado [0-9a-f]{40}'
            order by ev.tarefa, ev.seq loop
    x := estudio_joana._evento(pd.protocolo, 'correcao_solicitada', 'revisor', 'desenvolvedor-3', left(r.texto, 4000),
           jsonb_build_object('tarefa', r.tarefa, 'commit', r.commit), 'pts:' || r.tarefa || ':' || r.seq, r.gravado_em);
    n := n + (x->>'novo')::boolean::int;
  end loop;
  -- 5. v5.3: confirmação técnica pelas entregas do recebimento automático v0.2 do D1 (só leitura das tabelas dele)
  n := n + estudio_joana._confirmar_pelos_eventos(pd.protocolo);
  return n;
end $$;

-- A-16: só os pedidos com novidade desde a última marca (com 10 min de sobreposição, por segurança contra transações lentas)
create or replace function estudio_joana._sincronizar_novidades() returns int
language plpgsql security definer set search_path = estudio_joana, public, pg_temp as $$
declare desde timestamptz; agora timestamptz := clock_timestamp(); prot text; n int := 0;
begin
  perform pg_advisory_xact_lock(hashtext('estudio_joana.marca'));
  select valor - interval '10 minutes' into desde from estudio_joana.marcas where chave = 'caixa';
  desde := coalesce(desde, '-infinity');
  for prot in
    select x.protocolo from estudio_joana.pedidos x join public.demanda_eventos d on d.demanda = x.demanda where d.quando >= desde and d.por = 'joana'
    union select x.protocolo from estudio_joana.pedidos x join pts_hml.tarefas t on t.envelope #>> '{tarefa,demanda}' = x.demanda::text where t.criado_em >= desde
    union select en.protocolo from estudio_joana.encaminhamentos en join pts_hml.ordens o on o.tarefa = en.tarefa join pts_hml.ordem_atividade a on a.ordem = o.id where a.em >= desde
    union select en.protocolo from estudio_joana.encaminhamentos en join pts_hml.eventos ev on ev.tarefa = en.tarefa where ev.gravado_em >= desde and ev.emissor = 'd3-hml'
  loop n := n + 1; perform estudio_joana._sincronizar(prot); end loop;
  perform estudio_joana._confirmar_pelos_eventos(null);   -- v5.3: entregas do v0.2 do D1 (o evento não muda nada do PTS, por isso fora da marca)
  insert into estudio_joana.marcas (chave, valor) values ('caixa', agora) on conflict (chave) do update set valor = excluded.valor;
  return n;
end $$;

-- anexos (item 7): lista validada; a rota só chama depois de gravar o arquivo e conferir o SHA-256 no Storage
create or replace function estudio_joana._validar_anexos(a jsonb) returns text language plpgsql immutable as $$
declare x jsonb;
begin
  if a is null then return null; end if;
  if jsonb_typeof(a) <> 'array' then return 'anexos deve ser uma lista'; end if;
  if jsonb_array_length(a) > 10 then return 'no máximo 10 anexos por mensagem'; end if;
  for x in select * from jsonb_array_elements(a) loop
    if jsonb_typeof(x) <> 'object' or exists (select 1 from jsonb_object_keys(x) k where k not in ('sha256','nome','tipo','tamanho','origem','duracao_s','transcricao','hash_original')) then
      return 'anexo com campo não aceito'; end if;
    if coalesce(x->>'sha256', '') !~ '^[0-9a-f]{64}$' then return 'anexo sem SHA-256'; end if;
    if coalesce(x->>'tipo', '') not in ('image/png','image/jpeg','image/webp','image/gif','application/pdf','text/plain','audio/webm','audio/ogg','audio/mp4','audio/mpeg','audio/wav') then
      return 'tipo de anexo não aceito: ' || coalesce(x->>'tipo', '?'); end if;
    if coalesce(x->>'tamanho', '') !~ '^[0-9]{1,9}$' or (x->>'tamanho')::bigint not between 1 and 26214400 then return 'anexo de 1 byte a 25 MB'; end if;
    if coalesce(x->>'origem', 'anexo') not in ('anexo','imagem_marcada','audio') then return 'origem de anexo inválida'; end if;
    if (coalesce(x->>'origem', 'anexo') = 'audio') <> (x->>'tipo' like 'audio/%') then return 'áudio só com tipo audio/* (e vice-versa)'; end if;
    if x->>'origem' = 'imagem_marcada' and x->>'tipo' not like 'image/%' then return 'imagem marcada precisa ser imagem'; end if;
    if x ? 'duracao_s' and (coalesce(x->>'duracao_s', '') !~ '^[0-9]{1,3}$' or (x->>'duracao_s')::int not between 1 and 600) then return 'áudio de 1 a 600 segundos'; end if;
    if x ? 'hash_original' and coalesce(x->>'hash_original', '') !~ '^[0-9a-f]{64}$' then return 'hash_original inválido'; end if;
    if length(coalesce(x->>'transcricao', '')) > 4000 or length(coalesce(x->>'nome', '')) not between 1 and 200 then return 'nome ou transcrição fora do tamanho'; end if;
  end loop;
  return null;
end $$;
create or replace function estudio_joana._gravar_anexos(p_protocolo text, p_seq bigint, a jsonb) returns void
language sql security definer set search_path = estudio_joana, public, pg_temp as $$
  insert into estudio_joana.anexos (protocolo, sha256, seq_evento, nome, tipo, tamanho, origem, duracao_s, transcricao, hash_original)
  select p_protocolo, x->>'sha256', p_seq, x->>'nome', x->>'tipo', (x->>'tamanho')::bigint, coalesce(x->>'origem', 'anexo'),
         (x->>'duracao_s')::int, nullif(x->>'transcricao', ''), x->>'hash_original'
    from jsonb_array_elements(coalesce(a, '[]'::jsonb)) x
  on conflict (protocolo, sha256) do nothing;
  -- v5.5 · item 3: toda mensagem guarda o vínculo com os SEUS anexos, mesmo o arquivo já existindo no pedido
  insert into estudio_joana.anexos_mensagens (protocolo, sha256, seq_evento)
  select p_protocolo, x->>'sha256', p_seq from jsonb_array_elements(coalesce(a, '[]'::jsonb)) x
  on conflict do nothing $$;

-- hora ISO em UTC (…Z); qualquer outra coisa = null (nunca exceção)
create or replace function estudio_joana._ts(t text) returns timestamptz language plpgsql stable as $$
begin
  if coalesce(t, '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\.[0-9]{1,6})?Z$' then return null; end if;
  return t::timestamptz;
exception when others then return null;
end $$;

create or replace function estudio_joana._desde(p jsonb) returns bigint language sql immutable as $$
  select case when p->>'desde' is null then 0 when p->>'desde' ~ '^[0-9]{1,18}$' then (p->>'desde')::bigint else -1 end $$;

-- B-1 (v4): corpo de cadastro/ciência conferido (igual ao esperado, hora ≤ 10 min, assinatura ligada, uma vez só). null = ok
create or replace function estudio_joana._cadastro_assinado(p jsonb, tit text) returns jsonb
language plpgsql security definer set search_path = estudio_joana, public, pg_temp as $$
begin
  if p->>'corpo' is null or p->'assinatura' is null then
    return jsonb_build_object('status', 403, 'erro', 'cadastro e ciência só com a passkey do Renato (o texto "renato.couto" não basta)'); end if;
  if estudio_joana._ts(p->>'em') is null or estudio_joana._ts(p->>'em') not between now() - interval '10 minutes' and now() + interval '1 minute' then
    return jsonb_build_object('status', 422, 'erro', 'hora da passkey fora da janela de 10 minutos'); end if;
  if coalesce(p->>'corpo', '') <> tit or not estudio_joana._assinatura_ligada(p->'assinatura', tit) then
    return jsonb_build_object('status', 403, 'erro', 'cadastro e ciência só com a passkey do Renato sobre ' || split_part(tit, ' ', 1) || ' (corpo e assinatura)'); end if;
  insert into estudio_joana.cadastro_assinaturas (corpo) values (tit) on conflict do nothing;
  if not found then return jsonb_build_object('status', 409, 'erro', 'esta assinatura de cadastro já foi usada'); end if;
  return null;
end $$;

-- N-2 (v4): usos GASTOS de uma autorização contados pelos registros só de inserção (nunca pela coluna `usos`, que é só espelho)
create or replace function estudio_joana._usados(p_aut bigint) returns int language sql stable as $$
  select greatest((select count(*) from estudio_joana.usos_motor u where u.autorizacao = p_aut),
                  (select count(*) from estudio_joana.eventos e where e.tipo = 'motor_uso' and e.dados->>'autorizacao' = p_aut::text))::int $$;

-- v5.5 · item 4: a Joana integral do D1 está atendendo AGORA esta mensagem? Devolve o seq da mensagem (ou nulo). Só LÊ joana_memoria
-- (sem ela no banco = nulo, nada muda). O idem tem de ser o que o núcleo do D1 calcula para essa mensagem: jin- + sha256('protocolo|seq').
create or replace function estudio_joana._joana_integral_atende(p_protocolo text, p_idem text) returns bigint
language plpgsql stable security definer set search_path = estudio_joana, public, pg_temp as $$
declare sq bigint;
begin
  if to_regclass('joana_memoria.chamadas') is null or coalesce(p_idem, '') !~ '^jin-[0-9a-f]{24}$' then return null; end if;
  execute $q$select c.seq_origem from joana_memoria.chamadas c
              where c.protocolo = $1 and c.lease_ate > clock_timestamp() and c.concluida_em is null and c.devolvida_em is null
                and 'jin-' || left(encode(sha256(convert_to(c.protocolo || '|' || c.seq_origem, 'UTF8')), 'hex'), 24) = $2
              order by c.seq_origem desc limit 1$q$ into sq using p_protocolo, p_idem;
  return sq;
end $$;
-- v5.5 · item 5 (para o D1): a mensagem (protocolo, seq) já foi respondida ou tratada? Pela linha do recebimento (uma resposta por
-- mensagem), não por "existe alguma resposta depois dela" — que dá como respondida a mensagem que chegou durante a resposta anterior.
create or replace function estudio_joana.mensagem_respondida(p_protocolo text, p_seq bigint) returns boolean
language sql stable security definer set search_path = estudio_joana, public, pg_temp as $$
  select coalesce((select rc.situacao <> 'pendente' from estudio_joana.recebimento rc where rc.protocolo = p_protocolo and rc.evento = p_seq), false) $$;
revoke all on function estudio_joana.mensagem_respondida(text, bigint) from public;

create or replace function public.estudio_joana(op text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = estudio_joana, public, pg_temp as $$
declare
  pd estudio_joana.pedidos; pj record; sha text; prot text; dem bigint; nome text; tit text; x jsonb; dia text; n int; ult text; m jsonb;
  au estudio_joana.autorizacoes_motor; ds bigint; tp text; s bigint; exp timestamptz; v_usos int; r record; ca text[];
  av estudio_joana.aprovacoes_visuais; ev jsonb; vm text; ve text; nt text; pap text; rc estudio_joana.recebimento; ids bigint[];
begin
  if p is null or jsonb_typeof(p) <> 'object' then return jsonb_build_object('status', 400, 'erro', 'parâmetros devem ser um objeto'); end if;

  if op = 'registrar' then
    if exists (select 1 from jsonb_object_keys(p) k where k not in ('pedido_id','projeto','solicitante','solicitante_nome','texto','trabalho','anexos','demanda_visual','revisao_visual','nova_conversa')) then
      return jsonb_build_object('status', 422, 'erro', 'campos não aceitos no pedido'); end if;
    if coalesce(p->>'pedido_id', '') !~ '^ped-[0-9a-f]{24}$' then return jsonb_build_object('status', 422, 'erro', 'pedido_id inválido'); end if;
    if coalesce(p->>'solicitante', '') !~ '^[0-9a-f-]{36}$' or not exists (select 1 from auth.users u where u.id = (p->>'solicitante')::uuid) then
      return jsonb_build_object('status', 403, 'erro', 'solicitante desconhecido'); end if;
    nome := btrim(coalesce(p->>'solicitante_nome', ''));
    if length(nome) not between 1 and 120 then return jsonb_build_object('status', 422, 'erro', 'nome do solicitante obrigatório'); end if;
    if length(btrim(coalesce(p->>'texto', ''))) not between 10 and 4000 then return jsonb_build_object('status', 422, 'erro', 'o pedido precisa ter de 10 a 4000 caracteres'); end if;
    if p ? 'nova_conversa' and jsonb_typeof(p->'nova_conversa') <> 'boolean' then return jsonb_build_object('status', 422, 'erro', 'nova_conversa deve ser true ou false'); end if;
    if p ? 'trabalho' and coalesce(p->>'trabalho', '') !~ '^[A-Z]{3}-[0-9]{8}-[0-9]{4,6}$' then return jsonb_build_object('status', 422, 'erro', 'trabalho fora do formato'); end if;
    if p ? 'demanda_visual' and coalesce(p->>'demanda_visual', '') !~ '^DV-[0-9]{3}$' then return jsonb_build_object('status', 422, 'erro', 'demanda_visual fora do formato (DV-001)'); end if;
    if (p ? 'demanda_visual') <> (p ? 'revisao_visual') or (p ? 'revisao_visual' and length(coalesce(p->>'revisao_visual', '')) not between 1 and 120) then
      return jsonb_build_object('status', 422, 'erro', 'demanda_visual vai sempre com revisao_visual (a revisão do D6 em que ela foi marcada)'); end if;
    tp := estudio_joana._validar_anexos(p->'anexos'); if tp is not null then return jsonb_build_object('status', 422, 'erro', tp); end if;
    select id, ativo into pj from public.projetos where id = p->>'projeto';
    if pj.id is null then return jsonb_build_object('status', 404, 'erro', 'projeto inexistente'); end if;
    if not pj.ativo then return jsonb_build_object('status', 409, 'erro', 'projeto arquivado'); end if;
    m := estudio_joana._membro(p->>'projeto', (p->>'solicitante')::uuid, 'criar'); if m is not null then return m; end if;
    sha := estudio_joana._sha(estudio_joana._norm(p->>'texto'));
    perform pg_advisory_xact_lock(hashtext('estudio_joana.pedido:' || (p->>'pedido_id')));
    perform pg_advisory_xact_lock(hashtext('estudio_joana.dup:' || (p->>'solicitante') || (p->>'projeto') || sha));
    if p ? 'demanda_visual' then perform pg_advisory_xact_lock(hashtext('estudio_joana.dv:' || (p->>'projeto') || ':' || (p->>'revisao_visual') || ':' || (p->>'demanda_visual'))); end if;
    -- 1. o mesmo pedido_id (recarregar, segundo toque, rede caiu, reenvio tardio — sem limite de tempo), direto ou como apelido (A-4)
    select x0.* into pd from estudio_joana.pedidos x0
     where x0.pedido_id = p->>'pedido_id' or x0.protocolo = (select ap.protocolo from estudio_joana.pedido_apelidos ap where ap.pedido_id = p->>'pedido_id') limit 1;
    if found then
      if pd.texto_sha256 = sha and pd.projeto = p->>'projeto' and pd.solicitante = (p->>'solicitante')::uuid and pd.demanda_visual is not distinct from p->>'demanda_visual'
         and pd.revisao_visual is not distinct from p->>'revisao_visual' then
        return jsonb_build_object('status', 200, 'protocolo', pd.protocolo, 'demanda', pd.demanda, 'ja_existia', true, 'situacao', estudio_joana._situacao(pd.protocolo)); end if;
      return jsonb_build_object('status', 409, 'erro', 'pedido_id já usado com outro conteúdo; nada foi criado', 'protocolo', pd.protocolo);
    end if;
    -- 1b. v5 (etapa 8): UMA conversa por demanda visual — a mesma demanda no mesmo projeto devolve o pedido dela (outro aparelho, outra chave)
    if p ? 'demanda_visual' then
      select * into pd from estudio_joana.pedidos where projeto = p->>'projeto' and revisao_visual = p->>'revisao_visual' and demanda_visual = p->>'demanda_visual';
      if found then
        if pd.solicitante <> (p->>'solicitante')::uuid then
          return jsonb_build_object('status', 409, 'erro', 'a demanda ' || (p->>'demanda_visual') || ' deste projeto já tem conversa aberta por outra pessoa'); end if;
        insert into estudio_joana.pedido_apelidos (pedido_id, protocolo) values (p->>'pedido_id', pd.protocolo) on conflict do nothing;
        return jsonb_build_object('status', 200, 'protocolo', pd.protocolo, 'demanda', pd.demanda, 'demanda_visual', pd.demanda_visual, 'revisao_visual', pd.revisao_visual, 'ja_existia', true,
          'situacao', estudio_joana._situacao(pd.protocolo), 'aviso', 'a demanda ' || pd.demanda_visual || ' já tem conversa; a mensagem entra nela'); end if;
    end if;
    -- 2. o mesmo texto (sem diferença de espaços), do mesmo solicitante e projeto, há menos de 10 minutos: fica como apelido
    --    (v5: não vale para demanda visual — duas demandas com o mesmo texto são duas conversas; a deduplicação é pela demanda, acima)
    select * into pd from estudio_joana.pedidos where solicitante = (p->>'solicitante')::uuid and projeto = p->>'projeto' and texto_sha256 = sha
       and criado_em > now() - interval '10 minutes' and not p ? 'demanda_visual' and demanda_visual is null
       -- consolidação D1 (C-8, proposta ao D4): "+ Nova" (nova_conversa = true) é conversa nova de propósito; e o mesmo texto com OUTROS
       -- anexos é outro pedido (antes voltava o protocolo antigo e os anexos novos se perdiam)
       and coalesce(p->>'nova_conversa', '') <> 'true'
       and coalesce((select array_agg(distinct jx->>'sha256' order by jx->>'sha256') from jsonb_array_elements(coalesce(p->'anexos', '[]'::jsonb)) jx), '{}')
         = coalesce((select array_agg(distinct a0.sha256 order by a0.sha256) from estudio_joana.anexos a0 join estudio_joana.eventos e0 on e0.protocolo = a0.protocolo
                      where e0.protocolo = estudio_joana.pedidos.protocolo and e0.tipo = 'pedido' and a0.seq_evento = e0.seq), '{}')
     order by criado_em desc limit 1;
    if found then
      insert into estudio_joana.pedido_apelidos (pedido_id, protocolo) values (p->>'pedido_id', pd.protocolo) on conflict do nothing;
      return jsonb_build_object('status', 200, 'protocolo', pd.protocolo, 'demanda', pd.demanda, 'ja_existia', true, 'provavel_duplicata', true,
        'situacao', estudio_joana._situacao(pd.protocolo), 'aviso', 'o mesmo pedido foi registrado há menos de 10 minutos; nada novo foi criado'); end if;
    if p ? 'trabalho' and exists (select 1 from estudio_joana.pedidos where trabalho = p->>'trabalho') then
      return jsonb_build_object('status', 409, 'erro', 'trabalho já ligado a outro protocolo'); end if;
    dia := to_char(now() at time zone 'America/Bahia', 'YYYYMMDD');
    prot := estudio_joana._protocolo(p->>'pedido_id', dia);
    if exists (select 1 from estudio_joana.pedidos where protocolo = prot) then return jsonb_build_object('status', 409, 'erro', 'colisão de protocolo; gere outro pedido_id'); end if;
    tit := left(regexp_replace(split_part(btrim(p->>'texto'), E'\n', 1), '\s+', ' ', 'g'), 120);
    if length(tit) < 5 then tit := 'Pedido do Estúdio ' || prot; end if;
    insert into public.demandas (titulo, descricao, projeto, tipo, prioridade, origem)
      values (tit, btrim(p->>'texto'), p->>'projeto', 'sistema', 'media', 'estudio') returning id into dem;
    insert into estudio_joana.pedidos (protocolo, pedido_id, demanda, projeto, solicitante, solicitante_nome, texto_sha256, trabalho, demanda_visual, revisao_visual)
      values (prot, p->>'pedido_id', dem, p->>'projeto', (p->>'solicitante')::uuid, nome, sha, p->>'trabalho', p->>'demanda_visual', p->>'revisao_visual');
    insert into public.demanda_eventos (demanda, por, texto)
      values (dem, 'estudio', 'Pedido ' || prot || ' registrado pelo Solutions Estúdio. Solicitante: ' || nome || '. Canal: Joana (assíncrono). '
        || 'Motor pago: BLOQUEADO (só com autorização individual do Renato). Responda com comentar_demanda ou estudio_responder; encaminhe com '
        || case when p ? 'demanda_visual' then 'estudio_encaminhar com o hash do conteúdo aprovado (demanda visual ' || (p->>'demanda_visual') || ': só com aprovação registrada no C-2).'
                else 'estudio_encaminhar, ou com pts_criar_tarefa(demanda=' || dem || ') escrevendo ' || prot || ' na descrição.' end
        || case when jsonb_array_length(coalesce(p->'anexos', '[]'::jsonb)) > 0 then ' Anexos: ' || jsonb_array_length(p->'anexos') || ' (veja com estudio_pedido/estudio_anexo).' else '' end);
    x := estudio_joana._evento(prot, 'pedido', 'solicitante', nome, btrim(p->>'texto'), jsonb_build_object('projeto', p->>'projeto', 'demanda', dem), 'pedido:' || (p->>'pedido_id'));
    perform estudio_joana._gravar_anexos(prot, (x->>'seq')::bigint, p->'anexos');
    return jsonb_build_object('status', 201, 'protocolo', prot, 'demanda', dem, 'ja_existia', false, 'situacao', 'recebido')
      || case when p ? 'demanda_visual' then jsonb_build_object('demanda_visual', p->>'demanda_visual', 'revisao_visual', p->>'revisao_visual') else '{}'::jsonb end;

  elsif op = 'validar_anexos' then
    -- a rota confere o descritor ANTES de gravar no Storage, com as mesmas regras do registro
    tp := estudio_joana._validar_anexos(p->'anexos'); if tp is not null then return jsonb_build_object('status', 422, 'erro', tp); end if;
    return jsonb_build_object('status', 200, 'ok', true);

  elsif op = 'pode_enviar' then
    -- a rota pergunta ANTES de gravar arquivo no Storage do projeto (anexo de quem não é membro não chega a ser gravado)
    if coalesce(p->>'solicitante', '') !~ '^[0-9a-f-]{36}$' then return jsonb_build_object('status', 403, 'erro', 'solicitante desconhecido'); end if;
    select id, ativo into pj from public.projetos where id = p->>'projeto';
    if pj.id is null or not pj.ativo then return jsonb_build_object('status', 404, 'erro', 'projeto inexistente ou arquivado'); end if;
    m := estudio_joana._membro(p->>'projeto', (p->>'solicitante')::uuid, 'conversar'); if m is not null then return m; end if;
    return jsonb_build_object('status', 200, 'pode', true);

  elsif op in ('mensagem', 'pedir_correcao') then
    if exists (select 1 from jsonb_object_keys(p) k where k not in ('protocolo','solicitante','idem','texto','anexos','repetir')) then
      return jsonb_build_object('status', 422, 'erro', 'campos não aceitos'); end if;
    select * into pd from estudio_joana.pedidos where protocolo = p->>'protocolo';
    if pd.protocolo is null then return jsonb_build_object('status', 404, 'erro', 'protocolo inexistente'); end if;
    if pd.solicitante::text <> coalesce(p->>'solicitante', '') then return jsonb_build_object('status', 403, 'erro', 'só o solicitante do pedido escreve nele'); end if;
    m := estudio_joana._membro(pd.projeto, pd.solicitante, 'conversar'); if m is not null then return m; end if;   -- A-5
    if coalesce(p->>'idem', '') !~ '^[a-z]{3}-[0-9a-f]{24}$' then return jsonb_build_object('status', 422, 'erro', 'idem inválido'); end if;
    if length(btrim(coalesce(p->>'texto', ''))) not between 3 and 4000 then return jsonb_build_object('status', 422, 'erro', 'texto de 3 a 4000 caracteres'); end if;
    tp := estudio_joana._validar_anexos(p->'anexos'); if tp is not null then return jsonb_build_object('status', 422, 'erro', tp); end if;
    perform estudio_joana._sincronizar(pd.protocolo);
    if op = 'pedir_correcao' and not exists (select 1 from estudio_joana.eventos where protocolo = pd.protocolo and tipo = 'entrega') then
      return jsonb_build_object('status', 409, 'erro', 'correção só depois de uma entrega'); end if;
    perform pg_advisory_xact_lock(hashtext('estudio_joana.idem:' || (p->>'idem')));
    perform pg_advisory_xact_lock(hashtext('estudio_joana.msg:' || pd.protocolo));
    select texto into ult from estudio_joana.eventos where fonte = op || ':' || (p->>'idem');
    if found then
      -- RC2 · A-6 (D5 C-14): a mesma identificação com OUTROS anexos não é o mesmo envio — antes voltava 200 e o anexo novo ficava de fora sem aviso
      if coalesce((select array_agg(distinct jx->>'sha256' order by jx->>'sha256') from jsonb_array_elements(coalesce(p->'anexos', '[]'::jsonb)) jx), '{}')
         is distinct from coalesce((select array_agg(distinct v.sha256 order by v.sha256) from estudio_joana.anexos_mensagens v join estudio_joana.eventos e0
                                     on e0.protocolo = v.protocolo and e0.seq = v.seq_evento where e0.fonte = op || ':' || (p->>'idem')), '{}') then
        return jsonb_build_object('status', 409, 'erro', 'idem já usado com outros anexos: o anexo novo não foi gravado; envie como mensagem nova'); end if;
      if estudio_joana._norm(ult) = estudio_joana._norm(p->>'texto') then return jsonb_build_object('status', 200, 'ja_existia', true, 'situacao', estudio_joana._situacao(pd.protocolo)); end if;
      return jsonb_build_object('status', 409, 'erro', 'idem já usado com outro texto');
    end if;
    -- segundo toque DEPOIS da primeira chamada terminar: o mesmo texto há menos de 2 minutos não entra de novo, salvo `repetir` (a pessoa confirmou)
    if coalesce(p->>'repetir', '') <> 'true' and exists (select 1 from estudio_joana.eventos where protocolo = pd.protocolo and autor = 'solicitante'
         and estudio_joana._norm(texto) = estudio_joana._norm(p->>'texto') and tipo = case op when 'pedir_correcao' then 'correcao_solicitada' else 'mensagem_solicitante' end
         and em > clock_timestamp() - interval '2 minutes'
         -- v5.5 · item 3: mesmo texto com OUTRO anexo é outra mensagem (antes a 2ª imagem ficava de fora como "provável duplicata")
         and coalesce((select array_agg(distinct jx->>'sha256' order by jx->>'sha256') from jsonb_array_elements(coalesce(p->'anexos', '[]'::jsonb)) jx), '{}')
           = coalesce((select array_agg(distinct v.sha256 order by v.sha256) from estudio_joana.anexos_mensagens v
                        where v.protocolo = pd.protocolo and v.seq_evento = estudio_joana.eventos.seq), '{}')) then
      return jsonb_build_object('status', 200, 'ja_existia', true, 'provavel_duplicata', true, 'situacao', estudio_joana._situacao(pd.protocolo),
        'aviso', 'a mesma mensagem foi enviada há menos de 2 minutos; para mandar de novo de propósito, confirme (repetir)'); end if;
    insert into public.demanda_eventos (demanda, por, texto)
      values (pd.demanda, 'estudio:' || left(pd.solicitante_nome, 60), case op when 'pedir_correcao' then '[CORREÇÃO SOLICITADA] ' else '' end || btrim(p->>'texto')
        || case when jsonb_array_length(coalesce(p->'anexos', '[]'::jsonb)) > 0 then ' [' || jsonb_array_length(p->'anexos') || ' anexo(s) no protocolo ' || pd.protocolo || ']' else '' end);
    x := estudio_joana._evento(pd.protocolo, case op when 'pedir_correcao' then 'correcao_solicitada' else 'mensagem_solicitante' end,
      'solicitante', pd.solicitante_nome, btrim(p->>'texto'), '{}'::jsonb, op || ':' || (p->>'idem'));
    perform estudio_joana._gravar_anexos(pd.protocolo, (x->>'seq')::bigint, p->'anexos');
    return jsonb_build_object('status', 201, 'ja_existia', false, 'situacao', estudio_joana._situacao(pd.protocolo));

  elsif op = 'conversa' then
    ds := estudio_joana._desde(p); if ds < 0 then return jsonb_build_object('status', 422, 'erro', 'desde deve ser um número inteiro'); end if;   -- A-10
    select * into pd from estudio_joana.pedidos where protocolo = p->>'protocolo';
    if pd.protocolo is null then return jsonb_build_object('status', 404, 'erro', 'protocolo inexistente'); end if;
    -- leitor 'joana' só vem do MCP (a rota monta os parâmetros por lista fechada e nunca o envia)
    if coalesce(p->>'leitor', '') <> 'joana' then
      if pd.solicitante::text <> coalesce(p->>'solicitante', '') then return jsonb_build_object('status', 403, 'erro', 'só o solicitante lê o próprio pedido'); end if;
      m := estudio_joana._membro(pd.projeto, pd.solicitante, 'ver'); if m is not null then return m; end if;   -- A-5
    end if;
    perform estudio_joana._sincronizar(pd.protocolo);
    return jsonb_build_object('status', 200, 'protocolo', pd.protocolo, 'demanda', pd.demanda, 'projeto', pd.projeto, 'trabalho', pd.trabalho,
      'situacao', estudio_joana._situacao(pd.protocolo), 'demanda_visual', pd.demanda_visual, 'revisao_visual', pd.revisao_visual,
      'motor', (select jsonb_build_object('autorizado', count(*) > 0, 'restante', coalesce(sum(a.usos_max - a.usos), 0), 'expira_em', max(a.expira_em))
                  from estudio_joana.autorizacoes_motor a where a.protocolo = pd.protocolo and a.revogada_em is null and a.expira_em > now() and a.usos < a.usos_max),
      'tarefas', coalesce((select jsonb_agg(tarefa order by em, tarefa) from estudio_joana.encaminhamentos where protocolo = pd.protocolo), '[]'::jsonb),
      'eventos', coalesce((select jsonb_agg(estudio_joana._para_tela(e, coalesce(p->>'leitor', '') = 'joana') order by e.origem_em, e.seq) from estudio_joana.eventos e
                            where e.protocolo = pd.protocolo and e.seq > ds and (p->>'leitor' = 'joana' or not estudio_joana._interno(e.tipo))), '[]'::jsonb));

  elsif op = 'ligar_trabalho' then
    select * into pd from estudio_joana.pedidos where protocolo = p->>'protocolo';
    if pd.protocolo is null then return jsonb_build_object('status', 404, 'erro', 'protocolo inexistente'); end if;
    if pd.solicitante::text <> coalesce(p->>'solicitante', '') then return jsonb_build_object('status', 403, 'erro', 'só o solicitante liga o trabalho'); end if;
    if coalesce(p->>'trabalho', '') !~ '^[A-Z]{3}-[0-9]{8}-[0-9]{4,6}$' then return jsonb_build_object('status', 422, 'erro', 'trabalho fora do formato'); end if;
    if pd.trabalho = p->>'trabalho' then return jsonb_build_object('status', 200, 'ja_existia', true); end if;
    if pd.trabalho is not null or exists (select 1 from estudio_joana.pedidos where trabalho = p->>'trabalho') then
      return jsonb_build_object('status', 409, 'erro', 'protocolo ou trabalho já ligado a outro'); end if;
    update estudio_joana.pedidos set trabalho = p->>'trabalho' where protocolo = pd.protocolo;
    return jsonb_build_object('status', 201, 'trabalho', p->>'trabalho');

  elsif op = 'responder' then
    -- v5.1 · CV-2: só o login próprio da Joana (mcp_acessos.papel = 'joana', ativo) responde como coordenação.
    -- v5.5 · item 4: OU a Joana integral (Joana rápida) do D1 (claude/d1-joana-integral-tst ebefe36), que chama esta porta sem login MCP:
    -- vale só com a trava DELA segurando esta mensagem agora (joana_memoria.chamadas: lease vigente, não concluída, não devolvida; a
    -- trava só se pega com o segredo do Vault) e com o idem que o núcleo do D1 calcula para ela (jin- + sha256(protocolo|seq)). A resposta
    -- fica ligada a essa mensagem (responde_a). Resposta atrasada, depois de a mensagem ser devolvida ao ChatGPT, é recusada (403).
    if not estudio_joana._login_joana(p->>'login_mcp') then
      s := estudio_joana._joana_integral_atende(p->>'protocolo', p->>'idem');
      if s is null then return jsonb_build_object('status', 403, 'erro', 'só o login próprio da Joana responde como coordenação'); end if;
      if p ? 'responde_a' and p->>'responde_a' is distinct from s::text then
        return jsonb_build_object('status', 409, 'erro', 'a Joana integral só responde a mensagem que ela está atendendo'); end if;
      p := p || jsonb_build_object('responde_a', s); vm := 'rotina:joana-integral';   -- C-9 (consolidação D1): a resposta da integral é da rotina automática
    end if;
    select * into pd from estudio_joana.pedidos where protocolo = p->>'protocolo';
    if pd.protocolo is null then return jsonb_build_object('status', 404, 'erro', 'protocolo inexistente'); end if;
    if coalesce(p->>'idem', '') !~ '^[a-z]{3}-[0-9a-f]{24}$' then return jsonb_build_object('status', 422, 'erro', 'idem inválido'); end if;
    if length(btrim(coalesce(p->>'texto', ''))) not between 3 and 4000 then return jsonb_build_object('status', 422, 'erro', 'texto de 3 a 4000 caracteres'); end if;
    -- v5.2 · item 1: resposta a UMA mensagem da caixa (responde_a = evento). Reentregue a mesma mensagem, a segunda resposta — mesmo com
    -- outro texto — devolve a primeira (200 ja_respondida) e nada é gravado. A linha do recebimento é travada: duas respostas ao mesmo
    -- tempo viram uma.
    if p ? 'responde_a' then
      if coalesce(p->>'responde_a', '') !~ '^[0-9]{1,18}$' then return jsonb_build_object('status', 422, 'erro', 'responde_a deve ser o número do evento'); end if;
      select * into rc from estudio_joana.recebimento where evento = (p->>'responde_a')::bigint and protocolo = pd.protocolo for update;
      if rc.evento is null then return jsonb_build_object('status', 404, 'erro', 'essa mensagem não está na caixa deste pedido'); end if;
      if not rc.exige_resposta then return jsonb_build_object('status', 422, 'erro', 'é um aviso: use recebimento_tratar'); end if;
      if rc.situacao = 'respondida' then
        return jsonb_build_object('status', 200, 'ja_existia', true, 'ja_respondida', true, 'resposta', rc.resposta,
          'texto', (select texto from estudio_joana.eventos where seq = rc.resposta), 'respondido_em', rc.respondido_em); end if;
      if rc.situacao = 'tratada' then return jsonb_build_object('status', 409, 'erro', 'mensagem já tratada sem resposta (' || coalesce(rc.motivo, '') || ')'); end if;
    end if;
    perform pg_advisory_xact_lock(hashtext('estudio_joana.idem:' || (p->>'idem')));
    select texto into ult from estudio_joana.eventos where fonte = 'responder:' || (p->>'idem');
    if found then
      if ult = btrim(p->>'texto') then return jsonb_build_object('status', 200, 'ja_existia', true); end if;
      return jsonb_build_object('status', 409, 'erro', 'idem já usado com outro texto');
    end if;
    -- v5.5 · item 5: sem responde_a e sem NENHUMA mensagem pendente neste pedido, é a 2ª resposta à mesma mensagem (ex.: a Joana integral
    -- respondeu e o caminho do ChatGPT responde depois): nada é gravado. Mensagem por iniciativa da Joana, de propósito: avulsa = true.
    if not p ? 'responde_a' and coalesce(p->>'avulsa', '') <> 'true'
       and exists (select 1 from estudio_joana.recebimento where protocolo = pd.protocolo and exige_resposta)
       and not exists (select 1 from estudio_joana.recebimento where protocolo = pd.protocolo and exige_resposta and situacao = 'pendente') then
      return jsonb_build_object('status', 409, 'erro', 'nenhuma mensagem pendente neste pedido: a última já foi respondida',
        'ultima_resposta', (select max(resposta) from estudio_joana.recebimento where protocolo = pd.protocolo),
        'aviso', 'para escrever mesmo assim (mensagem por iniciativa da Joana), envie avulsa = true'); end if;
    perform estudio_joana._sincronizar(pd.protocolo);
    x := estudio_joana._evento(pd.protocolo, 'resposta_joana', 'joana', coalesce(vm, 'joana'), btrim(p->>'texto'),
      case when p ? 'responde_a' then jsonb_build_object('responde_a', (p->>'responde_a')::bigint) else '{}'::jsonb end, 'responder:' || (p->>'idem'));
    insert into public.demanda_eventos (demanda, por, texto) values (pd.demanda, 'joana:estudio', btrim(p->>'texto'));
    return jsonb_build_object('status', 201, 'ja_existia', false, 'situacao', estudio_joana._situacao(pd.protocolo))
      || case when p ? 'responde_a' then jsonb_build_object('respondidas', (select coalesce(jsonb_agg(evento order by evento), '[]'::jsonb)
           from estudio_joana.recebimento where resposta = (select seq from estudio_joana.eventos where fonte = 'responder:' || (p->>'idem')))) else '{}'::jsonb end;

  elsif op = 'vincular' then
    -- A-1: a Joana liga explicitamente a tarefa ao pedido (estudio_encaminhar). Mesmo projeto, mesma demanda, tarefa sem outro dono.
    -- v5.1 · CV-2: o encaminhamento aparece ao solicitante como da Joana; só o login próprio dela
    if not estudio_joana._login_joana(p->>'login_mcp') then
      return jsonb_build_object('status', 403, 'erro', 'só o login próprio da Joana encaminha como coordenação'); end if;
    select * into pd from estudio_joana.pedidos where protocolo = p->>'protocolo';
    if pd.protocolo is null then return jsonb_build_object('status', 404, 'erro', 'protocolo inexistente'); end if;
    select id, projeto, envelope #>> '{tarefa,demanda}' dm into pj from pts_hml.tarefas where id = p->>'tarefa';
    if pj.id is null then return jsonb_build_object('status', 404, 'erro', 'tarefa inexistente'); end if;
    if pj.projeto is distinct from pd.projeto then return jsonb_build_object('status', 409, 'erro', 'a tarefa é de outro projeto'); end if;
    if pj.dm is distinct from pd.demanda::text then return jsonb_build_object('status', 409, 'erro', 'a tarefa é de outra demanda'); end if;
    select protocolo into prot from estudio_joana.encaminhamentos where tarefa = pj.id;
    if prot is not null and prot <> pd.protocolo then return jsonb_build_object('status', 409, 'erro', 'a tarefa já pertence a outro pedido'); end if;
    x := null;
    if pd.demanda_visual is not null and prot is null then
      -- v5 · guarda do Maestro: demanda visual só se encaminha com aprovação registrada no servidor para ESTE conteúdo
      if coalesce(p->>'hash_conteudo', '') !~ '^sha256:[0-9a-f]{64}$' then
        return jsonb_build_object('status', 422, 'erro', 'demanda visual ' || pd.demanda_visual || ': informe hash_conteudo (o conteúdo aprovado)'); end if;
      x := estudio_joana.guarda_maestro_visual(pd.projeto, pd.revisao_visual, pd.demanda_visual, p->>'hash_conteudo');
      if not (x->>'ok')::boolean then return jsonb_build_object('status', (x->>'status')::int, 'erro', 'Maestro recusou: ' || (x->>'erro'), 'resultado', x->>'resultado'); end if;
    end if;
    insert into estudio_joana.encaminhamentos (protocolo, tarefa, modo, aprovacao) values (pd.protocolo, pj.id, 'vinculo_joana', x->>'evento') on conflict do nothing;
    delete from estudio_joana.reservas_encaminhamento where protocolo = pd.protocolo;   -- v5.2 · item 5: encaminhado, a reserva acaba
    perform estudio_joana._sincronizar(pd.protocolo);
    return jsonb_build_object('status', case when prot is null then 201 else 200 end, 'tarefa', pj.id, 'situacao', estudio_joana._situacao(pd.protocolo))
      || case when x is not null then jsonb_build_object('aprovacao', x->>'evento') else '{}'::jsonb end;

  elsif op = 'guarda_maestro' then
    -- v5: consulta da guarda ANTES de criar a tarefa (estudio_encaminhar). Pedido sem demanda visual: a guarda não se aplica.
    -- v5.1 · CV-2: só o login próprio da Joana encaminha (recusado aqui, nenhuma tarefa chega a ser criada)
    if not estudio_joana._login_joana(p->>'login_mcp') then
      return jsonb_build_object('status', 403, 'erro', 'só o login próprio da Joana encaminha como coordenação'); end if;
    select * into pd from estudio_joana.pedidos where protocolo = p->>'protocolo';
    if pd.protocolo is null then return jsonb_build_object('status', 404, 'erro', 'protocolo inexistente'); end if;
    if pd.demanda_visual is null then return jsonb_build_object('status', 200, 'ok', true, 'visual', false); end if;
    if coalesce(p->>'hash_conteudo', '') !~ '^sha256:[0-9a-f]{64}$' then
      return jsonb_build_object('status', 422, 'erro', 'demanda visual ' || pd.demanda_visual || ': informe hash_conteudo (o conteúdo aprovado)'); end if;
    x := estudio_joana.guarda_maestro_visual(pd.projeto, pd.revisao_visual, pd.demanda_visual, p->>'hash_conteudo');
    return x || jsonb_build_object('visual', true, 'demanda_visual', pd.demanda_visual, 'revisao_visual', pd.revisao_visual)
      || case when (x->>'ok')::boolean then '{}'::jsonb else jsonb_build_object('erro', 'Maestro recusou: ' || (x->>'erro')) end;

  elsif op = 'meus_pedidos' then
    return jsonb_build_object('status', 200, 'pedidos', coalesce((select jsonb_agg(jsonb_build_object('protocolo', x.protocolo, 'projeto', x.projeto, 'demanda', x.demanda,
        'trabalho', x.trabalho, 'criado_em', x.criado_em, 'situacao', estudio_joana._situacao(x.protocolo), 'demanda_visual', x.demanda_visual, 'revisao_visual', x.revisao_visual) order by x.criado_em desc)
      from estudio_joana.pedidos x where x.solicitante::text = coalesce(p->>'solicitante', '') and (p->>'projeto' is null or x.projeto = p->>'projeto')
        and estudio_joana._membro(x.projeto, x.solicitante, 'ver') is null), '[]'::jsonb));

  elsif op = 'caixa_joana' then
    ds := estudio_joana._desde(p); if ds < 0 then return jsonb_build_object('status', 422, 'erro', 'desde deve ser um número inteiro'); end if;
    perform estudio_joana._sincronizar_novidades();                                   -- A-16
    return jsonb_build_object('status', 200, 'agora', (select coalesce(max(seq), 0) from estudio_joana.eventos),
      'itens', coalesce((select jsonb_agg(estudio_joana._para_tela(e) || jsonb_build_object('protocolo', e.protocolo, 'demanda', x.demanda, 'projeto', x.projeto) order by e.seq)
        from estudio_joana.eventos e join estudio_joana.pedidos x on x.protocolo = e.protocolo
       where e.seq > ds and e.tipo in ('pedido','mensagem_solicitante','correcao_solicitada','impedimento','vinculo_recusado','aprovado','aprovacao_visual')), '[]'::jsonb));

  elsif op = 'anexo' then
    -- metadados + caminho no Storage; só para a Joana (MCP) ou para o próprio solicitante (a rota baixa e confere o SHA-256)
    select * into pd from estudio_joana.pedidos where protocolo = p->>'protocolo';
    if pd.protocolo is null then return jsonb_build_object('status', 404, 'erro', 'protocolo inexistente'); end if;
    if coalesce(p->>'leitor', '') <> 'joana' then
      if pd.solicitante::text <> coalesce(p->>'solicitante', '') then return jsonb_build_object('status', 403, 'erro', 'anexo de outro pedido'); end if;
      m := estudio_joana._membro(pd.projeto, pd.solicitante, 'ver'); if m is not null then return m; end if;
    elsif not exists (select 1 from estudio_joana.ciencias c where c.projeto = pd.projeto and c.escopo = 'anexos_para_joana' and c.revogada_em is null
                        and estudio_joana._assinatura_ligada(c.assinatura, c.corpo)) then
      -- B-3: o conteúdo iria a um provedor externo (ChatGPT); sem a ciência registrada do Renato para o projeto, só os metadados (na conversa)
      return jsonb_build_object('status', 412, 'erro', 'conteúdo de anexo só vai à Joana com a ciência registrada do Renato para o projeto ' || pd.projeto);
    end if;
    return coalesce((select jsonb_build_object('status', 200, 'sha256', a.sha256, 'nome', a.nome, 'tipo', a.tipo, 'tamanho', a.tamanho, 'origem', a.origem,
        'duracao_s', a.duracao_s, 'transcricao', a.transcricao, 'hash_original', a.hash_original, 'caminho', pd.projeto || '/' || pd.solicitante || '/' || a.sha256)
      from estudio_joana.anexos a where a.protocolo = pd.protocolo and a.sha256 = p->>'sha256'), jsonb_build_object('status', 404, 'erro', 'anexo inexistente neste pedido'));

  elsif op = 'autorizar_motor' then
    -- A-2: INDIVIDUAL (protocolo + projeto + SHA-256 do texto exato que irá ao Motor), LIMITADA (1–3 usos, 1–24 h), passkey assinada há ≤ 10 min
    select * into pd from estudio_joana.pedidos where protocolo = p->>'protocolo';
    if pd.protocolo is null then return jsonb_build_object('status', 404, 'erro', 'protocolo inexistente'); end if;
    if coalesce(p->>'humano', '') <> 'renato.couto' then
      perform estudio_joana._evento(pd.protocolo, 'motor_recusado', 'sistema', left(coalesce(p->>'humano', '?'), 60), 'autorização do Motor recusada: só o Renato autoriza', '{}'::jsonb,
        'motor_recusado:' || pd.protocolo || ':' || md5(coalesce(p->>'humano', '?')) || ':' || to_char(clock_timestamp(), 'YYYYMMDDHH24MI'));   -- A-16: 1 por minuto
      return jsonb_build_object('status', 403, 'erro', 'só o Renato autoriza o Motor pago'); end if;
    if coalesce(p->>'usos', '1') !~ '^[0-9]{1,2}$' or coalesce(p->>'horas', '1') !~ '^[0-9]{1,2}$' then return jsonb_build_object('status', 422, 'erro', 'usos e horas inteiros'); end if;
    v_usos := coalesce((p->>'usos')::int, 1);
    if v_usos not between 1 and 3 then return jsonb_build_object('status', 422, 'erro', 'usos de 1 a 3'); end if;
    if coalesce((p->>'horas')::int, 1) not between 1 and 24 then return jsonb_build_object('status', 422, 'erro', 'validade de 1 a 24 horas'); end if;
    if length(estudio_joana._trim(p->>'texto')) not between 1 and 4000 then return jsonb_build_object('status', 422, 'erro', 'informe o texto exato que irá ao Motor'); end if;
    if estudio_joana._ts(p->>'em') is null or estudio_joana._ts(p->>'em') not between now() - interval '10 minutes' and now() + interval '1 minute' then
      return jsonb_build_object('status', 422, 'erro', 'hora da passkey fora da janela de 10 minutos'); end if;
    sha := estudio_joana._sha(estudio_joana._trim(p->>'texto'));
    tit := 'ESTUDIO-MOTOR-AUTORIZA/2 ' || pd.protocolo || ' ' || pd.projeto || ' ' || sha || ' ' || v_usos || ' ' || coalesce((p->>'horas')::int, 1) || ' ' || (p->>'em');
    -- M-4: nada de "passkey_conferida" do chamador. Exige a assinatura WebAuthn sobre ESTE corpo; a guarda confere a assinatura com a chave fixada.
    if coalesce(p->>'corpo', '') <> tit or not estudio_joana._assinatura_ligada(p->'assinatura', tit) then
      return jsonb_build_object('status', 403, 'erro', 'autorização sem assinatura de passkey sobre este protocolo, projeto, texto, usos, validade e hora'); end if;
    perform pg_advisory_xact_lock(hashtext('estudio_joana.motor:' || pd.protocolo));
    if exists (select 1 from estudio_joana.autorizacoes_motor where corpo = tit) then return jsonb_build_object('status', 200, 'ja_autorizado', true); end if;
    exp := now() + make_interval(hours => coalesce((p->>'horas')::int, 1));
    insert into estudio_joana.autorizacoes_motor (protocolo, projeto, texto_sha256, usos_max, expira_em, por, corpo, assinatura)
      values (pd.protocolo, pd.projeto, sha, v_usos, exp, 'renato.couto', tit, p->'assinatura') returning id into s;
    perform estudio_joana._evento(pd.protocolo, 'motor_autorizado', 'renato', 'renato.couto', 'Motor pago autorizado: ' || v_usos || ' uso(s) até ' || to_char(exp at time zone 'America/Bahia', 'DD/MM HH24:MI') || ', só para este texto.',
      jsonb_build_object('autorizacao', s, 'restante', v_usos, 'expira_em', exp, 'texto_sha256', sha), 'motor_autorizado:' || s);
    return jsonb_build_object('status', 201, 'autorizado', true, 'autorizacao', s, 'usos', v_usos, 'expira_em', exp);

  elsif op = 'consumir_motor' then
    -- chamado pela guarda do estudio-motor ANTES de chave, IA ou banco. Consome 1 uso; o mesmo `uso` repetido (retentativa) não consome de novo.
    if coalesce(p->>'uso', '') !~ '^[A-Za-z0-9_-]{8,80}$' then return jsonb_build_object('status', 422, 'pode', false, 'motivo', 'uso inválido'); end if;
    if p ? 'autorizacao' and coalesce(p->>'autorizacao', '') !~ '^[0-9]{1,18}$' then return jsonb_build_object('status', 422, 'pode', false, 'motivo', 'autorizacao inválida'); end if;
    select * into pd from estudio_joana.pedidos where protocolo = p->>'protocolo';
    if pd.protocolo is null then return jsonb_build_object('status', 200, 'pode', false, 'motivo', 'protocolo inexistente'); end if;
    perform pg_advisory_xact_lock(hashtext('estudio_joana.motor:' || pd.protocolo));
    select a.* into au from estudio_joana.usos_motor u join estudio_joana.autorizacoes_motor a on a.id = u.autorizacao where u.uso = p->>'uso';
    if found then
      if au.protocolo <> pd.protocolo or au.texto_sha256 <> estudio_joana._sha(estudio_joana._trim(p->>'texto')) then
        return jsonb_build_object('status', 200, 'pode', false, 'motivo', 'uso já registrado para outro pedido ou texto'); end if;
      return jsonb_build_object('status', 200, 'pode', true, 'repetido', true, 'restante', au.usos_max - au.usos, 'usados', estudio_joana._usados(au.id)); end if;
    sha := estudio_joana._sha(estudio_joana._trim(p->>'texto'));
    select * into au from estudio_joana.autorizacoes_motor a where a.protocolo = pd.protocolo and a.revogada_em is null and a.expira_em > now() and a.usos < a.usos_max
       and a.projeto = coalesce(p->>'projeto', '') and a.texto_sha256 = sha
       and (not p ? 'autorizacao' or a.id = (p->>'autorizacao')::bigint)   -- M-4: a guarda consome a MESMA autorização cuja assinatura conferiu
     order by a.expira_em limit 1 for update;
    if au.id is null then
      perform estudio_joana._evento(pd.protocolo, 'motor_recusado', 'sistema', 'guarda-motor', 'Pedido ao Motor recusado: sem autorização válida para este projeto e texto.', '{}'::jsonb,
        'motor_recusado:' || pd.protocolo || ':motor:' || to_char(clock_timestamp(), 'YYYYMMDDHH24MI'));
      return jsonb_build_object('status', 200, 'pode', false, 'motivo', 'sem autorização válida do Renato para este protocolo, projeto e texto (ou usos esgotados/vencida)'); end if;
    update estudio_joana.autorizacoes_motor set usos = usos + 1 where id = au.id;
    insert into estudio_joana.usos_motor (uso, autorizacao) values (p->>'uso', au.id);
    perform estudio_joana._evento(pd.protocolo, 'motor_uso', 'sistema', 'guarda-motor', 'Motor pago usado (' || (au.usos + 1) || ' de ' || au.usos_max || ').',
      jsonb_build_object('autorizacao', au.id, 'restante', au.usos_max - au.usos - 1), 'motor_uso:' || (p->>'uso'));
    return jsonb_build_object('status', 200, 'pode', true, 'restante', au.usos_max - au.usos - 1, 'usados', estudio_joana._usados(au.id));

  elsif op = 'vincular_motor' then
    -- N-1 (v4): a guarda liga o uso consumido ao pedido do Motor (public.pedidos.id) que ele abriu ou ajustou. Um uso, um pedido.
    if coalesce(p->>'uso', '') !~ '^[A-Za-z0-9_-]{8,80}$' or coalesce(p->>'pedido_motor', '') !~ '^[1-9][0-9]{0,17}$' then
      return jsonb_build_object('status', 422, 'ok', false, 'motivo', 'uso ou pedido_motor inválido'); end if;
    if not exists (select 1 from estudio_joana.usos_motor where uso = p->>'uso') then return jsonb_build_object('status', 404, 'ok', false, 'motivo', 'uso não consumido'); end if;
    select coalesce(jsonb_agg(v.pedido_motor), '[]'::jsonb) into x from estudio_joana.vinculos_motor v where v.uso = p->>'uso';
    if jsonb_array_length(x) > 0 then
      return jsonb_build_object('status', case when x->>0 = p->>'pedido_motor' then 200 else 409 end, 'ok', x->>0 = p->>'pedido_motor',
        'motivo', case when x->>0 = p->>'pedido_motor' then 'já ligado' else 'uso já ligado a outro pedido do Motor' end); end if;
    insert into estudio_joana.vinculos_motor (uso, pedido_motor) values (p->>'uso', (p->>'pedido_motor')::bigint);
    return jsonb_build_object('status', 201, 'ok', true);

  elsif op = 'continuar_motor' then
    -- N-1 (v4): continuação interna (x-interno, "continuar") só para pedido do Motor ligado a um uso consumido, de autorização não revogada
    -- e dentro da validade; no máximo 12 continuações por uso (≈ 1 h de trabalho). Devolve corpo + assinatura: a guarda confere a passkey.
    if coalesce(p->>'pedido_motor', '') !~ '^[1-9][0-9]{0,17}$' then return jsonb_build_object('status', 422, 'contrato', 'estudio_joana/4', 'pode', false, 'motivo', 'pedido_motor inválido'); end if;
    select v.uso, a.id, a.corpo, a.assinatura, a.protocolo into r from estudio_joana.vinculos_motor v join estudio_joana.usos_motor u on u.uso = v.uso
      join estudio_joana.autorizacoes_motor a on a.id = u.autorizacao
     where v.pedido_motor = (p->>'pedido_motor')::bigint order by v.em desc, u.em desc limit 1;
    if r.uso is null then return jsonb_build_object('status', 200, 'contrato', 'estudio_joana/4', 'pode', false, 'motivo', 'pedido do Motor sem uso autorizado ligado'); end if;
    perform pg_advisory_xact_lock(hashtext('estudio_joana.motor:' || r.protocolo));
    if exists (select 1 from estudio_joana.autorizacoes_motor a where a.id = r.id and (a.revogada_em is not null or a.expira_em <= now())) then
      return jsonb_build_object('status', 200, 'contrato', 'estudio_joana/4', 'pode', false, 'motivo', 'autorização revogada ou vencida'); end if;
    select count(*) into n from estudio_joana.continuacoes_motor c where c.uso = r.uso;
    if n >= 12 then return jsonb_build_object('status', 200, 'contrato', 'estudio_joana/4', 'pode', false, 'motivo', 'limite de 12 continuações por uso'); end if;
    insert into estudio_joana.continuacoes_motor (uso, pedido_motor) values (r.uso, (p->>'pedido_motor')::bigint);
    perform estudio_joana._evento(r.protocolo, 'motor_uso', 'sistema', 'guarda-motor', 'Motor pago continuou o mesmo trabalho (' || (n + 1) || ' de 12).',
      jsonb_build_object('continuacao', n + 1, 'uso_continuado', r.uso), 'motor_continua:' || r.uso || ':' || (n + 1));
    return jsonb_build_object('status', 200, 'contrato', 'estudio_joana/4', 'pode', true, 'uso', r.uso, 'continuacao', n + 1,
      'autorizacao', jsonb_build_object('id', r.id, 'corpo', r.corpo, 'assinatura', r.assinatura));

  elsif op = 'pode_motor' then
    -- só consulta (não consome). Com projeto + texto (a guarda, B-2/M-4): devolve as autorizações válidas COM corpo e assinatura,
    -- para a guarda conferir a passkey com a chave fixada ANTES de olhar chaves, 409 ou consumir.
    select * into pd from estudio_joana.pedidos where protocolo = p->>'protocolo';
    if pd.protocolo is null then return jsonb_build_object('status', 200, 'contrato', 'estudio_joana/4', 'pode', false, 'motivo', 'protocolo inexistente', 'autorizacoes', '[]'::jsonb); end if;
    if p ? 'texto' then
      sha := estudio_joana._sha(estudio_joana._trim(p->>'texto'));
      x := coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'corpo', a.corpo, 'assinatura', a.assinatura, 'restante', a.usos_max - a.usos,
                                                 'usados', estudio_joana._usados(a.id)) order by a.expira_em)
             from estudio_joana.autorizacoes_motor a where a.protocolo = pd.protocolo and a.projeto = coalesce(p->>'projeto', '') and a.texto_sha256 = sha
              and a.revogada_em is null and a.expira_em > now() and a.usos < a.usos_max), '[]'::jsonb);
      return jsonb_build_object('status', 200, 'contrato', 'estudio_joana/4', 'pode', jsonb_array_length(x) > 0, 'autorizacoes', x);
    end if;
    select coalesce(sum(usos_max - usos), 0) into n from estudio_joana.autorizacoes_motor where protocolo = pd.protocolo and revogada_em is null and expira_em > now() and usos < usos_max;
    return jsonb_build_object('status', 200, 'pode', n > 0, 'restante', n, 'motivo', case when n > 0 then 'autorizado pelo Renato (uso limitado)' else 'sem autorização válida do Renato' end);

  elsif op = 'revogar_motor' then
    if coalesce(p->>'humano', '') <> 'renato.couto' then return jsonb_build_object('status', 403, 'erro', 'só o Renato revoga'); end if;
    select * into pd from estudio_joana.pedidos where protocolo = p->>'protocolo';
    if pd.protocolo is null then return jsonb_build_object('status', 404, 'erro', 'protocolo inexistente'); end if;
    update estudio_joana.autorizacoes_motor set revogada_em = now() where protocolo = pd.protocolo and revogada_em is null and expira_em > now() and usos < usos_max;
    get diagnostics n = row_count;
    if n > 0 then perform estudio_joana._evento(pd.protocolo, 'motor_revogado', 'renato', 'renato.couto', 'Autorização do Motor revogada.', jsonb_build_object('revogadas', n),
      'motor_revogado:' || pd.protocolo || ':' || clock_timestamp()::text); end if;
    return jsonb_build_object('status', 200, 'revogadas', n);

  elsif op = 'sessao_registrar' then
    -- v5.4 · SESSAO-MANUAL/1: o evento JÁ VALIDADO pelo leitor do D6 (sessoes-manuais.js) entra na caixa de saída para o D1; aqui só as
    -- travas de formato (o D1 confere tudo de novo ao gravar). Reenvio idêntico = o mesmo registro.
    declare ev jsonb := p->'evento'; ch text; novo text; x estudio_joana.sessoes_saida;
    begin
      if jsonb_typeof(ev) <> 'object' or ev->>'formato' is distinct from 'SESSAO-MANUAL/1' then return jsonb_build_object('status', 422, 'erro', 'evento SESSAO-MANUAL/1 obrigatório'); end if;
      if coalesce(ev->>'sessao_id', '') !~ '^[A-Za-z0-9._:-]{4,80}$' or coalesce(ev->>'dev', '') !~ '^D[1-8]$'
         or coalesce(ev->>'tipo', '') not in ('inicio','andamento','conclusao','impedimento','aguardando') or coalesce(ev->>'em', '') !~ '^\d{4}-\d{2}-\d{2}T' then
        return jsonb_build_object('status', 422, 'erro', 'evento fora do contrato SESSAO-MANUAL/1'); end if;
      if coalesce(p->>'por', '') !~ '^[A-Za-z0-9._:-]{3,60}$' then return jsonb_build_object('status', 422, 'erro', 'por obrigatório'); end if;
      if length(ev::text) > 4000 then return jsonb_build_object('status', 413, 'erro', 'evento grande demais'); end if;
      ch := (ev->>'sessao_id') || '|' || (ev->>'tipo') || '|' || (ev->>'em') || '|' || (ev->>'dev');
      insert into estudio_joana.sessoes_saida (chave, evento, por) values (ch, ev || jsonb_build_object('por', p->>'por'), p->>'por')
        on conflict (chave) do nothing returning chave into novo;
      select * into x from estudio_joana.sessoes_saida where chave = ch;
      return jsonb_build_object('status', case when novo is not null then 201 else 200 end, 'chave', ch, 'repetido', novo is null,
        'situacao', case when x.enviado_em is not null then 'enviada' when x.recusado_em is not null then 'recusada' else 'na_fila' end);
    end;
  elsif op = 'sessao_pendentes' then
    -- o despachante pega as que estão na vez e as segura por 2 min (dois despachantes não mandam a mesma ao mesmo tempo)
    declare j jsonb;
    begin
      with s0 as (update estudio_joana.sessoes_saida s set proxima_em = clock_timestamp() + interval '2 minutes'
             where s.chave in (select y.chave from estudio_joana.sessoes_saida y where y.enviado_em is null and y.recusado_em is null and y.proxima_em <= clock_timestamp()
                               order by y.criado_em limit least(greatest(coalesce(nullif(p->>'limite', '')::int, 20), 1), 100) for update skip locked)
            returning s.*)
      select coalesce(jsonb_agg(jsonb_build_object('chave', s0.chave, 'evento', s0.evento, 'tentativas', s0.tentativas) order by s0.criado_em), '[]'::jsonb) into j from s0;
      return jsonb_build_object('status', 200, 'itens', j);
    end;
  elsif op = 'sessao_resultado' then
    -- 2xx com ok = enviada (fim); 4xx de conteúdo (400/409/422) ou ok:false = recusada pelo D1 (fim, com o motivo); o resto (0 = rede, 404 = rota
    -- ainda não publicada, 408, 429, 5xx) = nova tentativa com espera 2^n min (até 60), sem limite de tentativas: a sessão não se perde
    declare x estudio_joana.sessoes_saida; st int := coalesce(nullif(p->>'status_http', '')::int, 0);
    begin
      select * into x from estudio_joana.sessoes_saida where chave = p->>'chave' for update;
      if x.chave is null then return jsonb_build_object('status', 404, 'erro', 'sessão fora da caixa de saída'); end if;
      if x.enviado_em is not null or x.recusado_em is not null then return jsonb_build_object('status', 200, 'ja_final', true, 'situacao', case when x.enviado_em is not null then 'enviada' else 'recusada' end); end if;
      if st between 200 and 299 and coalesce(p->'resposta'->>'ok', 'true') = 'true' then
        update estudio_joana.sessoes_saida set tentativas = tentativas + 1, ultimo_status = st, ultimo_erro = null, enviado_em = clock_timestamp(), resposta = p->'resposta' where chave = x.chave;
        return jsonb_build_object('status', 200, 'situacao', 'enviada');
      elsif (st between 200 and 299) or st in (400, 409, 422) then
        update estudio_joana.sessoes_saida set tentativas = tentativas + 1, ultimo_status = st, recusado_em = clock_timestamp(), resposta = p->'resposta',
               ultimo_erro = left(coalesce(p->'resposta'->>'erro', p->>'erro', 'recusada pelo D1'), 300) where chave = x.chave;
        return jsonb_build_object('status', 200, 'situacao', 'recusada', 'erro', left(coalesce(p->'resposta'->>'erro', p->>'erro', 'recusada pelo D1'), 300));
      end if;
      update estudio_joana.sessoes_saida set tentativas = tentativas + 1, ultimo_status = st, ultimo_erro = left(coalesce(p->>'erro', 'HTTP ' || st), 300),
             proxima_em = clock_timestamp() + make_interval(mins => least(60, (2 ^ least(x.tentativas, 6))::int)) where chave = x.chave;
      return jsonb_build_object('status', 200, 'situacao', 'na_fila', 'tentativas', x.tentativas + 1);
    end;
  elsif op = 'sessoes_situacao' then
    return (select jsonb_build_object('status', 200, 'contrato', 'SESSAO-MANUAL/1', 'na_fila', count(*) filter (where enviado_em is null and recusado_em is null),
      'enviadas', count(*) filter (where enviado_em is not null), 'recusadas', count(*) filter (where recusado_em is not null),
      'mais_antiga_na_fila_s', round(extract(epoch from clock_timestamp() - min(criado_em) filter (where enviado_em is null and recusado_em is null)))::int)
      from estudio_joana.sessoes_saida);
  elsif op = 'versao' then
    return jsonb_build_object('status', 200, 'contrato', 'estudio_joana/4', 'aprovacoes', 'estudio_joana.aprovacoes/1', 'recebimento', 'estudio_joana.recebimento/1');

  elsif op in ('recebimento_proximos', 'recebimento_tratar', 'recebimento_situacao', 'recebimento_tempos', 'reservar_encaminhamento',
               'recebimento_confirmar', 'recebimento_recuperar') then
    -- v5.2 · recebimento/1: só o login próprio da Joana (o recebedor automático do D1 roda com ele; CV-2)
    if not estudio_joana._login_joana(p->>'login_mcp') then
      return jsonb_build_object('status', 403, 'erro', 'só o login próprio da Joana usa a caixa do recebimento'); end if;
    if op = 'recebimento_proximos' then
      -- itens 1 e 4: entrega o que está pendente (nunca entregue, ou entregue e com a reserva vencida, ou reservado por ESTE recebedor) e
      -- reserva por `reserva_s` segundos. Queda no meio = a reserva vence e a mensagem volta. Não há cursor a perder.
      if coalesce(p->>'consumidor', '') !~ '^[a-z0-9][a-z0-9._-]{0,39}$' then return jsonb_build_object('status', 422, 'erro', 'consumidor obrigatório (a-z0-9._-)'); end if;
      n := coalesce(nullif(p->>'limite', '')::int, 10); if n not between 1 and 50 then return jsonb_build_object('status', 422, 'erro', 'limite de 1 a 50'); end if;
      s := coalesce(nullif(p->>'reserva_s', '')::int, 300); if s not between 30 and 3600 then return jsonb_build_object('status', 422, 'erro', 'reserva de 30 a 3600 segundos'); end if;
      perform estudio_joana._sincronizar_novidades();
      select array_agg(z.evento order by z.evento) into ids from (select r0.evento from estudio_joana.recebimento r0
        where r0.situacao = 'pendente' and (r0.reservado_ate is null or r0.reservado_ate < clock_timestamp() or r0.reservado_por = p->>'consumidor')
        order by r0.evento limit n for update skip locked) z;
      update estudio_joana.recebimento r1 set entregas = r1.entregas + 1, primeira_entrega = coalesce(r1.primeira_entrega, clock_timestamp()),
             ultima_entrega = clock_timestamp(), reservado_por = p->>'consumidor', reservado_ate = clock_timestamp() + make_interval(secs => s)
       where r1.evento = any(coalesce(ids, '{}'));
      return jsonb_build_object('status', 200, 'contrato', 'estudio_joana.recebimento/1', 'agora', clock_timestamp(), 'itens',
        coalesce((select jsonb_agg(estudio_joana._item_recebimento(r1) order by r1.evento) from estudio_joana.recebimento r1 where r1.evento = any(coalesce(ids, '{}'))), '[]'::jsonb));
    elsif op = 'recebimento_tratar' then
      -- aviso tratado (ou mensagem que não pede resposta escrita, com motivo); reentrega do mesmo pedido = 200 ja_tratada
      if coalesce(p->>'evento', '') !~ '^[0-9]{1,18}$' then return jsonb_build_object('status', 422, 'erro', 'evento obrigatório'); end if;
      if length(btrim(coalesce(p->>'motivo', ''))) not between 3 and 500 then return jsonb_build_object('status', 422, 'erro', 'motivo de 3 a 500 caracteres'); end if;
      if p->>'tarefa' is not null and p->>'tarefa' !~ '^TSK-[0-9]{8}-[A-Z0-9]{6}$' then return jsonb_build_object('status', 422, 'erro', 'tarefa inválida'); end if;
      select * into rc from estudio_joana.recebimento where evento = (p->>'evento')::bigint for update;
      if rc.evento is null then return jsonb_build_object('status', 404, 'erro', 'evento fora da caixa'); end if;
      if rc.situacao = 'tratada' then return jsonb_build_object('status', 200, 'ja_tratada', true, 'item', estudio_joana._item_recebimento(rc)); end if;
      if rc.situacao = 'respondida' then return jsonb_build_object('status', 409, 'erro', 'mensagem já respondida'); end if;
      update estudio_joana.recebimento set situacao = 'tratada', tratado_em = clock_timestamp(), tratado_por = coalesce(nullif(p->>'consumidor', ''), 'joana'),
             motivo = btrim(p->>'motivo'), tarefa = p->>'tarefa', reservado_por = null, reservado_ate = null where evento = rc.evento returning * into rc;
      return jsonb_build_object('status', 201, 'item', estudio_joana._item_recebimento(rc));
    elsif op = 'recebimento_confirmar' then
      -- v5.3 · confirmação TÉCNICA ("recebemos sua mensagem"), separada da resposta definitiva da Joana: NÃO muda a situação (a mensagem
      -- continua aguardando a Joana), não conta como resposta e sai UMA vez por mensagem — reentrega, repetição ou dois recebedores ao mesmo
      -- tempo devolvem a mesma (fonte única 'recebimento_confirmado:<evento>' + trava da linha). Resposta já dada = dispensada.
      if coalesce(p->>'evento', '') !~ '^[0-9]{1,18}$' then return jsonb_build_object('status', 422, 'erro', 'evento obrigatório'); end if;
      select * into rc from estudio_joana.recebimento where evento = (p->>'evento')::bigint for update;
      if rc.evento is null then return jsonb_build_object('status', 404, 'erro', 'evento fora da caixa'); end if;
      return estudio_joana._confirmar_recebimento(rc);
    elsif op = 'recebimento_recuperar' then
      -- v5.4 · item 5: RECUPERAÇÃO da mensagem ENTREGUE (2xx do v0.2 à Joana = confirmado_em, ou entregue a um recebedor pela caixa) que
      -- continua sem resposta e sem tratamento há mais de `limite_min` (padrão 30): a reserva vencida ou esquecida é solta, a mensagem volta à
      -- frente da caixa (recebimento_proximos entrega de novo, como reentrega, com o mesmo idem de resposta: nada duplica) e o contador sobe.
      -- Uma vez por janela de `limite_min`; reserva AINDA VÁLIDA de um recebedor não é tocada. Passou de `max_recuperacoes` (padrão 3) = escalar.
      declare lim int; mx int; qt int; itens jsonb := '[]'::jsonb; r0 record;
      begin
        if coalesce(p->>'limite_min', '') !~ '^([0-9]{1,4})?$' or coalesce(p->>'max_recuperacoes', '') !~ '^([0-9]{1,2})?$' or coalesce(p->>'limite', '') !~ '^([0-9]{1,3})?$' then
          return jsonb_build_object('status', 422, 'erro', 'limite_min, max_recuperacoes e limite são números inteiros'); end if;
        lim := least(greatest(coalesce(nullif(p->>'limite_min', '')::int, 30), 5), 1440);
        mx := least(greatest(coalesce(nullif(p->>'max_recuperacoes', '')::int, 3), 1), 20);
        qt := least(greatest(coalesce(nullif(p->>'limite', '')::int, 50), 1), 200);
        perform estudio_joana._sincronizar_novidades();
        for r0 in select x.evento from estudio_joana.recebimento x
                   where x.situacao = 'pendente' and (x.primeira_entrega is not null or x.confirmado_em is not null)
                     and greatest(x.ultima_entrega, x.confirmado_em) < clock_timestamp() - make_interval(mins => lim)
                     and (x.recuperado_em is null or x.recuperado_em < clock_timestamp() - make_interval(mins => lim))
                     and (x.reservado_ate is null or x.reservado_ate < clock_timestamp())
                   order by x.evento limit qt for update skip locked loop
          update estudio_joana.recebimento set recuperacoes = recuperacoes + 1, recuperado_em = clock_timestamp(), reservado_por = null, reservado_ate = null
           where evento = r0.evento returning * into rc;
          itens := itens || jsonb_build_object('evento', rc.evento, 'protocolo', rc.protocolo, 'tipo', rc.tipo, 'recuperacoes', rc.recuperacoes,
            'entregue_em', greatest(rc.ultima_entrega, rc.confirmado_em), 'escalar', rc.recuperacoes > mx,
            'motivo', case when rc.recuperacoes > mx then 'entregue e sem tratamento depois de ' || mx || ' recuperações: levar à Joana/Renato'
                           else 'entregue e sem tratamento há mais de ' || lim || ' min: volta à frente da caixa' end);
        end loop;
        return jsonb_build_object('status', 200, 'contrato', 'estudio_joana.recebimento/1', 'limite_min', lim, 'max_recuperacoes', mx,
          'recuperadas', jsonb_array_length(itens), 'escalar', (select count(*) from jsonb_array_elements(itens) i where (i->>'escalar')::boolean), 'itens', itens);
      end;
    elsif op = 'recebimento_situacao' then
      -- item 3: recebidas, respondidas e pendentes (por pedido, ou a caixa inteira)
      if p->>'protocolo' is not null and p->>'protocolo' !~ '^DEM-[0-9]{8}-[0-9A-Z]{8}$' then return jsonb_build_object('status', 422, 'erro', 'protocolo inválido'); end if;
      return jsonb_build_object('status', 200, 'contagem', (select jsonb_build_object(
          'pendentes', count(*) filter (where situacao = 'pendente' and entregas = 0), 'recebidas', count(*) filter (where situacao = 'pendente' and entregas > 0),
          'respondidas', count(*) filter (where situacao = 'respondida'), 'tratadas', count(*) filter (where situacao = 'tratada'),
          'reentregues', count(*) filter (where entregas > 1))
          from estudio_joana.recebimento where p->>'protocolo' is null or protocolo = p->>'protocolo'),
        'abertas', coalesce((select jsonb_agg(estudio_joana._item_recebimento(r2) - 'contexto' order by r2.evento) from estudio_joana.recebimento r2
                   where r2.situacao = 'pendente' and (p->>'protocolo' is null or r2.protocolo = p->>'protocolo')), '[]'::jsonb));
    elsif op = 'recebimento_tempos' then
      -- item 6: tempo entre a chegada (disponivel_em) e a resposta/tratamento, e até o recebedor pegar (primeira_entrega)
      return jsonb_build_object('status', 200, 'tempos', (select jsonb_build_object(
          'respondidas', count(*) filter (where situacao = 'respondida'),
          'resposta_mediana_s', round(extract(epoch from percentile_cont(0.5) within group (order by respondido_em - disponivel_em) filter (where situacao = 'respondida'))::numeric, 1),
          'resposta_p90_s', round(extract(epoch from percentile_cont(0.9) within group (order by respondido_em - disponivel_em) filter (where situacao = 'respondida'))::numeric, 1),
          'resposta_max_s', round(extract(epoch from max(respondido_em - disponivel_em) filter (where situacao = 'respondida'))::numeric, 1),
          'entrega_mediana_s', round(extract(epoch from percentile_cont(0.5) within group (order by primeira_entrega - disponivel_em) filter (where primeira_entrega is not null))::numeric, 1),
          'confirmacao_mediana_s', round(extract(epoch from percentile_cont(0.5) within group (order by confirmado_em - disponivel_em) filter (where confirmado_em is not null))::numeric, 1),
          'pendentes', count(*) filter (where situacao = 'pendente'),
          'pendente_mais_antiga_s', round(extract(epoch from clock_timestamp() - min(disponivel_em) filter (where situacao = 'pendente'))::numeric, 1))
          from estudio_joana.recebimento where (p->>'desde' is null or disponivel_em >= estudio_joana._ts(p->>'desde')) and (p->>'protocolo' is null or protocolo = p->>'protocolo')),
        'itens', case when p->>'protocolo' is null then null else (select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('evento', evento, 'tipo', tipo, 'situacao', situacao,
            'disponivel_em', disponivel_em, 'primeira_entrega', primeira_entrega, 'confirmado_em', confirmado_em, 'respondido_em', respondido_em, 'tratado_em', tratado_em,
            'ate_confirmacao_s', round(extract(epoch from confirmado_em - disponivel_em)::numeric, 1),
            'ate_entrega_s', round(extract(epoch from primeira_entrega - disponivel_em)::numeric, 1),
            'ate_resposta_s', round(extract(epoch from coalesce(respondido_em, tratado_em) - disponivel_em)::numeric, 1))) order by evento), '[]'::jsonb)
          from estudio_joana.recebimento where protocolo = p->>'protocolo') end);
    else
      -- item 5: reserva do encaminhamento ao Maestro. Já encaminhado = devolve as tarefas (nada novo); outra reserva viva (10 min) = 409;
      -- a mesma chave (repetição do mesmo recebedor) segue. A reserva some quando a tarefa é ligada (vincular).
      select * into pd from estudio_joana.pedidos where protocolo = p->>'protocolo';
      if pd.protocolo is null then return jsonb_build_object('status', 404, 'erro', 'protocolo inexistente'); end if;
      if coalesce(p->>'chave', '') !~ '^[a-z0-9-]{8,64}$' then return jsonb_build_object('status', 422, 'erro', 'chave da reserva inválida'); end if;
      perform pg_advisory_xact_lock(hashtext('estudio_joana.encaminhar:' || pd.protocolo));
      if coalesce(p->>'liberar', '') = 'true' then   -- a tentativa falhou antes de criar a tarefa: solta só a PRÓPRIA reserva
        delete from estudio_joana.reservas_encaminhamento where protocolo = pd.protocolo and chave = p->>'chave';
        return jsonb_build_object('status', 200, 'liberado', found); end if;
      perform estudio_joana._sincronizar(pd.protocolo);
      if exists (select 1 from estudio_joana.encaminhamentos where protocolo = pd.protocolo) and coalesce(p->>'nova', '') <> 'true' then
        return jsonb_build_object('status', 200, 'ja_encaminhado', true,
          'tarefas', (select jsonb_agg(tarefa order by em) from estudio_joana.encaminhamentos where protocolo = pd.protocolo)); end if;
      select chave, em into tit, exp from estudio_joana.reservas_encaminhamento where protocolo = pd.protocolo;
      if tit is not null and tit <> p->>'chave' and exp > clock_timestamp() - interval '10 minutes' then
        return jsonb_build_object('status', 409, 'erro', 'outro encaminhamento deste pedido está em andamento', 'desde', exp); end if;
      insert into estudio_joana.reservas_encaminhamento (protocolo, chave) values (pd.protocolo, p->>'chave')
        on conflict (protocolo) do update set chave = excluded.chave, em = clock_timestamp();
      return jsonb_build_object('status', 200, 'reservado', true, 'ja_encaminhado', false);
    end if;

  elsif op in ('autorizar_acesso', 'revogar_acesso') then
    -- I-3/M-3: o cadastro é individual (pessoa + projeto + papel) e só o Renato o faz (SQL dele ou ferramenta futura com passkey)
    if coalesce(p->>'humano', '') <> 'renato.couto' then return jsonb_build_object('status', 403, 'erro', 'só o Renato autoriza ou revoga acesso'); end if;
    if coalesce(p->>'pessoa', '') !~ '^[0-9a-f-]{36}$' then return jsonb_build_object('status', 422, 'erro', 'pessoa (uuid do login) obrigatória'); end if;
    if op = 'revogar_acesso' then
      update estudio_joana.acessos set revogado_em = now() where projeto = coalesce(p->>'projeto', '') and pessoa = (p->>'pessoa')::uuid and revogado_em is null;
      get diagnostics n = row_count;
      return jsonb_build_object('status', 200, 'revogados', n);
    end if;
    if not exists (select 1 from auth.users u where u.id = (p->>'pessoa')::uuid) then return jsonb_build_object('status', 404, 'erro', 'login inexistente'); end if;
    select id, ativo into pj from public.projetos where id = p->>'projeto';
    if pj.id is null or not pj.ativo then return jsonb_build_object('status', 404, 'erro', 'projeto inexistente ou arquivado'); end if;
    if coalesce(p->>'papel', '') not in ('dono','coordenacao','desenvolvimento','teste','leitura') then return jsonb_build_object('status', 422, 'erro', 'papel inválido'); end if;
    -- B-1 (v4): o texto "renato.couto" não basta — exige o corpo assinado pela passkey (hora ≤ 10 min, uma vez só)
    tit := 'ESTUDIO-CADASTRO/1 acesso ' || (p->>'projeto') || ' ' || (p->>'pessoa') || ' ' || (p->>'papel') || ' ' || coalesce(p->>'em', '');
    m := estudio_joana._cadastro_assinado(p, tit); if m is not null then return m; end if;
    insert into estudio_joana.acessos (projeto, pessoa, papel, autorizado_por, corpo, assinatura) values (p->>'projeto', (p->>'pessoa')::uuid, p->>'papel', 'renato.couto', tit, p->'assinatura')
      on conflict (projeto, pessoa) do update set papel = excluded.papel, autorizado_por = excluded.autorizado_por, em = now(), revogado_em = null,
        corpo = excluded.corpo, assinatura = excluded.assinatura;
    return jsonb_build_object('status', 201, 'projeto', p->>'projeto', 'papel', p->>'papel');

  elsif op in ('registrar_ciencia', 'revogar_ciencia') then
    -- B-3: ciência do Renato de que imagem, áudio e transcrição dos anexos deste projeto vão à Joana (ChatGPT, provedor externo)
    if coalesce(p->>'humano', '') <> 'renato.couto' then return jsonb_build_object('status', 403, 'erro', 'só o Renato registra ciência'); end if;
    if op = 'revogar_ciencia' then
      update estudio_joana.ciencias set revogada_em = now() where projeto = coalesce(p->>'projeto', '') and revogada_em is null;
      get diagnostics n = row_count; return jsonb_build_object('status', 200, 'revogadas', n);
    end if;
    select id, ativo into pj from public.projetos where id = p->>'projeto';
    if pj.id is null then return jsonb_build_object('status', 404, 'erro', 'projeto inexistente'); end if;
    if exists (select 1 from estudio_joana.ciencias where projeto = pj.id and escopo = 'anexos_para_joana' and revogada_em is null) then
      return jsonb_build_object('status', 200, 'ja_existia', true); end if;
    tit := 'ESTUDIO-CADASTRO/1 ciencia ' || pj.id || ' anexos_para_joana ' || coalesce(p->>'em', '');   -- B-1 (v4)
    m := estudio_joana._cadastro_assinado(p, tit); if m is not null then return m; end if;
    insert into estudio_joana.ciencias (projeto, escopo, por, texto, corpo, assinatura) values (pj.id, 'anexos_para_joana', 'renato.couto',
      'Ciente: no projeto ' || pj.id || ', imagens, áudios, transcrições e textos dos pedidos vão à Joana (ChatGPT, provedor externo). Ditado do D6 desligado.', tit, p->'assinatura');
    return jsonb_build_object('status', 201, 'projeto', pj.id);

  elsif op = 'cadastro_para_conferir' then
    -- B-1 (v4): a rota confere, a cada pedido, a passkey de TODAS as linhas ativas de cadastro da pessoa (chave fixada do Renato)
    if coalesce(p->>'solicitante', '') !~ '^[0-9a-f-]{36}$' then return jsonb_build_object('status', 422, 'erro', 'solicitante inválido'); end if;
    return jsonb_build_object('status', 200, 'contrato', 'estudio_joana/4', 'acessos', coalesce((select jsonb_agg(jsonb_build_object('projeto', a.projeto, 'papel', a.papel,
        'corpo', a.corpo, 'assinatura', a.assinatura) order by a.projeto) from estudio_joana.acessos a
       where a.pessoa::text = p->>'solicitante' and a.revogado_em is null), '[]'::jsonb),
      -- v5 · C-2: as linhas de revisor visual também só valem com a passkey conferida pela rota
      'revisores', coalesce((select jsonb_agg(jsonb_build_object('projeto', r0.projeto, 'corpo', r0.corpo, 'assinatura', r0.assinatura) order by r0.projeto)
        from estudio_joana.revisores_visuais r0 where r0.pessoa::text = p->>'solicitante' and r0.revogado_em is null), '[]'::jsonb));

  elsif op in ('incluir_revisor', 'retirar_revisor') then
    -- v5 · C-2: quem decide nas demandas visuais do projeto. Incluir só com ESTUDIO-CADASTRO/1 revisor <projeto> <pessoa> <em> assinado
    -- pela passkey do Renato (hora ≤ 10 min, uma vez só); retirar sem passkey (só reduz).
    if coalesce(p->>'humano', '') <> 'renato.couto' then return jsonb_build_object('status', 403, 'erro', 'só o Renato inclui ou retira revisor'); end if;
    if coalesce(p->>'pessoa', '') !~ '^[0-9a-f-]{36}$' then return jsonb_build_object('status', 422, 'erro', 'pessoa (uuid do login) obrigatória'); end if;
    if op = 'retirar_revisor' then
      update estudio_joana.revisores_visuais set revogado_em = now() where projeto = coalesce(p->>'projeto', '') and pessoa = (p->>'pessoa')::uuid and revogado_em is null;
      get diagnostics n = row_count; return jsonb_build_object('status', 200, 'retirados', n);
    end if;
    if not exists (select 1 from auth.users u where u.id = (p->>'pessoa')::uuid) then return jsonb_build_object('status', 404, 'erro', 'login inexistente'); end if;
    select id, ativo into pj from public.projetos where id = p->>'projeto';
    if pj.id is null or not pj.ativo then return jsonb_build_object('status', 404, 'erro', 'projeto inexistente ou arquivado'); end if;
    tit := 'ESTUDIO-CADASTRO/1 revisor ' || pj.id || ' ' || (p->>'pessoa') || ' ' || coalesce(p->>'em', '');
    m := estudio_joana._cadastro_assinado(p, tit); if m is not null then return m; end if;
    insert into estudio_joana.revisores_visuais (projeto, pessoa, incluido_por, corpo, assinatura) values (pj.id, (p->>'pessoa')::uuid, 'renato.couto', tit, p->'assinatura')
      on conflict (projeto, pessoa) do update set incluido_por = excluded.incluido_por, em = now(), revogado_em = null, corpo = excluded.corpo, assinatura = excluded.assinatura;
    return jsonb_build_object('status', 201, 'projeto', pj.id, 'revisor', p->>'pessoa');

  elsif op in ('aprovacao_preparar', 'aprovacao_gravar') then
    -- v5 · C-2 (sol.aprovacoes-visuais/1). A rota chama preparar (confere tudo e devolve seq, anterior, papel e hora), monta o evento com o
    -- canonico do D6, assina com a chave do servidor e chama gravar, que confere TUDO de novo sob a trava da cadeia antes de inserir.
    if exists (select 1 from jsonb_object_keys(p) k where k not in ('pessoa','idem','tipo','projeto','revisao','demanda','protocolo','hash_conteudo',
                 'versao_marcada','versao_entregue','nota','evento','canonico','hash','assinatura','kid')) then
      return jsonb_build_object('status', 422, 'erro', 'campos não aceitos'); end if;
    if coalesce(p->>'pessoa', '') !~ '^[0-9a-f-]{36}$' then return jsonb_build_object('status', 401, 'erro', 'sem sessão'); end if;
    if coalesce(p->>'idem', '') !~ '^apv-[0-9a-f]{24}$' then return jsonb_build_object('status', 422, 'erro', 'idem inválido'); end if;
    if coalesce(p->>'tipo', '') not in ('aprovacao','pedido_correcao','aceite_entrega','revogacao') then return jsonb_build_object('status', 422, 'erro', 'tipo inválido'); end if;
    if coalesce(p->>'projeto', '') !~ '^[a-z0-9-]{1,40}$' or length(coalesce(p->>'revisao', '')) not between 1 and 120 or coalesce(p->>'demanda', '') !~ '^DV-[0-9]{3}$' then
      return jsonb_build_object('status', 422, 'erro', 'projeto, revisão e demanda obrigatórios'); end if;
    if coalesce(p->>'hash_conteudo', '') !~ '^sha256:[0-9a-f]{64}$' then return jsonb_build_object('status', 422, 'erro', 'hash do conteúdo inválido'); end if;
    if p->>'protocolo' is not null and p->>'protocolo' !~ '^DEM-[0-9]{8}-[0-9A-Z]{8}$' then return jsonb_build_object('status', 422, 'erro', 'protocolo inválido'); end if;
    vm := p->>'versao_marcada'; ve := p->>'versao_entregue'; nt := nullif(estudio_joana._trim(p->>'nota'), '');
    if coalesce(vm, '') !~ '^sha256:[0-9a-f]{64}$' or (ve is not null and ve !~ '^sha256:[0-9a-f]{64}$') then return jsonb_build_object('status', 422, 'erro', 'versão analisada inválida'); end if;
    if length(coalesce(p->>'nota', '')) > 2000 then return jsonb_build_object('status', 422, 'erro', 'nota longa demais'); end if;
    if p->>'tipo' = 'pedido_correcao' and nt is null then return jsonb_build_object('status', 422, 'erro', 'diga o que falta corrigir'); end if;
    if p->>'tipo' in ('pedido_correcao','aceite_entrega') and ve is null then return jsonb_build_object('status', 422, 'erro', 'decisão sobre entrega precisa da versão entregue'); end if;
    m := estudio_joana._membro(p->>'projeto', (p->>'pessoa')::uuid, 'decidir');
    if m is not null then return m; end if;
    if not estudio_joana._revisor_valido(p->>'projeto', (p->>'pessoa')::uuid) then
      return jsonb_build_object('status', 403, 'erro', 'não decide: só quem é revisor visual do projeto (cadastro com a passkey do Renato)'); end if;
    select a.papel into pap from estudio_joana.acessos a where a.projeto = p->>'projeto' and a.pessoa = (p->>'pessoa')::uuid and a.revogado_em is null;
    if p->>'protocolo' is not null then
      select * into pd from estudio_joana.pedidos where protocolo = p->>'protocolo';
      if pd.protocolo is null then return jsonb_build_object('status', 404, 'erro', 'protocolo inexistente'); end if;
      if pd.projeto <> p->>'projeto' then return jsonb_build_object('status', 409, 'erro', 'o protocolo é de outro projeto'); end if;
      if pd.demanda_visual is not null and (pd.demanda_visual <> p->>'demanda' or pd.revisao_visual <> p->>'revisao') then
        return jsonb_build_object('status', 409, 'erro', 'o protocolo é da demanda ' || pd.demanda_visual || ' da revisão ' || pd.revisao_visual); end if;
      if exists (select 1 from estudio_joana.pedidos x0 where x0.projeto = pd.projeto and x0.revisao_visual = p->>'revisao' and x0.demanda_visual = p->>'demanda'
                   and x0.protocolo <> pd.protocolo) then
        return jsonb_build_object('status', 409, 'erro', 'a demanda ' || (p->>'demanda') || ' já tem outro protocolo'); end if;
    end if;
    -- v5.1 (I-2): trava, idem e cadeia só desta (projeto, revisão, demanda)
    perform pg_advisory_xact_lock(hashtext('estudio_joana.aprovacoes:' || (p->>'projeto') || '|' || (p->>'revisao') || '|' || (p->>'demanda')));
    select * into av from estudio_joana.aprovacoes_visuais
     where projeto = p->>'projeto' and revisao = p->>'revisao' and demanda = p->>'demanda' and idem = p->>'idem';
    if found then
      -- o mesmo idem com o MESMO corpo e a mesma pessoa = o mesmo recibo; qualquer diferença = 409
      if av.por = (p->>'pessoa')::uuid and av.tipo = p->>'tipo' and av.projeto = p->>'projeto' and av.revisao = p->>'revisao' and av.demanda = p->>'demanda'
         and av.protocolo is not distinct from p->>'protocolo' and av.hash_conteudo = p->>'hash_conteudo' and av.evento->'versao'->>'marcada' = vm
         and av.evento->'versao'->>'entregue' is not distinct from ve and av.evento->>'nota' is not distinct from nt then
        return jsonb_build_object('status', 200, 'ja_existia', true, 'recibo', jsonb_build_object('evento', av.evento, 'assinatura', av.assinatura, 'kid', av.kid)); end if;
      return jsonb_build_object('status', 409, 'erro', 'idem já usado com outro conteúdo');
    end if;
    select seq, hash into s, ult from estudio_joana.aprovacoes_visuais
     where projeto = p->>'projeto' and revisao = p->>'revisao' and demanda = p->>'demanda' order by seq desc limit 1;
    s := coalesce(s, 0); ult := coalesce(ult, repeat('0', 64));
    if op = 'aprovacao_preparar' then
      return jsonb_build_object('status', 200, 'contrato', 'estudio_joana.aprovacoes/1', 'seq', s + 1, 'anterior', ult, 'papel', pap,
        'em', to_char(clock_timestamp() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
    end if;
    ev := p->'evento';
    if ev is null or jsonb_typeof(ev) <> 'object' or (select count(*) from jsonb_object_keys(ev)) <> 16
       or exists (select 1 from jsonb_object_keys(ev) k where k not in ('contrato','seq','tipo','por','papel','projeto','revisao','demanda','protocolo',
                    'hash_conteudo','versao','nota','em','anterior','publicacao_autorizada','hash')) then
      return jsonb_build_object('status', 422, 'erro', 'evento fora do contrato sol.aprovacoes-visuais/1'); end if;
    if ev->>'seq' is distinct from (s + 1)::text or ev->>'anterior' is distinct from ult then
      return jsonb_build_object('status', 409, 'erro', 'a cadeia mudou; prepare de novo', 'repetir', true); end if;
    if ev->>'contrato' <> 'sol.aprovacoes-visuais/1' or ev->>'por' <> p->>'pessoa' or ev->>'papel' is distinct from pap or ev->>'tipo' <> p->>'tipo'
       or ev->>'projeto' <> p->>'projeto' or ev->>'revisao' <> p->>'revisao' or ev->>'demanda' <> p->>'demanda' or ev->'protocolo' <> coalesce(p->'protocolo', 'null'::jsonb)
       or ev->>'hash_conteudo' <> p->>'hash_conteudo' or ev->'versao' <> jsonb_build_object('marcada', vm, 'entregue', ve)
       or ev->'nota' <> coalesce(to_jsonb(nt), 'null'::jsonb) or ev->'publicacao_autorizada' <> 'false'::jsonb then
      return jsonb_build_object('status', 422, 'erro', 'o evento não corresponde à decisão conferida'); end if;
    if estudio_joana._ts(ev->>'em') is null or estudio_joana._ts(ev->>'em') not between now() - interval '2 minutes' and now() + interval '1 minute' then
      return jsonb_build_object('status', 422, 'erro', 'hora do evento fora da janela de 2 minutos'); end if;
    begin
      if p->>'hash' is distinct from ev->>'hash' or p->>'hash' is distinct from 'sha256:' || estudio_joana._sha(p->>'canonico')
         or (p->>'canonico')::jsonb <> ev - 'hash' then return jsonb_build_object('status', 422, 'erro', 'hash do evento não confere com o canônico'); end if;
    exception when others then return jsonb_build_object('status', 422, 'erro', 'canônico ilegível');
    end;
    if coalesce(p->>'assinatura', '') !~ '^[A-Za-z0-9+/]{40,200}={0,2}$' or coalesce(p->>'kid', '') !~ '^c2-[0-9a-f]{16}$' then
      return jsonb_build_object('status', 422, 'erro', 'recibo sem assinatura do servidor'); end if;
    insert into estudio_joana.aprovacoes_visuais (seq, idem, tipo, por, papel, projeto, revisao, demanda, protocolo, hash_conteudo, evento, canonico, anterior, hash, assinatura, kid)
      values (s + 1, p->>'idem', p->>'tipo', (p->>'pessoa')::uuid, pap, p->>'projeto', p->>'revisao', p->>'demanda', p->>'protocolo', p->>'hash_conteudo',
              ev, p->>'canonico', ult, p->>'hash', p->>'assinatura', p->>'kid');
    if pd.protocolo is not null then
      -- §3.3: a decisão entra na linha do tempo do pedido (autor servidor, com o hash do recibo); pedido de correção = correcao_solicitada
      if pd.demanda_visual is null then update estudio_joana.pedidos set demanda_visual = p->>'demanda', revisao_visual = p->>'revisao' where protocolo = pd.protocolo; end if;
      tit := case p->>'tipo' when 'aprovacao' then 'Aprovação visual registrada (' || (p->>'demanda') || '). Não autoriza publicação, implantação nem merge.'
                             when 'pedido_correcao' then 'Correção pedida na comparação (' || (p->>'demanda') || '): ' || left(nt, 3800)
                             when 'aceite_entrega' then 'Entrega aceita (' || (p->>'demanda') || '). Não autoriza publicação, implantação nem merge.'
                             else 'Aprovação revogada (' || (p->>'demanda') || '). O Maestro não encaminha esta demanda.' end;
      perform estudio_joana._evento(pd.protocolo, case p->>'tipo' when 'pedido_correcao' then 'correcao_solicitada' else 'aprovacao_visual' end, 'servidor', 'c2', tit,
        jsonb_build_object('demanda_visual', p->>'demanda', 'decisao', p->>'tipo', 'hash_conteudo', p->>'hash_conteudo', 'recibo', p->>'hash'), 'c2:' || (p->>'hash'));
      insert into public.demanda_eventos (demanda, por, texto) values (pd.demanda, 'estudio:c2', '[C-2] ' || tit);
    end if;
    return jsonb_build_object('status', 201, 'recibo', jsonb_build_object('evento', ev, 'assinatura', p->>'assinatura', 'kid', p->>'kid'));

  elsif op = 'aprovacoes_historico' then
    -- v5 · C-2: histórico persistente (quem tem acesso ao projeto lê) + conferência da cadeia inteira
    if coalesce(p->>'pessoa', '') !~ '^[0-9a-f-]{36}$' then return jsonb_build_object('status', 401, 'erro', 'sem sessão'); end if;
    if coalesce(p->>'projeto', '') !~ '^[a-z0-9-]{1,40}$' then return jsonb_build_object('status', 422, 'erro', 'projeto obrigatório'); end if;
    m := estudio_joana._membro(p->>'projeto', (p->>'pessoa')::uuid, 'ver'); if m is not null then return m; end if;
    if p->>'demanda' is not null and p->>'demanda' !~ '^DV-[0-9]{3}$' then return jsonb_build_object('status', 422, 'erro', 'demanda inválida'); end if;
    return jsonb_build_object('status', 200, 'contrato', 'estudio_joana.aprovacoes/1', 'cadeia', estudio_joana._cadeia_aprovacoes(p->>'projeto'),
      'recibos', coalesce((select jsonb_agg(jsonb_build_object('evento', a.evento, 'assinatura', a.assinatura, 'kid', a.kid) order by a.revisao, a.demanda, a.seq)
        from estudio_joana.aprovacoes_visuais a where a.projeto = p->>'projeto' and (p->>'revisao' is null or a.revisao = p->>'revisao')
         and (p->>'demanda' is null or a.demanda = p->>'demanda')), '[]'::jsonb));

  elsif op = 'conferir_cadeia' then
    select count(*) into n from (select e.seq, e.hash, e.anterior, lag(e.hash, 1, repeat('0', 64)) over (order by e.seq) ant, e from estudio_joana.eventos e) z
      where z.anterior <> z.ant or z.hash <> estudio_joana._calc_hash(z.ant, z.e);
    return jsonb_build_object('status', 200, 'ok', n = 0, 'eventos', (select count(*) from estudio_joana.eventos), 'quebras', n);
  end if;
  return jsonb_build_object('status', 400, 'erro', 'operação desconhecida');
end $$;

-- v5.3 · FONTE DE LEITURA DO D5 (estudio_joana.monitor/1) sobre o RECEBIMENTO AUTOMÁTICO v0.2 do D1 (f3e6a01), só leitura, projeção
-- FECHADA (sem texto, sem pessoa, sem URL, sem segredo):
--   assinatura          inscrição solutions.estudio.mensagem (prova_eventos.assinaturas): ativa, válida até (refresh_before), verificada em
--   agenda              cron.job 'eventos-estudio' (existe, ativa, periodicidade)
--   ultima_verificacao  última rodada da agenda (cron.job_run_details: início e resultado)
--   ultima_execucao_ok  última rodada bem-sucedida da agenda e a última ENTREGA 2xx de evento do Estúdio
--   envios              aguardando nova tentativa e esgotados (5 tentativas, 410 ou 413) · caixa: pendentes, sem confirmação técnica
--   situacao            ok | atencao | parado, com os motivos
-- Executa: service_role e o papel SEM LOGIN estudio_monitor_leitura (criado aqui, sem senha e sem login; o Renato o concede a um login
-- de leitura do D5 se decidir). Nada do D1 é alterado: só SELECT, e só se as tabelas dele existirem.
create or replace function public.estudio_joana_monitor(p_tolerancia_min int default 5) returns jsonb
language plpgsql stable security definer set search_path = estudio_joana, public, pg_temp as $$
declare tol int := least(greatest(coalesce(p_tolerancia_min, 5), 1), 120); ass jsonb := jsonb_build_object('instalado', false);
  agenda jsonb := jsonb_build_object('existe', false, 'motivo', 'pg_cron ausente neste banco'); ver jsonb; okx jsonb; env jsonb := '{}'::jsonb;
  ult_ent timestamptz; motivos text[] := '{}'; situ text; job bigint; caixa jsonb; sess jsonb;
begin
  if to_regclass('prova_eventos.assinaturas') is not null and to_regclass('prova_eventos.envios') is not null then
    execute $q$select jsonb_build_object('instalado', true, 'evento', 'solutions.estudio.mensagem',
        'ativas', count(*) filter (where cancelada_em is null and verificada_em is not null and refresh_before > now()),
        'canceladas', count(*) filter (where cancelada_em is not null),
        'valida', coalesce(bool_or(cancelada_em is null and verificada_em is not null and refresh_before > now()), false),
        'valida_ate', max(refresh_before) filter (where cancelada_em is null and verificada_em is not null),
        'horas_restantes', round((extract(epoch from max(refresh_before) filter (where cancelada_em is null and verificada_em is not null) - now()) / 3600)::numeric, 1),
        'verificada_em', max(verificada_em))
      from prova_eventos.assinaturas where nome = 'solutions.estudio.mensagem'$q$ into ass;
    execute $q$select jsonb_build_object('total_24h', count(*) filter (where v.criado_em > now() - interval '24 hours'),
        'entregues_24h', count(*) filter (where v.entregue_em > now() - interval '24 hours'),
        'aguardando', count(*) filter (where v.entregue_em is null and v.tentativas < 5 and coalesce(v.status_http, 0) not in (410, 413)),
        'esgotados', count(*) filter (where v.entregue_em is null and (v.tentativas >= 5 or coalesce(v.status_http, 0) in (410, 413))),
        'esgotados_sem_resposta', count(*) filter (where v.entregue_em is null and (v.tentativas >= 5 or coalesce(v.status_http, 0) in (410, 413))
          and exists (select 1 from estudio_joana.recebimento rc where rc.evento::text = v.corpo::jsonb #>> '{data,seq}' and rc.situacao = 'pendente')),
        'confirmados_pela_joana', count(*) filter (where v.confirmado_em is not null)),
        max(v.entregue_em)
      from prova_eventos.envios v where v.event_id like 'evt_est_%'$q$ into env, ult_ent;
  end if;
  if to_regclass('cron.job') is not null then
    execute $q$select j.jobid, jsonb_build_object('existe', true, 'job', 'eventos-estudio', 'ativa', (to_jsonb(j)->>'active')::boolean, 'periodicidade', to_jsonb(j)->>'schedule')
      from cron.job j where j.jobname = 'eventos-estudio' order by j.jobid desc limit 1$q$ into job, agenda;
    agenda := coalesce(agenda, jsonb_build_object('existe', false, 'job', 'eventos-estudio', 'motivo', 'agenda eventos-estudio não criada'));
  end if;
  if job is not null and to_regclass('cron.job_run_details') is not null then
    execute $q$select jsonb_build_object('em', d.start_time, 'fim', d.end_time, 'resultado', d.status) from cron.job_run_details d where d.jobid = $1
      order by d.start_time desc limit 1$q$ into ver using job;
    execute $q$select jsonb_build_object('em', d.end_time, 'iniciada_em', d.start_time) from cron.job_run_details d where d.jobid = $1 and d.status = 'succeeded'
      order by d.start_time desc limit 1$q$ into okx using job;
  end if;
  select jsonb_build_object('pendentes', count(*) filter (where situacao = 'pendente'),
      'sem_confirmacao', count(*) filter (where situacao = 'pendente' and exige_resposta and confirmado_em is null),
      'sem_confirmacao_ha_mais_de_10_min', count(*) filter (where situacao = 'pendente' and exige_resposta and confirmado_em is null and disponivel_em < clock_timestamp() - interval '10 minutes'),
      'pendente_mais_antiga_s', round(extract(epoch from clock_timestamp() - min(disponivel_em) filter (where situacao = 'pendente'))::numeric, 1),
      -- v5.4 · item 5: entregue (v0.2 ou caixa) e sem resposta/tratamento há mais de 30 min; e as que já passaram de 3 recuperações
      'entregues_sem_tratamento_ha_mais_de_30_min', count(*) filter (where situacao = 'pendente' and (primeira_entrega is not null or confirmado_em is not null)
          and greatest(ultima_entrega, confirmado_em) < clock_timestamp() - interval '30 minutes'),
      'para_escalar', count(*) filter (where situacao = 'pendente' and recuperacoes > 3))
    into caixa from estudio_joana.recebimento;
  select jsonb_build_object('na_fila', count(*) filter (where enviado_em is null and recusado_em is null), 'enviadas', count(*) filter (where enviado_em is not null),
      'recusadas', count(*) filter (where recusado_em is not null),
      'na_fila_ha_mais_de_30_min', count(*) filter (where enviado_em is null and recusado_em is null and criado_em < clock_timestamp() - interval '30 minutes'),
      'ultima_enviada_em', max(enviado_em))
    into sess from estudio_joana.sessoes_saida;
  -- regras
  if not coalesce((ass->>'instalado')::boolean, false) then motivos := array_append(motivos, 'recebimento automático v0.2 não instalado neste banco');
  elsif not coalesce((ass->>'valida')::boolean, false) then motivos := array_append(motivos, 'nenhuma assinatura válida do evento solutions.estudio.mensagem');
  elsif (ass->>'valida_ate')::timestamptz < clock_timestamp() + interval '2 hours' then motivos := array_append(motivos, 'assinatura vence em menos de 2 h (renovar)'); end if;
  if not coalesce((agenda->>'existe')::boolean, false) then motivos := array_append(motivos, 'agenda eventos-estudio inexistente');
  elsif (agenda->>'ativa') is distinct from 'true' then motivos := array_append(motivos, 'agenda eventos-estudio inativa'); end if;
  if ver is null then motivos := array_append(motivos, 'sem histórico de execução da agenda');
  elsif (ver->>'em')::timestamptz < clock_timestamp() - make_interval(mins => tol) then motivos := array_append(motivos, 'última verificação há mais de ' || tol || ' min');
  elsif ver->>'resultado' is distinct from 'succeeded' and ver->>'resultado' is distinct from 'running' then motivos := array_append(motivos, 'última verificação falhou'); end if;
  if coalesce((env->>'esgotados_sem_resposta')::int, 0) > 0 then motivos := array_append(motivos, 'há eventos esgotados sem resposta (a mensagem continua na caixa da Joana)'); end if;
  if coalesce((caixa->>'sem_confirmacao_ha_mais_de_10_min')::int, 0) > 0 then motivos := array_append(motivos, 'mensagem sem confirmação técnica há mais de 10 min'); end if;
  if coalesce((caixa->>'entregues_sem_tratamento_ha_mais_de_30_min')::int, 0) > 0 then motivos := array_append(motivos, 'mensagem entregue sem resposta nem tratamento há mais de 30 min (recuperar)'); end if;
  if coalesce((caixa->>'para_escalar')::int, 0) > 0 then motivos := array_append(motivos, 'mensagem recuperada mais de 3 vezes sem tratamento (levar à Joana/Renato)'); end if;
  if coalesce((sess->>'na_fila_ha_mais_de_30_min')::int, 0) > 0 then motivos := array_append(motivos, 'sessões manuais na fila do canal há mais de 30 min sem chegar ao D1'); end if;
  situ := case when not coalesce((ass->>'valida')::boolean, false) or not coalesce((agenda->>'existe')::boolean, false) or (agenda->>'ativa') is distinct from 'true'
                 or (ver is not null and (ver->>'em')::timestamptz < clock_timestamp() - make_interval(mins => tol)) then 'parado'
               when cardinality(motivos) > 0 then 'atencao' else 'ok' end;
  return jsonb_build_object('contrato', 'estudio_joana.monitor/1', 'fonte', 'mcp-eventos-prova v0.2 (D1 f3e6a01)', 'gerado_em', clock_timestamp(),
    'tolerancia_min', tol, 'situacao', situ, 'motivos', to_jsonb(motivos), 'assinatura', ass, 'agenda', agenda, 'ultima_verificacao', ver,
    'ultima_execucao_ok', jsonb_build_object('agenda', okx, 'ultima_entrega_2xx', ult_ent), 'envios', env, 'caixa', caixa, 'sessoes', sess);
end $$;
do $$ begin if not exists (select 1 from pg_roles where rolname = 'estudio_monitor_leitura') then create role estudio_monitor_leitura nologin; end if; end $$;
revoke all on function public.estudio_joana_monitor(int) from public, anon, authenticated;
grant execute on function public.estudio_joana_monitor(int) to estudio_monitor_leitura;
do $$ begin if exists (select 1 from pg_roles where rolname = 'service_role') then grant execute on function public.estudio_joana_monitor(int) to service_role; end if; end $$;

-- v5.1 · I-1 (D5): permissões. Só o service_role (a rota e o MCP, no servidor) executa a porta única public.estudio_joana; nada do esquema
-- estudio_joana é executável, legível ou gravável por public, anon ou authenticated — nem pelo que a instalação concede por padrão
-- (privilégios padrão do Supabase). A conferência no fim ABORTA a aplicação se sobrar qualquer permissão (rode com psql -1).
revoke all on function public.estudio_joana(text, jsonb) from public, anon, authenticated;
grant execute on function public.estudio_joana(text, jsonb) to service_role;
revoke all on schema estudio_joana from public, anon, authenticated;
revoke all on all functions in schema estudio_joana from public, anon, authenticated, service_role;
revoke all on all tables in schema estudio_joana from public, anon, authenticated, service_role;
revoke all on all sequences in schema estudio_joana from public, anon, authenticated, service_role;
alter default privileges in schema estudio_joana revoke all on functions from public, anon, authenticated, service_role;
alter default privileges in schema estudio_joana revoke all on tables from public, anon, authenticated, service_role;
alter default privileges in schema estudio_joana revoke all on sequences from public, anon, authenticated, service_role;
do $$
declare r record; falhas text := '';
begin
  for r in select x.rolname from (values ('anon'), ('authenticated'), ('service_role')) x(rolname) where exists (select 1 from pg_roles where rolname = x.rolname) loop
    if has_schema_privilege(r.rolname, 'estudio_joana', 'usage') or has_schema_privilege(r.rolname, 'estudio_joana', 'create') then falhas := falhas || ' ' || r.rolname || ':esquema'; end if;
    if r.rolname <> 'service_role' and has_function_privilege(r.rolname, 'public.estudio_joana(text, jsonb)', 'execute') then falhas := falhas || ' ' || r.rolname || ':porta'; end if;
    select falhas || coalesce(string_agg(' ' || r.rolname || ':' || p.oid::regprocedure::text, ''), '') into falhas from pg_proc p
      where p.pronamespace = 'estudio_joana'::regnamespace and has_function_privilege(r.rolname, p.oid, 'execute');
    select falhas || coalesce(string_agg(' ' || r.rolname || ':' || c.oid::regclass::text, ''), '') into falhas from pg_class c
      where c.relnamespace = 'estudio_joana'::regnamespace and c.relkind in ('r','p','v','m','S')
        and (has_table_privilege(r.rolname, c.oid, 'select,insert,update,delete,truncate,references,trigger')
             or (c.relkind = 'S' and has_sequence_privilege(r.rolname, c.oid, 'usage,select,update')));
  end loop;
  if exists (select 1 from pg_roles where rolname = 'service_role') and not has_function_privilege('service_role', 'public.estudio_joana(text, jsonb)', 'execute') then
    falhas := falhas || ' service_role:sem a porta'; end if;
  if exists (select 1 from pg_proc p where p.pronamespace = 'estudio_joana'::regnamespace and p.proacl is null) then
    falhas := falhas || ' função com permissão padrão (PUBLIC)'; end if;
  if (select proacl is null from pg_proc where oid = 'public.estudio_joana(text, jsonb)'::regprocedure) then falhas := falhas || ' porta com permissão padrão (PUBLIC)'; end if;
  -- v5.3: o monitor do D5 só para service_role e estudio_monitor_leitura (nunca PUBLIC, anon ou authenticated)
  if (select proacl is null from pg_proc where oid = 'public.estudio_joana_monitor(int)'::regprocedure) then falhas := falhas || ' monitor com permissão padrão (PUBLIC)'; end if;
  for r in select x.rolname from (values ('anon'), ('authenticated')) x(rolname) where exists (select 1 from pg_roles where rolname = x.rolname) loop
    if has_function_privilege(r.rolname, 'public.estudio_joana_monitor(int)', 'execute') then falhas := falhas || ' ' || r.rolname || ':monitor'; end if;
  end loop;
  if exists (select 1 from pg_roles where rolname = 'estudio_monitor_leitura' and (rolcanlogin or rolsuper)) then falhas := falhas || ' estudio_monitor_leitura com login'; end if;
  if falhas <> '' then raise exception 'I-1: permissão além do service_role:%', falhas; end if;
end $$;
