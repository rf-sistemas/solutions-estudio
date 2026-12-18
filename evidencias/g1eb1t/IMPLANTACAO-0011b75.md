# G1EB1T — preparação da implantação do 0011b75 sobre a Central v5.10 (preservando a SOL v8.1)

**D1 · 17/12/2026 ~22h30 (Bahia).** Conferência prévia no banco real **só de leitura**. Nada foi aplicado, implantado ou publicado. Nenhuma mudança no MR.
Base: parecer do D3 sobre o delta, "**LIBERADA PARA HOMOLOGAÇÃO** sobre a v5.10 no ar" (`solutions-tests`, `homologacao/od016/d1-g1eb1t-nz1pnt/delta/PARECER-D3-DELTA-0011b75-2175ea5.md`).

## 1. Conferência prévia (roteiro §0) — resultado
| Item | Esperado | No ar | Situação |
|---|---|---|---|
| Janela aberta | nenhuma | 0 | ✅ |
| `pts_central_janela` (md5 `pg_get_functiondef`) | `1d8882fd…` | `1d8882fd65d8094b28a65ab310ced0e5` | ✅ igual à base testada (volta exata J2-M3) |
| `_janela_imutavel` (md5) | `b4ba9742…` | `b4ba97421305920bca467e6303d19b40` | ✅ |
| Central instalada | v5.10, sem v5.11 | últimas migrações `prova_eventos_p0_od016` e `pts_hml_v5_10_central_impedimentos_od016`; `pts_central_v511` ausente | ✅ (o G-2b do D3 só vale na v5.11+) |
| Objetos da janela2 já no ar | nenhum | nenhum (sem gatilhos em `acionamentos_central`; sem `central_politica`; `janelas` sem `versao/escopo/teto24`) | ✅ aplicação limpa |
| Canais | todos desligados | D1 12/10, D2 12/10, D3 6/30, **todos `ativo=false`** | ✅ |
| Uso nas 24 h | D1 com saldo para 1 | D1: **1** de 12 (saldo 11); D2: 0; D3: 0 | ✅ |
| Escritas em `acionamentos_central` no ar | só caminhos compatíveis com os gatilhos | `pts_central` (INSERT; resultado do acionamento) e `central_ciclo` (pendente → falhou em 2 min). Na v5.10 tudo consome: nenhuma dessas escritas reduz o consumo, e o `acionamento_imutavel` não as bloqueia | ✅ |
| Função `pts-hml` no ar | v2.12 = 56ce71c | versão 21, invólucro que importa `raw.githubusercontent.com/…/56ce71c…/index.ts` | ✅ |
| Diferença v2.12 → v2.13 | só o G1EB1T | `56ce71c..4b75844` não muda `functions/` nem `custodia/`. O `56ce71c..0011b75` muda só `index.ts` (+12), `central.ts` (+15) e `ordens-core.mjs` (JANELA/2) | ✅ |
| Tarefa do ensaio | existe, projeto do D1 | `TSK-20261217-51HEQS`: projeto **teste**, executor **dev1-claude**, estado **atribuida**, emissor solutions-estudio | ✅ |

## 2. SOL v8.1 preservada
Pacote `entrega/g1eb1t-implantacao`, a partir do **main a693dc8** (v8.1 no ar). Contém **só**:
- `atividade.html` (cen 6) e `custodia/ordens-core.mjs`, iguais byte a byte ao 0011b75. Os dois partem do main e só acrescentam a janela;
- `supabase/pts_hml_janela2_g1eb1t.sql` e `supabase/procedimentos/g1eb1t_volta_janela2.sql`, iguais ao 0011b75;
- testes, integração e evidências do G1EB1T;
- `supabase/implantacao/pts-hml-v2.13/index.ts`: invólucro da função apontando para o 0011b75, como na v2.12.

Conferido: `index.html` (v8.1), `homologacao.html` (hml 8.1), `conta.js`, `redefinir.html`, `oauth-consent.html` e `supabase/schema.sql` **iguais ao main**. A `atividade.html` não carrega o `conta.js`, o `ordens-core.mjs` nem nada da v8.1.

## 3. Ordem de aplicação (cada passo só com autorização do Renato)
1. **Banco:** SQL Editor → `supabase/pts_hml_janela2_g1eb1t.sql`, inteiro.
   - Conferir:
     ```sql
     select public.pts_central_janela('situacao','{}');
     ```
     D1 deve aparecer com teto 12, usados 1, saldo 11; D2 e D3 com `bloqueado: true`.
   - Conferir que os 4 gatilhos existem: `acionamento_guarda`, `acionamento_imutavel`, `acionamento_sem_truncate` e `politica_auditada`.
2. **Função:** implantar a `pts-hml` com `supabase/implantacao/pts-hml-v2.13/index.ts`. Sem segredo novo; a função continua `verify_jwt=false`, como hoje.
3. **Tela:** publicar o pacote `entrega/g1eb1t-implantacao` no main (avanço direto sobre a693dc8) → Central **cen 6**. A v8.1 não muda.
4. **Primeiro ensaio** (só D1, 1 h, 1 acionamento):
   - Na Central: **Só D1**, quantidade **1**, duração **1 h**.
   - Escopo: `TSK-20261217-51HEQS`, sem marcar "qualquer tarefa".
   - Texto assinado esperado: `JANELA/2 dev1-claude=1 | teto24 dev1-claude=12 | escopo TSK-20261217-51HEQS | só homologação`.
   - A Joana emite **uma** ordem da tarefa para o D1.
   - Esperado:
     - 1 acionamento;
     - saldo da janela 0 e usados 24 h = 2;
     - `limite_dia` do canal continua 12;
     - o canal volta a desligado no fim ou ao terminar.
   - Contraprovas sem acionar ninguém:
     - uma 2ª ordem → impedimento "quantidade autorizada na janela já usada";
     - ordem de outra tarefa → "escopo";
     - abrir janela com D2 ou D3 → 403.
5. **Ir adiante ou parar:** qualquer divergência → volta.

## 4. Volta
1. Encerrar a janela. A volta **recusa** se houver janela aberta (G-1).
2. Rodar `g1eb1t_volta_janela2.sql`. O `pts_central_janela` volta ao md5 `1d8882fd…`, e os contadores ficam preservados.
3. Função: reimplantar o invólucro da v2.12 (56ce71c).
4. Tela: republicar `atividade.html` e `ordens-core.mjs` do a693dc8 (cen 5).

## 5. Observações do D3 (não impedem)
- **N-1:** `_fixture_local` está na migração de produção. Só abre com conexão de superusuário **e** a chave da sessão; no painel, o `postgres` não é superusuário. Fica registrado para aceite do Renato, ou para mover para os testes depois.
- **N-2:** a JANELA/1 continua aceita para a volta. A cen 6 só emite JANELA/2.
- **G-2b:** só é preciso corrigir **antes** de aplicar a v5.11+.

Não verificado aqui: uma aplicação de ensaio do SQL numa cópia do banco real. Não há cópia, e escrever no real, mesmo com rollback, está fora do pedido. A base local dos testes reproduz as funções da janela com md5 igual ao do ar.
