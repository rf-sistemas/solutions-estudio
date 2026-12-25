# R1-A · credencial do desenvolvedor conferida antes de emitir e de acionar

**Laboratório, 25/12/2026. Nada aplicado, ligado ou publicado.** Achado: parecer D3 `solutions-tests@85fc406`. Base: `ffbd1d7`. Nenhum arquivo do D1 alterado.

## O que muda

Uma regra só, `pts_hml.d4_ac_credencial(agente)`, com a mesma validade da porta da API: emissor ausente, vencido ou desligado não vale; sem data não vence. Para o D3 valem os dois cadastros, o de `canais` e o de `d3_direto`.

| Onde | Efeito |
|---|---|
| Emissão de ordem de proposta, D1 a D8, Central e segregado | não emite (também no gatilho do banco) |
| Emissão de ordem dirigida a D4–D8, sem proposta | não emite |
| Acionamento, inclusive reacionamento do ciclo da Edge | não aciona; a mesma ordem fica pendente, sem virar impedimento |
| Tela (`esperando`) e conversa | "credencial: emissor do D3 vencido. Espera a regularização pelo Renato e retoma sozinha" |

Regularizado o emissor, a rodada seguinte segue sozinha: uma ordem, um acionamento. No coordenador do D1 a rodada periódica é de 5 em 5 minutos.
O nome do emissor, a data e o token não saem do banco.

Junto: a recusa do gatilho passou a começar por `central: `, prefixo que o ciclo da Edge trata como espera. Antes, essa recusa interrompia a rodada do ciclo.

## Instalar e voltar

- **Instalar:** nenhum passo novo. Já está nos arquivos de `ORDEM-HML.txt` (acionamento e coordenação). Aplicar os dois, nessa ordem.
- **Voltar só o R1-A:** `acionamento-d4/sql/r1a_credencial_volta.sql`. A regra deixa de segurar; nenhum dado muda. Reaplicar `d4_acionamento.sql` liga de novo.
- **Voltar tudo:** a coluna de volta de `ORDEM-HML.txt`, sem mudança.

## Limites

- Ordem que a pessoa emite na Central por fora da coordenação para D1 a D3 não passa por esta regra: a porta é do D1. Para D4 a D8, o acionamento é barrado por qualquer porta.
- O aviso na conversa sai uma vez por ordem e situação. Se a mesma credencial vencer de novo na mesma ordem, só a tela mostra.
- A regra olha o emissor. Não confere o token da rotina nem a chave Ed25519 do D3 quando ele é acionado pela Central; nesse caso quem confere a chave é a guarda do despertar, do D1.
- Quem já recebeu a ordem não é interrompido: a porta da API recusa a entrega enquanto a credencial não valer.
- Continuam abertos, do parecer do D3: PF-4 e PF-5 (preflight, do D1) e OP-7 (com o **canal** do D3 inativo, a conversa ainda diz que a entrega vai para a auditoria).

## Testes

`bash coordenacao-d4/testes/credencial/rodar.sh`: casos, reversão e defeitos plantados. Saídas em `evidencias/r1a-credencial.txt`.
No coordenador do D1: `rodar.sh` do parecer do D3 com `CORRIGIDO=1`, sobre uma cópia descartável do `c00ed23` com os SQL do D4 deste commit; `testes/credencial/coordenador-d1/retomada.mjs` acrescenta a retomada pela rodada periódica.
