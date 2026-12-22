#!/bin/bash
# Uso (raiz do repositório): bash acionamento-d4/demonstracao/rodar.sh
source "$(dirname "$0")/../testes/base.sh"
node acionamento-d4/demonstracao/demo.mjs
node -e 'const f=require("fs"),d="acionamento-d4/demonstracao/";f.writeFileSync(d+"index.html",f.readFileSync(d+"modelo.html","utf8").replace("/*DADOS*/",()=>JSON.stringify(JSON.parse(f.readFileSync(d+"gravacao.json","utf8"))).replace(/</g,"\\u003c")))'
