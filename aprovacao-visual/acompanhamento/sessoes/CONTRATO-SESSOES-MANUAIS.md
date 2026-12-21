# Contrato SESSAO-MANUAL/1 — registro de sessões fora do Maestro (D6 → D1 e D4)

Proposta do D6, 21/12/2026. Nada aplicado no banco real; nada publicado. Decisão de ligar: Renato.

## Para que serve

Quem trabalha fora do Maestro (sessão aberta à mão, conversa direta, ramo próprio) hoje não aparece como
"trabalhando agora" — o painel só sabe pelas fases da Central, e D4–D8 nem têm canal lá. Este contrato registra
**início, andamento e conclusão** (e, quando houver, **impedimento** ou **aguardando**) de cada sessão, para o painel
mostrar 🟢/🔴/🟡/🔵 com prova. Sem registro, o painel diz ⚪ "sem informação atual" — nunca "parado" nem "disponível".

## Evento

```json
{
  "formato": "SESSAO-MANUAL/1",
  "sessao_id": "manual-d6-202612211710",
  "dev": "D6",
  "tipo": "inicio | andamento | conclusao | impedimento | aguardando",
  "em": "2026-12-21T17:10:00Z",
  "texto": "o que está sendo feito (no impedimento/aguardando é o MOTIVO, obrigatório)",
  "demanda": 20,
  "ordem": "ORD-… (opcional)",
  "proximo_sinal_min": 30,
  "entrega": { "repo": "rf-sistemas/solutions-estudio", "ramo": "claude/d6-…", "commit": "abc1234" },
  "disponivel": true,
  "por": "quem registrou (preenchido pela Central)"
}
```

| Campo | Regra |
|---|---|
| `sessao_id` | 4–80 caracteres `A-Z a-z 0-9 . _ : -`. `"atual"` = a sessão aberta mais recente do mesmo dev |
| `dev` | D1 a D8 (`"6"`, `"d6"`, `"desenvolvedor-6"` viram `D6`) |
| `tipo` | `inicio` abre; `andamento` atualiza; `impedimento`/`aguardando` exigem `texto`; `conclusao` fecha (nada entra depois) |
| `em` | ISO 8601; não pode estar no futuro (tolerância de 5 min na gravação) |
| `texto` | até 500 caracteres; tokens longos são cortados |
| `demanda` | número da demanda da Joana ou código curto |
| `proximo_sinal_min` | 5–1440: quando o próximo registro é esperado (alerta ⚠ passa disso; padrão do painel: 60) |
| `entrega` / `disponivel` | **só na conclusão**. `disponivel: true` é a única forma de uma sessão manual pôr o dev em 🔵 |
| Reenvio idêntico | idempotente (mesmo `sessao_id`+`tipo`+`em`+`dev` grava uma vez) |

Como o painel lê: 🟢 sessão aberta (início/andamento) com registro nas últimas 12 h · 🔴 último evento `impedimento` ·
🟡 último evento `aguardando` · 🔵 `conclusao` com `disponivel: true` nas últimas 12 h e nada aberto · ⚪ o resto.
⚠ "sem atualização" quando a sessão aberta passa de `proximo_sinal_min` (ou 60 min) sem registro — é alerta para conferir.

## Linha de texto (para o canal de conversa do D4 e para registro à mão)

```
SESSÃO: inicio dev=D6 demanda=20 sinal=30 | Monitoramento D1–D8
SESSÃO: andamento dev=D6 | núcleo pronto, faltam os testes
SESSÃO: aguardando dev=D6 | aprovação do Renato
SESSÃO: impedimento dev=D6 | ambiente de homologação fora do ar
SESSÃO: conclusao dev=D6 entrega=rf-sistemas/solutions-estudio@claude/d6-x@abc1234 disponivel=sim | entregue
```
`sessao=` é opcional: sem ele, o início cria `manual-<dev>-<AAAAMMDDhhmm>` e os demais vão para a sessão aberta.
Leitor de referência: `sessoes/sessoes-manuais.js` → `SessoesManuais.lerLinha(linha, {agora, por})`, `validar(evento)`, `agrupar(eventos)`
(sem dependências; funciona no navegador e no Node; testado em `teste/acompanhamento.test.cjs` A32).

## D1 — Central / MCP (dono da gravação)

1. **Banco** (proposta pronta, ensaiada em Postgres 16 descartável — `sessoes/sql/ensaiar-sql.sh`, 22/22):
   `sessoes/sql/sessoes-manuais.sql` cria `pts_hml.sessoes_manuais` (só acrescenta: update/delete recusados; cadeia de hash
   como `ordem_atividade`; RLS sem política), a função `pts_hml.registrar_sessao_manual(evento jsonb, por text)` (mesmas
   regras do leitor) e `pts_hml.sessoes_manuais_recentes(horas)`. Execução só para `service_role`. Reversão comentada no fim.
2. **Rotas na função da Central** (`pts-hml`), com a sessão do operador como nas demais:
   - `GET /pts/v1/painel/sessoes?horas=48` → `sessoes_manuais_recentes(48)` → `{formato, lido_em, eventos[]}`.
   - `POST /pts/v1/sessoes` (corpo = evento) → `registrar_sessao_manual(corpo, <usuário autenticado>)` → `{ok, id, repetido, sessao_id | erro}`.
3. **Ferramenta MCP** (para a Joana e para sessões Claude registrarem):
   `registrar_sessao_manual` — entrada: os campos do evento (sem `formato`, `por`); saída: a resposta da função.
   Descrição sugerida: "Registra início, andamento, impedimento, espera ou conclusão de uma sessão de trabalho fora do Maestro".
4. Trabalho **preso a uma ordem** continua como hoje (fases da `ordem_atividade` com `sessao` = `manual-…`, como o D2 fez em 16/12).

## D4 — canal de conversa

1. Reconhecer mensagens que comecem com `SESSÃO:` (ou `SESSAO:`) e passar por `lerLinha` (copiar `sessoes-manuais.js`
   literalmente ou reimplementar as mesmas regras — os testes A32 servem de referência).
2. Se `ok`, enviar ao `POST /pts/v1/sessoes` do D1 com a credencial do canal; `por` = identificação do canal + pessoa.
   Se não, responder na conversa com `erros` (ex.: "impedimento exige o motivo em texto").
3. Não deduzir eventos (nada de "andamento" automático por mensagem qualquer): só a linha `SESSÃO:` conta.
4. Lembrete opcional: quando passar de `proximo_sinal_min` sem registro, o canal pode perguntar "como está a sessão?" —
   a resposta da pessoa é que gera o evento.

## Painel (D6, já pronto) e Estúdio (D7, só atributos na linha que já existe)

- `data-sessoes="/pts/v1/painel/sessoes?horas=48"` liga a leitura; sem ele a fonte aparece como "pendente".
- `data-sessoes-registrar="/pts/v1/sessoes"` liga o botão "Sessão manual" para gravar pela Central; sem ele, o botão fica
  indisponível no Estúdio (na prévia, é simulação local que não grava nada).
- `data-alerta-min="60"` ajusta o alerta. Os três são opcionais e só valem rotas da Central (`/pts/v1/…`).
