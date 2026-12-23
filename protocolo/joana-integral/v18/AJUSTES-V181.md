# Joana v1.8.1 — ajustes da homologação real da memória de longo prazo (D1, 22/12/2026) · PROPOSTA, NÃO IMPLANTADA

## O que os registros do HML mostraram (teste real das 21:12–21:14 na Bahia)

| Conferência | Resultado |
|---|---|
| Busca automática | rodou nas 3 perguntas: o índice foi atualizado às 21:13:56 (Bahia) e a conversa da pergunta entrou nele |
| Tempo da busca (refeita só para leitura, em transação desfeita) | 13–35 ms |
| Tempo da resposta | 1º texto 0,75–1,35 s; resposta completa 1,8–4,7 s (antes, na v1.7: 0,9 s e 2,1 s em média, máximo 4,1 s) |
| Isolamento | pedidos do projeto `teste` só receberam `teste` + global (memória #20 é global; a demanda 38 e o evento 146 são do projeto `teste`) |

**Achado:** na pergunta em linguagem natural ("Joana, qual foi minha decisão sobre a meta de 30 caminhões…"), a busca exigia TODAS as palavras. Por isso devolvia sobretudo a própria conversa.

A decisão de 11/11 (memória #20) chegou à Joana pela memória aprovada que já vai no contexto, não pela busca. Para itens que não estão no contexto, isso falharia.

## Ajustes

| Item | O que muda | Onde | Testes |
|---|---|---|---|
| 1 | Pergunta natural: tira as palavras de enchimento e casa por radicais com OU ranqueado (≥ 40% das palavras que importam) | SQL | A-01, M-17 |
| 2 | A conversa em andamento e a demanda dela não respondem a si mesmas (`excluir_protocolo`) | SQL + função | A-02, N-10 |
| 3 | Protocolo exato em cada achado e no registro (conversa, demanda e acompanhamento pelo pedido; memória e proposta pelo texto da origem; tarefa pelo id) | SQL + função | A-04, M-19 |
| 4 | Horário da Bahia: `em` em ISO -03:00 e `data` em dd/mm/aaaa hh:mm; filtros de dia em dias da Bahia; painel da Joana do Estúdio na Bahia | SQL + função | A-03, A-05, N-12, M-18 |
| 5 | Leitura sem pedir permissão: instrução da Joana do Estúdio, `regra_de_leitura` da busca, `como_buscar` da `visao_geral` e descrições das 4 ferramentas próprias | SQL + função + MCP v26 | A-07, N-11, M-20 |
| 6 | Vigente vira bônus na nota: empate → vigente; histórico muito mais relevante ainda aparece | SQL | B-03, B-16 |

## Arquivos

- `joana_integral_v1_8_1_ajustes.sql` troca só a porta `joana_memoria_busca` (mesmo nome, parâmetros e permissões) e cria 3 funções auxiliares. Não muda o índice, a coleta, a memória nem as fontes, e não reindexa.
  - **Volta:** `joana_integral_v1_8_1_ajustes_volta.sql` devolve a função da v1.8 idêntica (mesmo md5).
- `funcao/`: v1.8.1 (`JOANA-INTEGRAL/1.8.1-TST`).
- `mcp-estudio-v26/`: v25 com os textos novos. Mesmas portas e permissões; as 44 ferramentas de antes ficam idênticas.

## Testes (laboratório)

| Suíte | Resultado |
|---|---|
| SQL v1.8 + v1.8.1 | 30/30 |
| Núcleo | 12/12 |
| MCP v26 com o Postgres do laboratório | 20/20 |
| Ponta a ponta com velocidade | 12/12 |
| Volta da v1.8.1 | restaura a função da v1.8 idêntica |

## Implantação (só com autorização)

1. SQL v1.8.1.
2. MCP v26.
3. Função v1.8.1.

Volta na ordem inversa: função v1.8 (`041f6da`) → MCP v25 (`041f6da`) → `…_ajustes_volta.sql`.
