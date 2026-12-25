# Aprovação de tarefa sem prévia visual (DECISAO-TECNICA/1)

Proposta de laboratório (item 3 da ordem de 22/12), **não implantada**. É um contrato novo e separado; o `DECISAO-MAESTRO/1` não muda.

O Renato aprova lendo um relatório. O executor o escreve, mas o servidor não acredita nele: confere o que dá para conferir e monta o texto que o Renato lê. O hash **desse texto** entra na assinatura da passkey.

## 1. O relatório: `RELATORIO-TECNICO/1`

Um `.json` dentro do próprio commit entregue. Todos os campos são obrigatórios e nenhum outro é aceito.

```json
{ "formato": "RELATORIO-TECNICO/1", "tarefa": "TSK-...", "ordem": "ORD-...", "demanda": "DM-...",
  "sem_previa": "por que não há tela para mostrar", "efeito_na_tela": "nenhum", "resumo": "o que muda, em linguagem simples",
  "alteracoes": [{ "arquivo": "supabase/fila.sql", "o_que": "..." }],
  "testes": [{ "nome": "...", "resultado": "aprovado", "evidencia": "entregas/testes.txt", "sha256": "<do arquivo>" }],
  "riscos": [{ "risco": "...", "gravidade": "baixo | medio | alto", "cuidado": "..." }],
  "reversao": "como desfazer" }
```

| Exigência da ordem | O que o servidor confere |
|---|---|
| relatório técnico | existe no commit e é desta tarefa, ordem e demanda |
| alterações | a lista é igual à do GitHub: arquivo omitido ou inventado é recusado |
| testes | todos `aprovado`; o arquivo de evidência existe no commit e tem o hash citado |
| riscos | ao menos um, com gravidade e cuidado; o maior aparece primeiro |
| parecer independente | o mesmo da decisão visual: posterior à entrega, do commit certo, por quem não executou |
| assinatura do Renato | selo de 10 minutos e um uso, passkey sobre o hash do conteúdo |

**Barreira contra desvio.** Alteração em `.html`, `.css`, imagem ou fonte é recusada: precisa de prévia visual. Código `.js`/`.ts` que pode rodar no navegador passa, mas o texto do Renato traz um aviso com o nome dos arquivos.

## 2. Rotas

Mesma sessão, mesmos códigos de recusa e mesma regra de reenvio do `CONTRATO-D8.md` (seções 3 e 6).

- `POST /pts/v1/maestro/tecnica/apresentar` recebe `{tarefa, demanda, relatorio}` (caminho do `.json`). Devolve `apresentacao`, `decisao`, `finalidade`, `conteudo` (`DECISAO-CONTEUDO-TECNICO/1`), `conteudo_sha256`, `vence_em`, `passkey` e `relatorio {texto, dados, avisos}`. **A tela mostra `relatorio.texto` exatamente como veio.**
- `POST /pts/v1/maestro/tecnica/decisoes` recebe o mesmo corpo do `DECISAO-MAESTRO/1`, com três diferenças: `formato` é `DECISAO-TECNICA/1`; `sha256` é o hash do texto lido; `proposta` e `valores` não são aceitos.
- `conferir`, `situacao`, `publicacao` (com `iniciar` e `interromper`) e `retirada` são as mesmas rotas para os dois tipos. Tarefa técnica termina em `incorporada`: não há página para conferir no site.

Tipos: `aprovar`, `rejeitar`, `pedir_ajuste`, `autorizar_publicacao`. Na assinatura, autorizar usa a palavra `publicacao_autorizada`. O módulo `cliente/decisao-tecnica-cliente.mjs` monta o envio.

Aprovar não publica: a autorização é outra apresentação e outra assinatura, do **mesmo** relatório. O que foi aprovado por relatório não se autoriza por prévia, nem o contrário.

## 3. Limites

- O servidor confere que a evidência existe e não mudou. **Não roda os testes**: quem responde pelo resultado é o executor e o auditor independente.
- "Não muda a tela" em código `.js`/`.ts` é declaração do executor, com aviso ao Renato. Recomendação ao D3: conferir esse ponto no parecer.
- Alteração com 300 arquivos ou mais é recusada, porque o GitHub não entrega a lista inteira.
- Ainda não há tela para isto. Quem a fizer precisa mostrar o texto, os avisos e os três botões.
