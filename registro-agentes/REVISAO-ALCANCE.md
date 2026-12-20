# Revisão das ampliações de alcance (DEV102 etapa 2, entrega 2, item 5)

O comparador da entrega 1 apontou uma ampliação (`registro_amplia`): o registro dava ao D3 o `maestro-canal`, que o roteamento do D1 não lista. A revisão também conferiu as outras permissões de escrita do registro contra o que cada agente faz de fato. **Nenhuma permissão real mudou**: o registro só descreve, e a correção é de classificação.

| # | Agente | Achado | Decisão | Efeito |
|---|---|---|---|---|
| R-1 | D3 | `rf-sistemas/maestro-canal` no `alcance`. A rotina grava envelopes nele (ramo `claude/d3-rotina-202612191518`), mas o trabalho do D3 acontece no `solutions-tests`. | Fica como `uso: canal`, preso ao canal `mcanal-v2`, sem escrita de trabalho. Sai do `ALCANCE` do roteamento, que só fala de onde o trabalho acontece. Quando o canal/v2 for desativado de vez (T4 do canal direto), o `maestro-canal` sai do alcance do D3 com um evento `alcance`. | O comparador passa a dar `igual` nas três linhas do roteamento. Teste E2-14, contraprova C27 e C28. |
| R-2 | D1 | Escrita em `claude/d1-*` além de `entrega/ord-*`. As instruções fixas da rotina (`docs/acionamento/dev1-rotina.md`) mandam a rotina trabalhar só em `entrega/<ordem>`. Os ramos `claude/d1-*` vêm das sessões interativas do D1. | Mantido como está, porque descreve o que existe hoje. **Pendente de decisão**: separar a permissão por identidade (rotina só `entrega/ord-*`; sessão interativa `claude/d1-*`). Isso pede o campo de alcance por identidade. **Entrega 3: proposta pronta** em `PROPOSTA-D1-IDENTIDADES.md`. | Nenhum agora. |
| R-3 | D1 | `ponte-agentes` como ramo de canal. É ramo compartilhado entre agentes. | Mantido, preso ao canal `ponte-v2` (`canal_id`). O ramo continua protegido contra escrita de trabalho. | Nenhum. |
| R-4 | D7 | `claude/d7-*` no `solutions-estudio`. | Prova registrada: push do ramo `claude/d7-registro-agentes` (b21cf3c). O D7 continua proposto e bloqueado. | Nenhum. |
| R-5 | D2, D5 | Sem alcance. **Entrega 3: o D5 ganhou alcance observado** (`claude/d5-*` no solutions-tests, prova 204d412; leitura do solutions-estudio). O D2 segue vazio. | Continua vazio para o D2: nenhuma prova. Repositório fora da lista é tratado como **desconhecido** e nunca como permitido. | Nenhum. |

Regra nova que impede a repetição: repositório de canal (`uso: canal`) não tem escrita de trabalho e precisa apontar para um canal cadastrado. O `ALCANCE` gerado só inclui `uso: trabalho` com prova.
