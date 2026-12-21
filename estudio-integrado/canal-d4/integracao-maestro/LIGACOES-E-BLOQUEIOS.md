# Integração ponta a ponta · Joana × Estúdio v17 × Maestro (D8, 21/12/2026)

**Objetivo da coordenação:** o Renato não precisa mais copiar mensagens entre os desenvolvedores.
**Bases conferidas:**
- SOL v17 candidata: D7 `5e12400`, ramo `claude/d7-sol-v17`.
- Maestro: D1 `82592d5`, ramo `claude/d1-maestro-correcoes-d3`.
- Registro de Agentes: D7 `da249c4`, o mesmo commit que o D1 fixa.
- Canal da Joana: D4 v4 `9835cf8`, banco `estudio_joana/4`, o mesmo que está no HML.

**Feito sem:** merge, implantação, banco compartilhado, acionamento real ou despesa.
- Os módulos dos outros devs são importados dos commits, sem cópia. Cada arquivo é conferido pelo blob (`alheios-maestro.mjs`).
- Diagnósticos anteriores não foram repetidos. Os indicadores M1–M4 e a prontidão do recebimento automático continuam em `implantacao/automatico/`.

## 1. As 8 ligações: o que já existia, o que faltava, o que o D8 fez

| Passo | Já existia (dono) | Faltava | Feito pelo D8 (`ponte-maestro.mjs`) | Prova |
|---|---|---|---|---|
| 1. Renato envia pelo Estúdio | Conversa da v17 (D7) + encaixe (D8 `3589450`) + rota e cliente do D4 v4 → pedido `DEM-…` | — | — | T-01 (na tela v17) |
| 2. Joana recebe e identifica | Caixa `estudio_caixa` (D4). Recebimento automático v0.2 (D1, ativo no HML) | Nada transformava o pedido numa **demanda do Maestro** (área, título, prioridade, chave) | `receber` + `identificar`: área por regra explícita entre as especialidades do D1. A Joana pode corrigir. Mensagem "APROVO" que abre pedido novo não vira demanda | P-01, P-05c, T-02 |
| 3. Consulta a disponibilidade | `estadoDosAgentes` (D1, regra-mãe da prova positiva) sobre as 4 leituras + Registro D7 | Chamar o D1 com a demanda do Estúdio **e guardar o estado entre ciclos**. O `maestro_sugestoes` descarta `estado` e `andamento` (achado A1) | Mesma composição do `maestro_sugestoes` (estados → janela só dos disponíveis → `distribuir` → filtro final), guardando o estado do D1 com sha256 | P-03, P-09 |
| 4. Identifica o habilitado e disponível | `distribuir` (D1): especialidade, papel, segregação, duplicidade, dependências | Duas demandas novas sem tarefa colidiam na chave `null\|execucao` (achado A2) | Tarefa provisória única (o protocolo) até o encaminhamento | P-07, contraprova M4 |
| 5. Maestro encaminha (simulação) | Sugestão com `ordem_proposta` (D1). `estudio_encaminhar` (D4) | Ninguém levava a sugestão ao encaminhamento (tarefa PTS ligada ao pedido) e à ordem | `estudio_encaminhar`, com o executor sugerido e o revisor `revisor-auto`, + ordem com o texto **exato** proposto pelo Maestro. Recusa do PTS → nada emitido e aviso | P-01, P-12, M10 |
| 6. Dev registra início e conclusão | Fases na Central (`pts_central('fase')`). Padrão `ENTREGA:` (D1 `linhaEntrega`/`conferirConclusao`) | Devolver ao Maestro as conclusões da tarefa do pedido | `conclusoesDoPainel` → `rt.conclusoes` do D1. Sem `ENTREGA:` → em decisão (E-1) e aviso | P-06 |
| 7. Auditor recebe a entrega | O D1 abre `-AUD<n>` (DS-A1..A3). O D4 liga o `PARECER:` à conversa (V-1) | Emitir a auditoria proposta e reprocessar o parecer | Mesma ponte (sugestão `auditar` → ordem). `CORRIGIR` → correção ao autor → 2ª auditoria | P-01, P-04, T-03 |
| 8. Renato recebe para aprovação | O D4 mostra entrega, revisão e aprovado na conversa. A v17 mostra a bolha da Joana. A Central Hoje (D5) mostra a situação | Aviso "pronto para a sua aprovação" e o **caminho da decisão do Renato até o Maestro** (F-2/F-3) | Aviso com a versão. `APROVO <versão>` na mesma conversa (mensagem autenticada pela rota do D4), aceito só do Renato, só depois do aviso e só da versão aprovada. "Pedir correção" (D4) = rejeitar | P-01, P-04, P-05, P-08, P-11, T-04, T-05 |

**Alteração em arquivo próprio do D8:** `equipe-laboratorio.mjs` ganhou `emitirOrdem`, `registrarFase` e o executor/revisor como parâmetros, que antes eram fixos. Nada de outro dev foi alterado.

## 2. Testes executados

Saídas em `estudio-integrado/saidas/integracao-maestro/`.

| Bloco | Resultado | Cobre |
|---|---|---|
| Tela v17 (Playwright, `index.html` do `5e12400` sem nenhuma troca) | T-01..T-05: 5/5 | O Renato (`renato.couto`) pede pela conversa, vê os avisos, aprova pela tela e a Central Hoje mostra "aprovado" |
| Ponte (Postgres 16 descartável, um banco novo por teste) | P-01..P-12: 12/12 | Os 8 passos, idempotência, cenário real, correção, decisões inválidas, sem ENTREGA, fila, pedido de correção, falha fechada, sem especialista e executor recusado |
| Contraprova (uma regra desligada por vez) | 10/10 regras pegas (`contraprova.txt`) | Cada regra da ponte tem um teste que a pega |
| Regressão do canal | 16/16 (`regressao-canal-d4.txt`) | `equipe-laboratorio.mjs` alterado sem efeito no canal |
| Ensaio D4 v5.2 `df6805c` (SQL e módulos) | P-01..P-12: 12/12 (`ensaio-d4-v52-df6805c.txt`) | Compatibilidade da ponte com a próxima versão do canal |

**Demonstração:** `DEMONSTRACAO.md`, os 8 passos com evidência, a conversa que o Renato viu e as ordens da Central. **Telas:** `telas/`.

## 3. Achados nos componentes dos outros devs (para os donos; não corrigidos aqui)

- **A1 (D1):** `maestroSugestoes` não devolve `estado` nem `andamento`. Serve para consulta, mas não para o ciclo. A ponte chama `estadoDosAgentes` + `distribuir`, como o próprio `maestroSugestoes` faz por dentro.
- **A2 (D1):** a chave de duplicidade `${tarefa}|${finalidade}` faz duas demandas novas sem tarefa colidirem.
- **A3 (PTS `pts_hml_joana('criar')` e D4 `estudio_encaminhar`):** o executor só pode ser `dev1-claude`, `desenvolvedor-2`, `motor-solutions` ou `ia-propria`. Se o Maestro indicar D4–D8, nada é encaminhado (P-12).
- **A4 (D4 V-1 × PTS R-PTS-09):**
  - o parecer só vale na conversa se vier do `desenvolvedor-3` ou do revisor da tarefa;
  - o D3 não pode ser revisor (R-PTS-09).
  - Por isso, hoje, só o D3 audita com efeito na conversa. Um auditor D5 não apareceria.
- **A5 (D4):**
  - não há rota de **decisão final** do solicitante;
  - a "conversa aberta" fica guardada no aparelho: um "APROVO" escrito em outro aparelho abre pedido novo. A ponte não o aceita e avisa (P-05c).

## 4. Bloqueios para a operação real (objetivos)

| # | Bloqueio | Quem decide/faz |
|---|---|---|
| B1 | **Ninguém tem prova positiva de disponibilidade** com a política de hoje (P-03, a mesma do HML): D1 com canal desligado e sem janela; D3 bloqueado até o canal segregado; D2 suspenso; D5 e D7 "propostos", sem tipos de ordem; D4, D6 e D8 sem cadastro | Renato: janela assinada e canais. D7: cadastro e especialidades |
| B2 | **O Maestro não está implantado:** `maestro_sugestoes` só entra depois da v18. O HML roda o `mcp-estudio` v17. A ponte também precisa de um lugar para rodar: ferramenta da Joana ou ciclo agendado do D1 | D1 (implantação) e Renato (autorização e escolha do lugar) |
| B3 | **Emissão real de ordem** exige a assinatura da Joana (`ordem_emitir`, Ed25519) dentro da janela. No laboratório a assinatura é **simulada**. Emitir sem a Joana a cada ordem depende de autorização de autonomia | Renato (com D4 e D1) |
| B4 | **Acionamento dos agentes** pela Central (canais `claude_code_api`/`github_dispatch`) está desligado e tem **custo** | Renato (despesa) |
| B5 | **Decisão do Renato:** usar a convenção `APROVO <versão>` do D8, ou o D4 criar uma operação de decisão com passkey, que é a prova mais forte (A5) | Renato e D4 |
| B6 | **Executor no PTS** limitado (A3) e **auditor** restrito ao D3 (A4) | D4 e mantenedor do PTS |
| B7 | **Tela:** a v17 não está publicada (o site é a v15, sem canal). O canal só liga para `renato.couto` | Renato (merge/publicação da v17 do D7) |
| B8 | **Padrão ENTREGA nas conclusões reais:** sem a linha, a auditoria não abre (P-06). As 14 conclusões antigas não a têm (conciliação do D1) | Joana (pedir a linha) e D1 (rotina) |

## 5. Como rodar

```bash
# da raiz do repositório
bash estudio-integrado/canal-d4/integracao-maestro/bin/rodar-integracao.sh                    # tela v17 + ponte
bash estudio-integrado/canal-d4/integracao-maestro/bin/rodar-integracao.sh --demo saida.md     # demonstração dos 8 passos
bash estudio-integrado/canal-d4/integracao-maestro/bin/rodar-integracao.sh --contraprova       # mutações
```

**Simulado** (e marcado `_simulado` nos dados):
- autorizações do D1 e do D3 (Registro ativo, canal ligado, janela aberta);
- assinatura das ordens;
- trabalho dos agentes;
- commits (sha256 do código da ordem).

Pessoas e projeto são fictícios. Nada sai da máquina.

> **v2 (21/12/2026):** Maestro `040253f`, SOL v17 `bbe6bb0`, FS-5/FS-6/FS-9, retomada e simultâneas — ver `DIFERENCAS-V2.md`.
