# Pacote para auditoria independente · Demanda nº 20, etapa 7 (produtividade)

D6 · 20/12/2026 · repositório `rf-sistemas/solutions-estudio`, ramo **`claude/d6-produtividade`** (prévia aprovada em `8066033`;
pacote definitivo no commit seguinte). Sem merge, publicação, ativação ou despesas até autorização da coordenação.

## 1. Escopo

| Pedido da coordenação | Onde está |
|---|---|
| 1 Ponte de integração | `integracao/d6-no-estudio.js` (`data-produtividade="1"` → `?embutido=1&produtividade=1`); carregador em `prototipo/index.html`; modo Estúdio em `produtividade/produtividade-marcacao.js` |
| 2 Patch mínimo para o D7 | `integracao/sol-v14-produtividade.patch` (base SOL v14 `3525978`; `index.html` 1 linha trocada) |
| 3 Guia de utilização | `produtividade/GUIA-PRODUTIVIDADE.md` |
| 4 Procedimento de reversão | `INTEGRACAO.md` §13 (aparelho, flag, `git apply -R`) |
| 5 Testes completos de regressão | `integracao/ensaiar-sol-v14-produtividade.sh` → `saidas/saida-ensaio-sol-v14-produtividade.txt` |
| 6 Preparação do teste físico P-06 | `PENDENCIAS.md` P-06 (13 passos e calibragem) |
| Proposta IA própria (só documento) | `produtividade/PROPOSTA-IA-AUDIO.md` |

Fora do escopo (não tocado): painéis, navegação geral, canal, fila, `conta.js`, `sw.js`, `ia/`, D4, D8, captura, ditado, comparação (etapa 5), anexos (etapa 6).

## 2. Bases conferidas

| Ref | Commit | Observação |
|---|---|---|
| `main` (SOL em uso) | `9619f73` (v13) | não tem as etapas 5 e 6 |
| `claude/d7-sol-v14` (D7, só leitura) | `3525978` (v14) | integrou etapas 5 (`ee38cdb`) e 6 (`a5df514`); **base do patch** |
| Etapa 6 do D6 | `a5df514` | origem do ramo |

## 3. Arquivos e SHA-256

| Arquivo (em `aprovacao-visual/`) | SHA-256 |
|---|---|
| `integracao/sol-v14-produtividade.patch` | `8c1f8bd28ca32465b025b83c85855bf2bc5445dd853e2c9b407bf9b2d2a4495a` |
| `produtividade/produtividade-core.js` | `2d1e159f21748f13b3e74c6f0fd65afbf2ff501240c9bd9fd042d0411228361f` |
| `produtividade/produtividade-marcacao.js` | `c7fb145a511d55fb22411f9bbf5c9ce79424ff6cd16f38844f73cbaf80446b74` |
| `prototipo/aprovacao-core.js` | `3cfb2b06441e4316778b86ad92c74d4162d0768f23e3bbdbd81a2f24d0bbacf2` |
| `integracao/d6-no-estudio.js` | `0968371c0b12395f7cafb5a5dacf88b0d73198757739a57abeaa64bc245c2f71` |
| `integracao/ensaiar-sol-v14-produtividade.sh` | `6aaa396952de0a76002de87ebe02b31b5267485f75dd19e65a00847c062c47e8` |
| `teste/produtividade.test.cjs` | `8dd60a7e03b154b1b700b328fe9a404966f7820260d943951a0f76701b691d42` |
| `teste/produtividade-e2e.mjs` | `f265ee8cf005076bd7a6d95c8822af92ecdd091c2a7bce8ef04b2f052e4494c0` |
| `teste/produtividade-sol.test.mjs` | `dc8a15adf3284ebab7b886390ffd1a141fd5687a5f46b7f23a78f35c6e4bedf1` |
| `teste/mutacoes.sh` | `547e28aea47c7e15466df9f3ef4659a47c6eb96624f56673c500a9ebd20578be` |

Todos os arquivos do pacote: `SHA256SUMS` (`sha256sum -c SHA256SUMS` dentro de `aprovacao-visual/`).
Os 4 arquivos de código do patch, aplicados na v14, ficam iguais byte a byte aos do ramo (conferido com `cmp`).

## 4. Como reproduzir

```
git fetch origin claude/d6-produtividade claude/d7-sol-v14
git checkout claude/d6-produtividade
cd aprovacao-visual && sha256sum -c SHA256SUMS --quiet && cd ..
bash aprovacao-visual/integracao/ensaiar-sol-v14-produtividade.sh origin/claude/d7-sol-v14
```

Requisitos: Node 22, python3, Chrome (`/usr/bin/google-chrome` ou `CHROME=`), Playwright (`PLAYWRIGHT=`), supabase-js 2.120.0 (`SDK_JS=`) para a
suíte de conta do D7. O Supabase é simulado por interceptação; nada sai da máquina.

## 5. Resultado obtido (20/12/2026)

| Suíte | Resultado |
|---|---|
| D7 v14: v14 · parecer D5 · painéis · integração visual · conta | 10 · 8 · 14 · 7 · 29 aprovados |
| D7 modos | 9 aprovados + M-08 (medidas OK; a trava “arquivos do D6 fora do combinado” acusa só os 2 arquivos do patch, esperado) |
| D6 núcleos: aprovação · captura · integração · ditado · comparação · anexos · produtividade | 24 · 19 · 8 · 12 · 21 · 12 · 9 |
| D6 navegador: tela · captura · ditado · comparação · anexos · produtividade | 27 · 22 · 12 · 14 · 6 · 12 |
| D6 produtividade dentro do Estúdio v14 (S01–S06) | 6/6 |
| Mutações (M01–M100) | 100/100 pegas |
| Reversão `git apply -R` | cópia volta byte a byte (git status limpo) |

## 6. Pontos para o auditor conferir

- **Sem dados fictícios no modo Estúdio:** S01/S02 (regex do próprio D7 `FICTICIOS`), relatório com `demonstracao: false`.
- **Privacidade:** atalhos em `sol-d6-estudio-atalhos-v1:<pessoa>` (apagados no Sair pelo padrão `/^sol-d6-/` do D7); nada gravado depois de Sair (S03).
- **Anotação presa à marcação e à versão:** Q06–Q08, M93–M100; entra na cadeia de hashes (`anotou_marcacao`).
- **Relatório:** HTML sem script, texto escapado, imagens/áudio só como data URL validado, cor só `#hex`, `publicacao_autorizada: false` (Q09, M90–M92).
- **Palma e gestos:** regras puras em `produtividade-core.js` (Q02–Q03, M81–M86); no navegador, P07–P08.
- **Compatibilidade:** revisões gravadas antes abrem sem `anotacoes` (Q08); sem a flag nada muda (P00, S06).

## 7. Limites conhecidos

- Toque, caneta e pairar foram simulados (CDP/Playwright). Calibragem real: P-06.
- Áudio depende do microfone do navegador; na prévia privada (artifact) o microfone é bloqueado pelo próprio ambiente.
- O patch vale para a v14 `3525978`. Se o D7 mudar `index.html` ou `prototipo/index.html` antes de integrar, o ensaio acusa e o D6 refaz o delta.
