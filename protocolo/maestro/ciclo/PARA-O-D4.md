# Para o D4 — onde o Maestro reconhece a entrega (D1, 21/12/2026)

Repositório `rf-sistemas/solutions-estudio`, ramo `claude/d1-maestro-correcoes-d3` (as linhas valem para o commit desta entrega).

| O quê | Arquivo · linha | Função |
|---|---|---|
| Leitura da linha `ENTREGA:` | `autonomia-d4/coordenacao/proximo-passo.mjs` · 37 | `lerEntrega` (**do D4**, V-1; o Maestro não tem segundo leitor) |
| Conferências do padrão (E-1..E-5: linha única, formato/ASCII, escopo do Registro, ramo não protegido) | `protocolo/maestro/ciclo/entrega.mjs` · 33 | `conferirConclusao(detalhe, dep, { escopo })` |
| **Ponto de reconhecimento** da entrega no Maestro (conclusão de `executar`) | `protocolo/maestro/distribuicao/distribuicao.mjs` · 127 | `distribuir` → `dep.conferirConclusao(c.detalhe, dep, { escopo: rt.escopo })` |
| Leitura do parecer da auditoria (DS-A1) | `protocolo/maestro/distribuicao/distribuicao.mjs` · 141 | `distribuir` → `dep.lerParecerVinculado(c.detalhe)` (**do D4**, V-3) |
| Trava equivalente para a Central (proposta, não aplicada) | `protocolo/maestro/ciclo/sql/entrega_obrigatoria.sql` | `pts_hml.d1_entrega_motivo(detalhe, escopo)` — paridade com o JS provada no PG16 (CT-10), trecho a encaixar na op `fase` de `pts_central` comentado no fim do arquivo |

Entrada esperada por `distribuir` em `rt.conclusoes`: `{ ordem, para, tarefa, finalidade, detalhe }`. O `ordem` (código) é obrigatório
para o parecer (vínculo V-3) e é a chave que impede reprocessar a mesma conclusão (DS-A5).

## Proposta para o D4 (FS-6 na origem) — decisão do D4

- **Arquivo:** `protocolo/maestro/ciclo/PROPOSTA-D4-V1b.diff`. Mexe em 7 linhas de `autonomia-d4/coordenacao/proximo-passo.mjs`, logo depois da V-1.
- **O que faz:** com `opc.conferirConclusao` (e `opc.escopo`, `opc.pontas`), a entrega passa por E-2..E-7 e, fora do padrão, vira `entrega-fora-do-padrao` (pedir_decisao). Sem a opção, nada muda.
- **Provas:**
  - aplica limpo (`git apply`);
  - testes do D4 (coordenacao, ciclo, noturno, quarta) com 15/15 antes e depois;
  - CT-12 do Maestro exercita os dois caminhos.
- **Enquanto não for aplicada:** o Maestro usa `proximoPassoConferido` (`ciclo.mjs`), com o mesmo efeito, sem tocar no arquivo do D4.
- **Leituras usadas pela ligação do piloto** (`ferramenta.ts` → `cicloDaTarefa`): `pts_central_d4('historico_tarefa')` e `pts_central_d4('parecer_autenticado')`. As duas já existem no HML e só fazem select.
