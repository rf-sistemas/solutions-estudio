# Demanda 20: conferência antes da publicação (pedido da Joana, 20/12/2026)

Alvo: `a1b72c5` (ramo `claude/d7-paineis-estudio`). Não houve merge nem publicação.

## 1. Comparação com o main vigente e com a SOL v10 do D1

| Referência | Commit | Situação |
|---|---|---|
| main vigente | `a32662d` (SOL v9) | É a base exata do ramo (`merge-base` = `a32662d`). O main não mudou desde então. |
| SOL v10 do D1 | `ec0bc55` (`entrega/k4k2a3-f2`) | Preparada e não publicada. Base `1e4005f`. Mexe em 70 arquivos (index.html, pts-hml, SQL v4–v5.10, Motor). |
| Demanda 20 | `a1b72c5` | Em relação ao main: 9 arquivos, +1786/−5. No index.html entram só +3 linhas e a identificação. |

- **a1b72c5 × main:** fusão direta, sem conflito. Nenhum arquivo é apagado (`--diff-filter=D` vazio).
- **a1b72c5 × ec0bc55:** só 2 conflitos, e os dois são de identificação: `rf-data`/`SISTEMA` no index.html e o PS-17 em `testes/conta`. Nenhum conflito de funcionalidade.
- **Ensaio da fusão** (worktree descartável, nada enviado): resolvido como SOL v11.
  - Painéis: 13 de 14 aprovados. O único que falhou foi o P-14, porque ele confere o número 10; na v11 ele passa a conferir 11.
  - Conta: 29 de 29 aprovados.
  - O fluxo SOL do D1 funciona com os painéis: pedido → tarefa PTS na prévia, divisória arrastando e nenhum erro na página.

## 2. Nenhuma funcionalidade perdida

- As 5 linhas removidas do index.html são só identificação: `rf-versao`, `rf-data` e a linha `SISTEMA`. O resto é acréscimo.
- O componente não recria nós do Estúdio (teste P-08). Sem as 3 linhas, não sobra nada dele (teste P-14).
- Os botões que já existiam continuam iguais: ☰ (no computador), "Desenvolvimento", ✕ da prévia, Configurações › Menu lateral e Painel de desenvolvimento (`sol_recolhido`, `sol_semdev`).
- Única mudança de comportamento, aprovada na prévia: entre 761 e 1280 px, a prévia fica ao lado da conversa, e não mais por cima. Entre 761 e 1024 px, o ☰ alterna entre menu completo e ícones, em vez de abrir a gaveta.

## 3. Numeração correta

O número **v10 já pertence à SOL v10 do D1** (ec0bc55, 18/12/2026, preparada e não publicada). Na série inteira, duas telas diferentes não podem ter o mesmo número. Por isso:

- **Recomendado:** a Demanda 20 sai como **SOL v11**. Com isso, `a1b72c5` precisa de um ajuste de identificação (rf-versao 11, `SISTEMA.versao` 11, PS-17 e P-14), e nada mais.
  - Se a v10 do D1 for publicada antes: a v11 vem por cima dela. O ensaio já comprovou a fusão.
  - Se a Demanda 20 for publicada antes: ela continua sendo v11, e a v10 do D1 precisa ser renumerada para v12 quando entrar. Uma alternativa é publicar as duas juntas como v11, com conteúdo combinado.
- O ajuste NÃO foi feito agora, porque a ordem de publicação é decisão do Renato.

## 4. Compatibilidade com a prévia aprovada do D6 (sem incorporar)

D6 = `4820b1a` (`claude/d6-aprovacao-visual`, só a pasta `aprovacao-visual/`). Fusão com a1b72c5 sem conflito.
Ensaio: o protótipo do D6 (`?embutido=1`) foi aberto num iframe dentro do painel Prévia, a 1400 px com mouse e a 1280 px com toque. Resultado:

- O iframe carregou 1 vez e NÃO recarregou ao arrastar, maximizar e voltar.
- O D6 recebeu os redimensionamentos e avisou `redimensionou` (14 a 16 vezes), sem nenhum erro.
- Durante o arraste o iframe não rouba o ponteiro (`body.ep-arrastando iframe{pointer-events:none}`).
- **Ponto de atenção:** o D6 recomenda painel de no mínimo 360×300. A prévia do D7 aceita até 300 px de largura, o que dá 273 px úteis para o iframe. Quando o D6 for integrado, basta subir `MIN.dev` para 390 (uma constante).
- As pendências do D6 para o D7 (origem fixa no `postMessage` e pessoa autenticada) ficam para a integração do D6. Elas não fazem parte desta entrega.

## 5. Para a autorização final do Renato

1. Escolher a ordem de publicação e confirmar a numeração (recomendado: Demanda 20 = SOL v11).
2. Depois disso, o D7 ajusta a identificação no ramo e apresenta o pedido de merge. Publicar continua sendo decisão do Renato.
