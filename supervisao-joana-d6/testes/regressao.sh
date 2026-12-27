#!/bin/bash
# As suítes ORIGINAIS do D1 (missão, retorno, achados, correção) e do D2, sem alteração, antes e depois de instalar a supervisão (desligada, como nasce) e de encaixar a função. O resultado tem de ser o mesmo, teste a teste.
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e; bash "$AQS/regredir.sh"
