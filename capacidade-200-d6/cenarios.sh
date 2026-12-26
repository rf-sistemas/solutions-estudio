#!/bin/bash
# gera a lista de cenários (um JSON por linha)
s() { for k in ${S:-1 2 3}; do echo "{\"nome\":\"$1-s$k\",\"semente\":$k,$2}"; done; }
d() { echo "\"devs\":{\"D1\":$1,\"D2\":$1}"; }
OITO() { echo "\"devs\":{\"D1\":$1,\"D2\":$1,\"D3\":$1,\"D4\":$1,\"D5\":$1,\"D6\":$1,\"D7\":$1,\"D8\":$1}"; }
F='"pQueda":0.05,"pSemInicio":0.02,"pFogo5xx":0.02'
s A-hoje "$(d 1),\"limites\":\"hoje\""
s B1-uma-sessao "$(d 1)"; s B2-duas "$(d 2)"; s B3-tres "$(d 3)"; s B4-quatro "$(d 4)"
s C3-expediente "$(d 3),\"chegada\":\"expediente\""; s C4-expediente "$(d 4),\"chegada\":\"expediente\""; s C5-expediente "$(d 5),\"chegada\":\"expediente\""
s D1-tarefa-metade "$(d 1),\"fator\":0.5"; s D2-tarefa-metade "$(d 2),\"fator\":0.5"
s E3-sem-ritmo "$(d 3),\"ritmo\":false"
s F3-falhas-sem-vigia "$(d 3),$F"; s F3-falhas-com-vigia "$(d 3),$F,\"vigia\":true"; s F4-falhas-com-vigia "$(d 4),$F,\"vigia\":true"
s G3-pane-2h "$(d 3),\"vigia\":true,\"pane\":[10,12]"; s G4-pane-2h "$(d 4),\"vigia\":true,\"pane\":[10,12]"
s H3-mesma-tarefa-livre "$(d 3),\"pComum\":0.5"; s H3-mesma-tarefa-trava "$(d 3),\"pComum\":0.5,\"travaTarefa\":true"; s B3-trava "$(d 3),\"travaTarefa\":true"
S=1; s I-oito-devs "$(OITO 3)"; s I-oito-devs-expediente "$(OITO 4),\"chegada\":\"expediente\""
