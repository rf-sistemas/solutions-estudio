# OD 014 — SOL v4 implantado (13/12/2026, Desenvolvedor 1)

Autorização: Renato, 13/12/2026 10:38. Itens autorizados: tabela de anexos, tabela de classificação das aprovações, projeto SOL, função estudio-painel e publicação do SOL v4.

## Backup prévio
- Schema `estudio_bkp_od014` (sem acesso de anon/authenticated). Contém uma cópia de `projetos`, a lista de baldes e a tabela `meta`.
- `meta` de 13:39 UTC:
  - pts_hml: 46 funções, md5 1a16b4eb…02ca
  - decisões: 30, sendo 28 abertas
  - eventos: 375 · pedidos: 1 · mensagens: 14
- Volta: `supabase/procedimentos/od014_volta_v4.sql` desfaz o banco; `git revert` volta a interface para o SOL v3 (2fb22da).

## Implantação
- Migração `estudio_v4_od014`, aditiva, somente no schema public do Estúdio. Antes, testada localmente: 9/9 e aplicável duas vezes sem erro.
- Função `estudio-painel` v1 (ezbr 779affcd…f7bd).
  - Faz o próprio login de operador, no mesmo padrão das demais funções do Estúdio.
  - Aceita só a origem rf-sistemas.github.io.
- Publicação: main 2fb22da → 5b811be. A página publicada tem md5 4577fc70…fa63, idêntico ao index.html do commit.

## Validação real (após a publicação)

| # | Verificação | Resultado |
|---|---|---|
| V1 | funções do motor pts_hml × backup | idênticas (md5 1a16b4eb…) |
| V2–V3 | decisões / eventos / pedidos / mensagens | 30 (28 abertas) / 375 / 1 / 14 — iguais ao backup |
| V4 | projetos existentes | 1 de 1 preservado sem alteração |
| V5 | projeto SOL | Solutions Estúdio SOL v4 |
| V6 | classificação inicial | 29 teste técnico / 1 Renato (decisão 30) |
| V7 | balde estudio-anexos | privado |
| A1 | visitante sem login lê classificação | bloqueado |
| A2 | logado que não é operador | vê 0 |
| A3 | operador | vê 30 classificações, projetos sol e mr |
| A4 | gravação direta pelo navegador | bloqueada (só pela função) |
| A5 | apagar/alterar classificação | recusado (somente-acréscimo) |
| H1 | GET estudio-painel | 200, "estudio-painel v1" |
| H2–H3 | gravar sem login / com token falso | 401 / 401 |
| H4–H5 | CORS do site oficial / de site estranho | liberado / sem permissão |
| H6–H7 | pts-hml /saude / painel sem login | 200 v2.4 / 401 |
| H8 | site publicado | rf-versao 4, rf-data 2026-12-13, 12 áreas presentes |

Funções sem alteração (ezbr conferido):
- estudio-motor v3: 2e52bfc3…9839
- pts-hml v9: bc74f6aa…c331
- mcp-estudio v3
- pts-revisor-auto v2
- pts-agente-teste v5

Telas:
- 13 telas em computador (1600×900), tablet (1024×1366) e celular (390×844), sem erro de console.
- Os cartões de aprovação no celular ficam empilhados: título, depois a situação, depois os botões em linha cheia.
- O ambiente de trabalho não abre github.io em navegador (bloqueio de rede da sessão). Por isso as imagens foram tiradas do arquivo idêntico ao publicado, conforme o md5 acima.

## Pendente
- Primeiro uso com o login do Renato no site, para conferir os dados reais nas telas.
- Integrações da Joana e da IA Própria na conversa: com o D2, dentro da OD 014.
- Nenhum custo novo.
