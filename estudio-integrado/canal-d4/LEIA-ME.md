# Canal da Joana integrado ao Estúdio (Demanda nº 20, integração do canal, D8)

Laboratório. Sem produção, banco real, SQL aplicado, Motor, credencial, publicação ou despesa. Todos os dados são fictícios.
Nenhum arquivo do D4, D6 ou D7 foi alterado: o código deles é lido do commit de origem (`alheios.mjs`, com SHA-256 em `PROCEDENCIA.json`).

## Referências conferidas

| Referência | O que entrou |
|---|---|
| D4 @9835cf8 (`joana-estudio-d4/`) | cliente, adaptador, rota e MCP **sem mudança**; contrato `estudio.joana/2` 2.2.0 e banco `estudio_joana/4` (SQL só no Postgres 16 descartável e no PGlite do navegador) |
| D6 @a5df514 | `anexos/integridade-anexos.js` (`sol.anexos-d6/1`): SHA-256 dos bytes, pacote conjunto, PNG inteiro |
| D5 @1dacd07 | G-8 resolvido (abaixo) |
| D3 @966e5eb | V-1/C-4: “aprovado” da revisão é só informação; aprovar o commit continua com o Renato |
| SOL v13 @9619f73 e v14 do D7 @9ba1214 | v14 não alterada; o encaixe é proposto em `encaixe-sol/` e ensaiado numa cópia |
| Trabalho posterior: D4 `claude/d4-custos-ia` @52817ca | controle de custo de IA; sem sobreposição com o canal |

## Itens da missão

| Item | Onde | Prova |
|---|---|---|
| 1. G-8 | `../canal-joana.js`: sem `ao_vivo`; `ligarTrabalho` no contrato; `CONTRATO.d4` = `estudio.joana/2` 2.2.0 + banco v4 @9835cf8 | I13, C11, E17 |
| 2. Cliente verdadeiro do D4 em laboratório | `montar-canal.mjs` (cliente + adaptador do D4 sobre o anfitrião), `ponte-fila.mjs` (fila do D8 → adaptador), `ligacao-canal.mjs` (navegador) | C03–C12, E17–E22 |
| 3. Rota autenticada | `anfitriao-rota.mjs`: só `/estudio/v1/`, GET/POST, Origin, Bearer obrigatório, pessoa sempre da sessão, 413/415, no-store; `bin/laboratorio.mjs` serve por HTTP com Postgres 16 | C01, C02, C13 |
| 4. Transporte de anexos do D6 | evento `d6:anexos`/`captura:anexos` → `conferirPacote` → `entregarD8` → fila → banco do D4 com o MESMO SHA-256; pacote alterado não sobe | C06, C07, E20 |
| 5. Protocolo DEM e vínculo | DEM do D4 na conversa; demanda criada da conversa leva `ligarTrabalho` pela fila (TST-/AGD-…), só do próprio projeto | C05, C08, C09, E21 |
| 6. Rascunhos e fila de saída | fila do D8 (`cliente-estudio.js`) sem mudança; recusa devolve o texto ao rascunho | C03, C04, E18, E19 |
| 7. Sem duplicar, sem confirmação falsa | chave da fila → `pedido_id`/`idem` do D4; 4xx nunca é “enviado”; 5xx e queda ficam na fila; duas abas = uma | C03, C04, E18, E19, E22 |
| 8. Joana como padrão, sem Motor | `escolherCanal` do D4: Automático → Joana; o anfitrião não conhece o Motor (404); `pedidosMotor` = 0 | C10, C13, E17, S03, S04 |
| 9. Percurso completo | vista **Laboratório do canal**: pedido → Joana (ferramentas MCP do D4) → vínculo → execução → impedimento → entrega → correção (D3 + solicitante) → aprovado | C08, E21 |
| 10. Encaixe para o D7 | `encaixe-sol/` (ver `ENCAIXE-D7.md`) | S01–S05 |

## Como abrir

- Prévia: `node estudio-integrado/bin/montar-previa.mjs /tmp/previa` e servir `/tmp/previa` (o servidor precisa de `.mjs` como JavaScript e `.wasm` como `application/wasm`).
  - `estudio-integrado/index.html?canal=d4&novo=1&como=func02&vista=laboratorio` → botão **Percurso completo (projeto teste)**.
  - `estudio-integrado/index.html?canal=d4&novo=1&como=func01&vista=projeto&projeto=teste&aba=joana` → conversa com protocolo DEM e aba **Joana · DEM**.
  - O banco v4 do D4 roda no PGlite desse navegador (IndexedDB, descartável; **Zerar laboratório** apaga). Uma aba abre o banco; as outras mostram “indisponível” e a fila delas espera.
- Com Postgres 16 e HTTP de verdade: `source estudio-integrado/canal-d4/bin/banco-laboratorio.sh` e `node estudio-integrado/canal-d4/bin/laboratorio.mjs /tmp/previa 8787`, abrir com `&lab=servidor`. Só 127.0.0.1.
- Sem `?canal=d4`, o Estúdio integrado é o mesmo da entrega anterior (Joana simulada).

## Testes

```
bash estudio-integrado/canal-d4/bin/rodar-testes.sh                      # C01–C13: Postgres 16 descartável do D4 + PGlite (equivalência)
node estudio-integrado/teste/tela-e2e.mjs --so E17,E18,E19,E20,E21,E22    # tela com o canal (Chrome)
node estudio-integrado/canal-d4/encaixe-sol/ensaiar-sol-v14.mjs           # encaixe na v14 do D7, numa cópia (Chromium do Playwright)
```

## O que fica com o Renato

1. Aplicar o SQL v3 do D4 e publicar a rota `estudio-joana` (função do Estúdio com o anfitrião: troca `sessoes` por `auth.getUser` + operador ativo, `rpc` pela chave de serviço no servidor, `armazem` pelo bucket privado).
2. Autorizar o acesso individual por pessoa e projeto (`autorizar_acesso`) e registrar a ciência dos anexos (`registrar_ciencia`).
3. Decidir com o D7 o merge do encaixe e ligar com `data-ligado="1"`.
4. Aprovação do commit continua manual (passkey); “aprovado” da revisão é informação.

## Compatibilidade D4 v4 @9835cf8 e SOL v14 @96ee6e3 (20/12/2026)
- B-1: a rota recebe `cadastro = criarConferenciaCadastro(rpc, chave)`. No laboratório, a chave é a passkey FICTÍCIA de teste do D4 (`CHAVE_LABORATORIO` = `CHAVE_TESTE`). A semente assina `ESTUDIO-CADASTRO/1` com ela.
- G-10: o D4 confere o `hash` do D6 sobre o texto do data URL. O D6 a5df514 usa os bytes. A ponte do D8 confere os bytes e entrega ao D4 o hash na convenção dele.
- Testes novos: C14 (chave), C15 (sem conferência = 503; linha gravada por fora = 403), C16 (entrada da função `estudio-joana` com um Supabase simulado).
- Pacote do 1º teste real: `implantacao/` (função não implantada, wrapper do HML e `ROTEIRO-1o-TESTE-REAL.md`).
