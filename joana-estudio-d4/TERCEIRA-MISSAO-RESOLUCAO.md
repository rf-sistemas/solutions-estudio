# Demanda nº 20 · 3ª missão (D4) — resposta ao parecer D3 0281c11 sobre 49e7e84

Parecer: `rf-sistemas/solutions-tests`, ramo `claude/project-thread-wintq1`, `homologacao/od016/canal-joana-d4-49e7e84-20261220/`.
Só o **delta** sobre 49e7e84. Nenhum arquivo de outro agente alterado (o núcleo `custodia/ordens-core.mjs` e a chave
`custodia/renato-passkey.json` da main são **usados**, não copiados nem alterados). Sem implantação, alteração real, credencial, ativação,
merge ou despesa. Dados fictícios.

## 0. SOL v12 do D7 (item 9), conferida ANTES de adaptar

- `main` = **96b1317** (merge do PR #7, `claude/d7-integracao-visual`, commits 0ed3cf2 e 319943f): integração visual do D6, `manifest.webmanifest`,
  `sw.js` (share_target), painéis com mínimo de 388 px.
- `supabase/functions/estudio-motor/index.ts` em 96b1317 = 418354e = **59075ff (o implantado no HML, versão 8)**, byte a byte. Logo a guarda
  preparada sobre a versão implantada vale também para a SOL v11 e a v12, sem adaptação.
- `sw.js` só intercepta `POST …/compartilhar`; não toca `/estudio/v1/*` nem o `estudio-motor`. Nenhum conflito com a rota do canal.
- Na SOL v12 "Automático" continua indo ao `estudio-motor`: com a guarda, a conversa direta da tela recebe 428 (Motor bloqueado) até o
  D8 trocar "Automático" pelo canal Joana (`escolherCanal`) — é o comportamento pedido (Motor fora), não um defeito.
- `window.SOL_VISUAL.pessoa` (D7) usa o login; o canal também (solicitante sempre do login). Compatível.

## 1. Achados

| Achado | O que mudou | Onde | Prova |
|---|---|---|---|
| **I-1** Motor ativo no HML | Commit implantável: `implantacao/estudio-motor/index.ts` = implantado 59075ff + **6 linhas** (nenhuma removida), importando a guarda do próprio commit; wrapper no formato da versão 8 (`pacote-1a-utilizacao/wrapper-estudio-motor-hml.ts`). Alternativa (b) — retirar a chave do cofre E do ambiente — no passo 0b do roteiro. | `implantacao/estudio-motor/`, `pacote-1a-utilizacao/` | `conferir.sh` (59075ff, 418354e, 96b1317 → idêntico); G02 |
| **I-2** projeto `teste` ausente | SQL opcional, decisão do Renato | `pacote-1a-utilizacao/01-projeto-teste.sql` | executado no laboratório |
| **I-3 / M-3** qualquer login em qualquer projeto | Cadastro **individual** `estudio_joana.acessos(projeto, pessoa, papel)` (só o Renato: `autorizar_acesso`/`revogar_acesso`). **Sem cadastro = 403** em toda operação do solicitante (criar, enviar anexo, conversar, ler, listar). Com `public.projeto_membros`, vale também o papel de lá (o mais restritivo). | `sql/d4_joana_estudio.sql` (`_membro`) | T01; sonda S20-3 agora **falha** (demo-cliente 403) |
| **I-4** SQL e bucket | SQL v3 + bucket privado exclusivo `estudio-joana` (sem política; não reaproveita `estudio-anexos`) | `sql/`, `pacote-1a-utilizacao/03-bucket-privado.sql` | executado no laboratório |
| **I-5** autorização nominal | Roteiro com SHA do SQL e do commit; patch do MCP **fora** da 1ª vez | `pacote-1a-utilizacao/ROTEIRO.md` | — |
| **M-1** situação | Papel da ordem decide: **executar** só vira `entrega` com `ENTREGA: repo= ramo= commit=<40>` (VINCULO/1.1, R-V1; campo a mais não vale); **revisar/auditar** = `revisao` (`em_revisao`, não volta a `em_execucao`); `PARECER: CORRIGIR …` = `correcao_solicitada`; `PARECER: APROVADO …` = `aprovado`. Informar/parar/credencial/controle fora da conversa. Legado `[D3] PARECER/1` mantido. | `_sincronizar` passo 3, `_situacao` | T02; S20-1 agora **falha** (`correcao_solicitada`) |
| **M-2** privacidade | O solicitante recebe **texto padronizado** (lista fechada) nos fatos do Maestro e da revisão, `por: "equipe"`; o integral fica só para a Joana | `_texto_solicitante`, `_para_tela(e, integral)` | T03 (isca com URL, `sk-ant`, `/home/user`, `rtn_` não aparece); S20-2 **falha** |
| **M-4** autorização do Motor | `passkey_conferida` não vale mais. `autorizar_motor` exige a **assinatura WebAuthn** e confere que o desafio é o SHA-256 do corpo; guarda a assinatura. A **guarda** confere a assinatura com a **chave pública fixada do Renato** (= `custodia/renato-passkey.json` @96b1317) pelo núcleo único `custodia/ordens-core.mjs` (`conferirPasskey`), e consome a MESMA autorização (`consumir_motor` com `autorizacao`). Quem tem `service_role` grava linha, mas não fabrica assinatura: a guarda recusa e não consome. Banco fora do contrato `estudio_joana/3` = 503. | `motor/guarda-motor.ts`, SQL | G01, T05, T08; S20-5 **falha** |
| **B-1** anexo por conteúdo | Caminho por **dono**: `estudio-joana/<projeto>/<pessoa>/<sha256>`; a rota só aceita anexo que esteja no caminho de quem envia; `anexo` devolve o caminho do dono do pedido | `rota/estudio-joana.ts`, SQL `anexo` | T04, R03/R04; S20-4 **falha** (o caminho é o do Bruno, sem o arquivo da Ana) |
| **B-2** guarda gasta uso sem trabalho | Duas etapas: `conferirMotor` (não consome) antes das chaves; `consumirMotor` depois das chaves e do 409, logo antes de criar o pedido | `motor/guarda-motor.ts`, `implantacao/estudio-motor/index.ts` | G01, G02 (ordem no código), T06 |
| **B-3** dados a provedores externos | **Proposta implementada como trava:** conteúdo de anexo só vai à Joana com **ciência registrada do Renato por projeto** (`registrar_ciencia`/`revogar_ciencia`); sem ela, 412 e só metadados. Ditado do D6: manter desligado (decisão do D6/Renato). Textos do pedido vão à Joana por desenho (é o canal). | SQL `anexo`, `04-cadastro-e-ciencia.sql` | T07 |
| **B-4** volta mantém linhas | Por desenho; exportar a cadeia antes (roteiro §3) | `07-volta-completa.sql` | — |

Retentativa do Motor: com a guarda v3, repetir o mesmo `uso` **depois** de gasto o último uso é recusado (403) — antes passava como
"repetido" e podia disparar trabalho pago de novo. Retentativa com usos ainda disponíveis não consome de novo (N01).

## 2. Ordem de implantação (item 8)

Ver `pacote-1a-utilizacao/ROTEIRO.md` §2. Em resumo: (0b opcional: retirar a chave) → SQL (inerte) → bucket → cadastro → guarda (fumaça
428/403/`sol` 403, nada consumido) → rota/tela (D8) → teste. Guarda sem SQL = 503 (falha fechada, nunca gasto); SQL sem guarda = inerte.
A guarda só atua em `pedido`; `abrir`, `aprovar`, `custo` seguem iguais. Reverter o wrapper para 59075ff reabre o Motor: só com a chave retirada.

## 3. Testes

- `rodar.sh`: rodada 1 (base 51e61a1) **78/78**; rodada 2 (v16 5e13325 com gatilho) **50/50**; rodada 3 (sem gatilho) **50/50** = **178/178**.
- Sondas do D3 (`d20.test.mjs` @0281c11, sem alteração) sobre a v3 em `d4v16sem`: S20-1..S20-5 **falham** (= achados corrigidos), S20-6 (controle) passa.
- Mutações: **79/79 mortas** (66 anteriores + 13 novas da 3ª missão: S43–S51 e J25–J28; S09, S10 e S18 reescritas para a v3), `evidencias/saida-mutacoes.txt`.
- Pacote: `bash joana-estudio-d4/pacote-1a-utilizacao/conferir-pacote.sh` (MANIFESTO, implantável = 59075ff + guarda, núcleo e chave = custódia).

## 4. O que continua dependendo de outros

D8: hospedar a rota (recomendado também exigir `operadores` no anfitrião) e ligar a tela. D3: conferir o commit e cada passo.
Renato: decisões nominais (0b, projeto `teste`, cadastro, ciência, implantação). Tela de assinatura da autorização do Motor: não existe
(Motor fica bloqueado; seguro). Patch do MCP (5e13325): fora da 1ª vez.
