# Integração D2–D8 ao Solutions Estúdio (laboratório)

Ordem ORD-20261227-91S33H88, tarefa TSK-20261227-CKDC4E. Nada foi implantado e nenhum desenvolvedor real é acionado.

## Ver
`node laboratorio/integracao-d2-d8/servir.mjs` e abrir no navegador deste computador:
- `http://127.0.0.1:8128/laboratorio/integracao-d2-d8/index.html`: o laboratório sozinho.
- `http://127.0.0.1:8128/previa-estudio.html?demo=1`: o Estúdio em demonstração, com o item "Laboratório D2–D8" no menu.

A segunda é o `index.html` do Estúdio mais uma linha, montado na hora. **O `index.html` do repositório não foi alterado.**
Abrir o arquivo com dois cliques não funciona: precisa do servidor.

## O que é real e o que é simulado
| Real (arquivos do Estúdio, sem alteração) | Simulado (em memória, some ao recarregar) |
|---|---|
| Conferência da ordem: `custodia/ordens-core.mjs` | A Central, os canais e os sete desenvolvedores |
| Quadro "Acompanhamento D1–D8" | As chaves e a autorização, geradas a cada abertura |
| Leitura de `custodia/chaves-ordens.json` (só para a tabela "O que falta") | O trabalho e a linha ENTREGA (repositório `laboratorio/simulado`, commit só de zeros) |

## Regras cobertas
- A ordem é assinada e conferida duas vezes: pela Central e pelo desenvolvedor.
- Cada desenvolvedor assina as próprias fases; um não grava pelo outro.
- As fases seguem a sequência, na mesma sessão, com uma ordem em curso por desenvolvedor.
- Conclusão de `executar` exige a linha ENTREGA; impedimento exige motivo.
- Com o canal desligado, a ordem fica pendente.

Os tipos de ordem de D4 a D8 são **proposta** desta entrega, tirada do papel de cada um no quadro. O tipo `parar` ficou de fora.

## O que falta para valer de verdade (não feito aqui)
1. **Renato:** autorizar D4 a D8 na delegação da Joana (`custodia/chaves-ordens.json`, com a passkey) e confirmar os tipos de cada um. D2 e D3 já estão nela.
2. **Janela:** `JANELA_AGENTES`, em `custodia/ordens-core.mjs`, só aceita D1, D2 e D3.
3. **Cada desenvolvedor:** um canal de acionamento e chaves próprias. Este laboratório não verificou o estado atual dos canais reais.
4. **MCP da Joana:** `ordem_emitir` só oferece D1, D2 e D3 na versão que está no repositório.

## Testar
- `node --test laboratorio/integracao-d2-d8/teste/nucleo.test.mjs`
- `node --test laboratorio/integracao-d2-d8/teste/navegador.test.mjs` (precisa do Playwright com Chromium)

Resultado em `saidas/testes.txt`. Para desfazer, apagar esta pasta: nada fora dela depende daqui.
