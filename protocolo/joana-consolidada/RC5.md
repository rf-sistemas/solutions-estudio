# Joana RC5: RC4 + correção U17 da main

D1, 22/12/2026. Ramo `claude/d1-joana-rc5` = RC4 `7340534` + main `ca90787` (U17). A RC4 continua preservada no ramo `claude/d1-joana-rc4`.

Sem merge na main, sem publicação, sem despesa. O Supabase não foi alterado e a pts-hml não é publicada. Não entrou nada em andamento do D4, do D6 ou do D8.

## O que a consolidação fez

- **Merge sem conflito.** A RC4 e a U17 não têm nenhum arquivo em comum.
- **RC4 preservada inteira:** os 14 arquivos de `SHA256SUMS-RC4` conferem byte a byte (CS-01).
- **U17 preservada inteira:** os 9 arquivos da U17 são idênticos aos da main `ca90787` (CS-02):
  - `aprovacao-visual/prototipo/index.html`
  - `aprovacao-visual/SHA256SUMS`
  - `aprovacao-visual/precisao/{integracao,saidas,teste}`
  - `testes/u17/`
- **Nada a mais entrou** (CS-03). A prova contrária, com a RC3 no lugar da RC4, faz o teste falhar.
- **Interpretação de imagens desligada:**
  - os módulos de leitura e interpretação do D6 não estão no ramo;
  - `?precisao=2` não carrega nada;
  - a tela da Joana não carrega leitura (D-01 a D-04 da U17 e CS-05).
- **Imagens na Joana:** a Joana integral continua sem ver imagem enquanto não houver ciência assinada. O roteiro físico **não** pede para assinar a ciência.

## Testes dos efeitos da consolidação (`evidencias-rc5/`)

| Teste | Resultado |
|---|---|
| `testes/joana/rc5-consolidacao.test.mjs` (CS-01 a CS-05) | **5/5**; contraprova com a RC3: CS-01 e CS-03 falham |
| U17, imagem certa (`aprovacao-visual/precisao/teste/imagem-certa.mjs`) | **7/7** |
| U17, interpretação desligada (`testes/u17/interpretacao-desligada.test.mjs`) | **4/4** |
| `aprovacao-visual/SHA256SUMS` · `SHA256SUMS-RC4` | **149/149 · 14/14** |
| D6, comunicação (área da U17) | **3× 57/57** |
| Tela da Joana: histórico e caixa · nova conversa · conversa limpa · prévia · D5 integrado | **28 · 4 · 6 · 7 · 2** |
| Ida e volta no canal v4 (J-00 incluído) | **21/21** |
| PTS (PTS-01 a PTS-04, com a main `ca90787`) | **4/4** |

**Reaproveitado da RC4** (`evidencias-rc4/`): D5, D8, ponta a ponta com a função v1.5 e adaptador. Os arquivos que esses testes usam são os mesmos da RC4 (CS-01). Do mesmo modo, a suíte do D4 e a prova da PTS vêm da RC3 (`evidencias-rc3/`).

## PTS v2.14

- `supabase/` é igual à da main.
- **NÃO publicar a pts-hml desta árvore**, porque a pasta é a v2.2. A v2.13/v2.14 segue pela implantação própria.

## Instalação (só com autorização do Renato)

Mesma ordem da RC4:
1. Banco D4
2. Banco D1
3. Função
4. Rota
5. Tela, com os 7 arquivos da tela listados em `SHA256SUMS-RC5`

A U17 já está na main. Se a tela for publicada a partir deste ramo, ela vai junto, sem mudança.

Acesso e teste físico: `ROTEIRO-GALAXY-S9-RC5.md`. Reversão: `REVERSAO.md`, seção RC5.
