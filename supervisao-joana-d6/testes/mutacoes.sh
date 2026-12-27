#!/bin/bash
# defeitos plantados no banco e na função: cada um tem de ser pego pelo caso indicado. SO=<filtro> planta só alguns
source "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/base.sh"; set +e; bash "$AQS/mutar.sh"
