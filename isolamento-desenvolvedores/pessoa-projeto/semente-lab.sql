-- Semente do laboratório PESSOA-PROJETO/1. Dados 100% FICTÍCIOS (mesmo espírito do protótipo da Demanda 20).
-- Nenhum nome, usuário, projeto ou repositório real. Só roda no cluster PG16 descartável do laboratório.
-- Funcionária Ana trabalha no projeto "agenda"; funcionário Bruno no projeto "estoque". Nenhum dos dois é membro do outro.
insert into estudio.pessoas (id, nome, tipo, auth_uid, ativo) values
  ('dono-lab',  'Dono (fictício)',                 'dono',        '00000000-0000-4000-8000-000000000001', true),
  ('ana',       'Ana Exemplo (funcionária)',       'funcionario', '00000000-0000-4000-8000-0000000000a1', true),
  ('bruno',     'Bruno Fictício (funcionário)',    'funcionario', '00000000-0000-4000-8000-0000000000b1', true),
  ('carla',     'Carla Desligada (ex-funcionária)', 'funcionario', '00000000-0000-4000-8000-0000000000c1', false),
  ('diego',     'Diego Temporário (prazo vencido)', 'funcionario', '00000000-0000-4000-8000-0000000000d1', true),
  ('eva',       'Eva Leitura (só leitura)',        'funcionario', '00000000-0000-4000-8000-0000000000e1', true),
  ('agente-lab-1', 'Agente executor (fictício)',   'agente',      '00000000-0000-4000-8000-0000000000f1', true);

insert into estudio.projetos (id, nome, repositorio) values
  ('agenda',  'Agenda Demo',  'lab/projeto-agenda'),
  ('estoque', 'Estoque Demo', 'lab/projeto-estoque');

insert into estudio.projeto_membros (pessoa, projeto, papel, concedido_por, expira_em) values
  ('dono-lab', 'agenda',  'dono', 'dono-lab', null),
  ('dono-lab', 'estoque', 'dono', 'dono-lab', null),
  ('ana',      'agenda',  'desenvolvimento', 'dono-lab', null),
  ('bruno',    'estoque', 'desenvolvimento', 'dono-lab', null),
  ('carla',    'agenda',  'desenvolvimento', 'dono-lab', null),
  ('diego',    'agenda',  'teste', 'dono-lab', '2026-01-01T00:00:00Z'),
  ('eva',      'agenda',  'leitura', 'dono-lab', null),
  ('agente-lab-1', 'agenda', 'desenvolvimento', 'dono-lab', null);

insert into estudio.demandas (projeto, autor, titulo) values
  ('agenda',  'ana',      'A1: tela de horários'),
  ('estoque', 'bruno',    'E1: baixa de estoque'),
  ('agenda',  'dono-lab', 'A2: pedido do dono');

insert into estudio.mensagens (projeto, pessoa, texto, compartilhada) values
  ('agenda',  'ana',   'rascunho privado da Ana', false),
  ('agenda',  'ana',   'resumo compartilhado com o projeto', true),
  ('estoque', 'bruno', 'rascunho privado do Bruno', false);

insert into estudio.arquivos (projeto, caminho, por) values
  ('agenda',  'projeto/agenda/prevista.png',  'ana'),
  ('estoque', 'projeto/estoque/planilha.csv', 'bruno');
