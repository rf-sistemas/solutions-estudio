# P-1 + ritmo juntos: correções dos achados A-1, A-2, A-3 e I-1 (D1, ORD-20261225-3QP635YM, TSK-20261223-PYGHAP)

**Situação: laboratório.** Nada foi aplicado, ligado, publicado ou mesclado. O HML não foi lido. Falta a auditoria do D3 e a aprovação do Renato.

O parecer do D5 (solutions-tests `d1a3d3e`) está fora do alcance desta sessão. Os achados foram reproduzidos a partir dos fatos da nota 17, não da evidência dele.

## O que muda

| Achado | Reproduzido | Correção |
|---|---|---|
| **A-1** (CJ-16): ordem do D1 vencida em `recebida`/`em_execucao` segura o agente para sempre | CP-01 | `d1_vencida_ciclo()`, a cada 2 min: 10 min depois do vencimento (o intervalo do canal), grava **um** impedimento e um alerta. O D1 fica livre. Nunca vira conclusão |
| **A-2** (CJ-18): parada do D3 e conclusão ao mesmo tempo dão deadlock | CP-08 | `d3_parada_ciclo` trava tarefa → ordem, como a guarda da P-1, e não espera: o que está ocupado fica para o próximo ciclo. Condições, prazo e textos iguais |
| **A-3** (CJ-19): D1 impedido recebe de novo sem reabertura, conclui e a próxima sai sem intervalo | CP-13 | **a)** ordem que teve impedimento não dispensa mais o intervalo (vale ao instalar). **b)** receber ordem impedida sem reabertura é recusado: pronto, mas **nasce desligado** |
| **I-1**: P-1 antes do ritmo | CP-18 | só roteiro. Na ordem errada, a P-1 já se recusa a instalar, sem efeito |

Não mudam: `pts_central`, `_fase`, a guarda da P-1, S20, JANELA/2, política, tetos, canais, assinaturas e o `estado_operacional` (`d4497e6`).

## Decisão pendente do Renato (A-3b)

**Uma ordem do D1 que foi impedida pode ser recebida de novo sem reabertura assinada?** Hoje pode.

- **Desligado (como está):** o D1 retoma sozinho quando o bloqueio some; a próxima ordem espera o intervalo.
- **Ligado (recomendo):** só volta com `reabrir` assinado ou pela retomada automática da Central. É a regra que o canal direto do D3 já segue. Custo: uma assinatura a mais por impedimento.

Ligar: `update pts_hml.config set valor = 'true'::jsonb where chave = 'd1_impedida_exige_reabertura';` (para desligar, `'false'`).

## Sequência de instalação (sem janela aberta, só com autorização)

1. `protocolo/conclusao-p1/sql/conferir_antes.sql` e `p1_conclusao_guarda.sql` (`96d00c1`).
2. `ritmo-central/sql/conferir.sql` e `ritmo.sql` (`ad4908c`).
3. `sql/conferir.sql` daqui, com os itens 1 a 5 em `true`; depois `sql/conjunto.sql`. Outro resultado: parar.
4. `ritmo-central/sql/ligar.sql`. O item 1 do `conferir.sql` do ritmo passa a `false` depois do passo 2; é o esperado.

O `estado_operacional` é independente e pode entrar antes ou depois.

**Volta, na ordem inversa:** `desligar.sql` do ritmo, `sql/conjunto_volta.sql`, `ritmo_volta.sql`, volta da P-1. O banco fica idêntico ao de antes (CP-19).
Com `conjunto.sql` instalado, não rode a volta do ritmo primeiro: ela não confere esta peça e deixaria a agenda e as guardas daqui no banco.

## Provas (`evidencias/`)

- `testes/rodar.sh`: **20/20** casos novos e **19/19** da regressão focal com o delta instalado (10 do ritmo, 5 do despertar do D3, 4 do `estado_operacional`).
- `testes/mutacoes.sh`: **24/24** defeitos plantados pegos.
- Ajustes nas suítes antigas, feitos em cópia: o RC-06 registra `recebida` antes de concluir, porque a P-1 exige, e a conclusão gravada pela Central passa a ser recusada por ela; o OP-02 espera o rótulo "instalado, desligado".
- Reais: `central.ts`, travas do D4, S20, guardas e SQL do canal direto, em PostgreSQL 16. Simulados: o `/fire`, as rotinas, o GitHub das chaves e o tempo. Nos casos de concorrência do D3, o SQL confere estrutura e estado; a assinatura é conferida na Edge, que não rodou aqui.
- Não repeti as suítes completas da P-1, do ritmo e do D5 com o delta.

## Limites

1. Ordem vencida e impedida **continua ocupando a finalidade** no S20. Para emitir outra com a mesma finalidade, cancelar a antiga com ordem assinada (CP-07).
2. A sessão antiga pode ainda estar viva quando o agente é liberado. Ela não consegue mais concluir, mas pode terminar um push no ramo da própria ordem.
3. Com a A-3b desligada, uma ordem vencida recebida de novo prende o D1 até o ciclo seguinte, que a impede outra vez (CP-04).
4. Ordem que já estava pendente continua precisando de alguém que chame a retomada. Não mudou.
5. `acionada` e vencida não é tratada aqui: a Central já a retira pelo prazo de sessão.
6. `central_ciclo` não foi alterado. Só o encontro parada × conclusão do D3 foi reproduzido e corrigido.
7. As funções esperadas são conferidas por md5 das fontes do repositório. Se o HML tiver outra versão, a instalação para.

## Como rodar

Node 22 e PostgreSQL 16, cerca de 45 s cada, com `PORTA` diferente se forem juntas: `bash conjunto-p1-ritmo/testes/rodar.sh` e `bash conjunto-p1-ritmo/testes/mutacoes.sh`.
