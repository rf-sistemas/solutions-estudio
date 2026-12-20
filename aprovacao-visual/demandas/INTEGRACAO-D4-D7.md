# Etapa 8 · Guia de integração para o D4 e o D7 (demandas visuais)

Demanda nº 20, etapa 8. Ramo `claude/d6-etapa8-demandas`. **Documento de preparação:** nada aqui está integrado, nada foi
publicado e nenhum banco foi alterado. A integração só começa depois da aprovação do Renato e da decisão da coordenação sobre o
C-2. A candidata `fc5bddd` (correções do parecer D5 `4761702`) continua sendo a base da SOL e não muda com a etapa 8.

Prévia privada para teste: https://claude.ai/artifact/DKkcAKpc4Ci22JuC3DMnrF (dados fictícios, tudo simulado).

## 1. Quem faz o quê, em ordem

| Ordem | Quem | O quê | Depende de |
|---|---|---|---|
| 1 | Renato | Aprovar a etapa 8 na prévia e devolver o P-07 (botão “📋 Teste P-07” → “Copiar resultado”) | — |
| 2 | Coordenação | Decidir o C-2 (seção 8 de `c2/CONTRATO-C2-APROVACOES.md`) e os 2 pontos do canal (seção 3.4 abaixo) | 1 |
| 3 | D4 | Banco e rotas do C-2, guarda do Maestro, tipos de evento novos, IAP com consentimento | 2 |
| 4 | D6 | Ponte `demandas-no-estudio.js` + patch de 1 linha contra a SOL vigente + ensaio, como nas etapas 3–7 | 3 |
| 5 | D7 | Aplicar o patch no `index.html` e rodar o ensaio | 4 |
| 6 | D5 | Auditoria (sondas sobre a candidata) | 5 |

Nada do D8 muda.

## 2. O que já existe e é reaproveitado

| Peça | Dono | Situação |
|---|---|---|
| Marcação, observações numeradas, papéis (`prototipo/aprovacao-core.js`) | D6 | na SOL desde as etapas 3–4 |
| Contrato de anexos, SHA-256 dos bytes (`anexos/integridade-anexos.js`) | D6 | na SOL (etapa 6 + correções) |
| Comparação antes × depois (`comparacao/comparacao-core.js`) | D6 | na SOL (etapa 5 + correções) |
| `data-revisores` (C-1) | D6/D7 | na candidata `fc5bddd` |
| Canal Joana (`canal-joana-d4.mjs`, v4 `9835cf8`) | D4 | o D6 só usa; a cópia em `demandas/d4/` é literal, hash em `d4/ORIGEM.md` |
| Núcleo das demandas (`demandas/demandas-core.js`) | D6 | novo, só no ramo da etapa 8 |

## 3. D4 — o que precisa existir no servidor

### 3.1 C-2: histórico persistente de aprovações

Contrato completo: `c2/CONTRATO-C2-APROVACOES.md`. SQL: `c2/c2-aprovacoes-proposta.sql` (ensaiado só em PostgreSQL 16 descartável,
`c2/ensaiar-sql-c2.sh` → `ENSAIO SQL C-2 OK`). Implementação de referência, em memória: `c2/servidor-aprovacoes-simulado.js`.

| Rota | Faz |
|---|---|
| `POST /estudio/v1/aprovacoes` | registra aprovação, pedido de correção, aceite da entrega ou revogação; quem decide vem do JWT, nunca do corpo |
| `GET /estudio/v1/aprovacoes?projeto=&revisao=` | histórico (membro do projeto lê) + conferência da cadeia |
| `GET /estudio/v1/aprovacoes/chave` | chave pública (JWK) para o aparelho conferir os recibos |

Regras que o D4 precisa manter (cada uma tem teste ou mutação no D6):

1. Lista fechada de campos: campo a mais = 422 (inclui `por`).
2. Só decide quem tem cadastro em `estudio_joana.acessos` com papel `dono` ou `coordenacao` **e** está em `revisores_visuais`.
3. `idem` repetido com o mesmo corpo = 200 com o mesmo recibo; com outro corpo = 409.
4. Pedido de correção exige nota e a versão entregue.
5. Tabela só de inserção (gatilho barra update e delete); cadeia de hashes; `publicacao_autorizada` sempre falso.
6. Recibo assinado com chave do servidor (ECDSA P-256 na referência); a chave privada fica no cofre, nunca no cliente.

### 3.2 Guarda do Maestro

Antes de encaminhar uma demanda visual, o Maestro chama `guarda_maestro_visual(projeto, demanda, hash_conteudo)`:

| Resultado | O Maestro |
|---|---|
| `ok` | encaminha |
| `sem_aprovacao` | recusa (428) |
| `outro_conteudo` ou `revogada` | recusa (409) |

Na rodada 2, a última decisão é o pedido de correção do mesmo conteúdo, e a guarda deixa passar.

### 3.3 Eventos do pedido (propostas de tipo novo)

| Tipo | Quando | Autor |
|---|---|---|
| `aprovacao_visual` | Renato aprovou no C-2 (leva o hash do recibo) | servidor |
| `correcao_solicitada` (já existe) | Renato pediu correção na comparação | solicitante |
| `entrega` (já existe) | linha `ENTREGA: repo= ramo= commit=<40>`; a nova tela volta à mesma revisão | equipe |

### 3.4 Dois pontos de compatibilidade do canal (decisão do D4)

1. **Uma conversa por pessoa + projeto.** O adaptador guarda `joana_conversa:pessoa:projeto`, mas a etapa 8 precisa de um pedido
   por demanda. Na simulação, o D6 separa a chave por demanda (`…:DV-001`) por fora, sem mudar o D4. Opções: o D4 aceitar um
   campo `conversa` ou `demanda` no `enviar`, ou manter o embrulho do lado do D6.
2. **Campo `hash` do anexo.** A v4 lê `hash` como o hash antigo do texto (`_hash_d6`). A etapa 8 não envia esse campo e o
   adaptador calcula o SHA-256 pelos bytes (G-10). Se o D4 mudar o significado do campo, o D6 volta a enviá-lo.

### 3.5 IA própria (IAP)

- Só transcreve com o consentimento registrado da pessoa que gravou: “só desta vez” vale uma transcrição; escopo `aparelho` recusa
  transcrição no servidor.
- Resposta esperada: `{texto, de_audio: "sha256:…", local, motor}`. Transcrição de outro áudio é recusada (409).
- Teto diário e custos seguem o D4 `52817ca`. Na simulação, custo 0 e teto de 30 min/dia.

## 4. D7 — o que muda na SOL

### 4.1 Uma linha no `index.html` (a ser entregue como patch pelo D6)

Proposta, no mesmo lugar das pontes das etapas 3–7:

```html
<script src="aprovacao-visual/demandas/demandas-no-estudio.js" data-demandas="aprovacao-visual/demandas/index.html" data-revisores="renato.couto"></script>   <!-- Demanda 20 etapa 8 (D6): "Demandas visuais" -->
```

- `data-revisores`: a mesma lista das outras pontes (C-1). Fora dela, a pessoa marca e orienta, mas não aprova nem conclui.
- A ponte abre “Demandas visuais” em tela cheia a partir do painel de prévia, como a comparação (etapa 5). O atalho será proposto
  depois de conferir os atalhos já usados na SOL vigente (Alt+C e Alt+V estão ocupados).
- Na SOL, a página roda sem dados fictícios (`?modo=real`), com as rotas reais do C-2 e o canal real do D4.

### 4.2 O que o D7 não precisa fazer

- Não edita arquivos do D6 nem do D4.
- Não cria tabela nem rota (é o D4).
- Não muda manifest, service worker nem o `conta.js`.

### 4.3 Sair e dados no aparelho

- As demandas ficam no aparelho só como cache. O histórico de decisões fica no servidor (C-2), então o Sair pode apagar tudo.
- Recomendação: no Sair, apagar também as chaves `sol-d6-p07-*` (roteiro P-07) e o IndexedDB `sol-d6-armazem`, já recomendado na §14.

### 4.4 Ensaio e reversão (como nas etapas anteriores)

- O D6 entrega `integracao/sol-vXX-demandas.patch` e `integracao/ensaiar-sol-vXX-demandas.sh` contra a SOL vigente no dia.
- Reversão: `git apply -R` do patch. Desligar sem patch: remover a linha da ponte.

## 5. Critérios de aceite da integração

| # | Critério |
|---|---|
| 1 | Sem aprovação registrada no servidor, o Maestro não encaminha |
| 2 | Editar a demanda depois de aprovar derruba a aprovação, e o Maestro recusa o conteúdo novo |
| 3 | Só quem está em `data-revisores` **e** em `revisores_visuais` aprova, aceita ou pede correção |
| 4 | Sem consentimento, nada vai à IAP |
| 5 | A entrega volta à mesma revisão e às mesmas observações; o antes × depois mostra cada marcação |
| 6 | Pedido de correção sem nota é recusado no aparelho e no servidor |
| 7 | Nenhuma decisão autoriza publicação, implantação ou merge |
| 8 | P-07 aprovado no Galaxy Tab e no Dell |

## 6. Testes que o D6 roda e entrega

`teste/demandas.test.mjs` (12), `teste/demandas-e2e.mjs` (11), `teste/mutacoes.sh` (142), ensaio SQL C-2 e a regressão das suítes
das etapas 1–7. Saídas em `saidas/`.
