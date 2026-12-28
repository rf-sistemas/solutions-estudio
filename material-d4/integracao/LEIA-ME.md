# MATERIAL/1 do D4 sobre a main pós-D2: compatibilidade

ORD-20261228-JVP0LE21 · TSK-20261227-AZSFZ5. **Só laboratório: nada instalado, ligado, publicado ou mesclado. O HML não foi lido nem tocado.**
Base: `main` 90031dc. Pacote: 2685da9f0f6a62cbc4806633b68fe7a0ee2dd905.

## Resultado
O pacote do D4 instala, funciona e sai sobre a base pós-D2 **sem mudar nenhum byte dele** (21 de 21 hashes de `../SHA256SUMS` conferem). O instalador já aceitava as funções do D2. A integração acrescentou esta pasta e uma linha nas rotinas do D1 e do D2.

| Pergunta | Resposta | Prova |
|---|---|---|
| Desligado muda algo? | Não. Ordens, textos, ciclo, disparos e avisos iguais aos do banco sem o pacote, com o D1 e com o D2 | PI-03 |
| `avisar` barra? | Não. A ordem sai e diz o que falta | PI-04, MT-12 |
| `exigir` com material incompleto? | Nenhuma ordem, nenhuma sessão, motivo gravado | PI-05, MT-02, MT-04 a 06, MT-18 |
| E quando completa? | Sai uma ordem com um disparo, mesmo com material repetido e chamadas simultâneas | PI-05, MT-02, MT-07 |
| As guardas de antes continuam? | Sim: veto do titular, dispensa só do titular, reabertura conferida | MT-08, MT-10, MT-11 |
| Ligar ou desligar o D2 afeta o material? | Não | PI-02 |
| As voltas devolvem o banco? | Sim, nesta ordem: material, depois D2 | PI-02, MT-14 |
| Convive com a classificação 7N61AYDE? | Sim, em qualquer ordem de instalação | PI-07 |

## O que precisou de ajuste
1. **O conferidor do D2 passa a dizer 13 em vez de 15** depois do MATERIAL/1, porque o pacote acrescenta texto a duas funções do D2. Parece defeito e não é. Use `conferir.sql` desta pasta: ele desconta o encaixe, diz 15 se o D2 está intacto e nomeia a função que alguém alterou.
2. **A volta do D2 para se o material estiver instalado**, com "não é a deste delta", sem dizer o motivo. Nada é mudado. Tire o material antes.
3. **Rotinas do D1 e do D2:** o texto do D4 manda montar o material também quando a ordem só traz `PARECER DE REFERÊNCIA:`. Essa linha já existe hoje em toda correção. Com a conferência desligada o parecer não está nas notas, a ferramenta responde `ok: false`, e a regra não dizia o que fazer. Acrescentada uma linha: sem `MATERIAL:`, isso não é impedimento.

## Rodar
```
git fetch --unshallow origin '+refs/heads/*:refs/remotes/origin/*'   # só em clone raso
bash material-d4/integracao/rodar.sh       # 33 testes, cerca de 1 min
bash material-d4/integracao/mutacoes.sh    # 7 defeitos plantados na junção
```
Node 22.15+ e PostgreSQL 16; sem rede e sem repositório privado. Saídas em `evidencias/`.
- 25 testes são os do D4, sem alteração: 19 `MT` e 6 `FT`. Foram repetidos porque a base mudou.
- 8 são novos (`PI-01` a `PI-08`). Defeitos plantados: 7 de 7 pegos.
- Reaproveitados do D4, sem repetir: 36 de 36 defeitos plantados, regressão do D1 (80 ok e 5 falhas antigas, iguais antes e depois) e a passagem pelas 189 ordens reais. Estão em `../evidencias/`.

## Instalação proposta (só com parecer do D3 e autorização do Renato)
1. `conferir.sql`: tem de dar **15** funções intactas, 0 com encaixe. Menos que 15 = parar.
2. `../sql/material.sql`: entra desligado. `conferir.sql` de novo: 15, 2, 8 peças, 1 gatilho, `desligado`, alcance 3.
3. Rotinas do D1 e do D2 na `main` e o texto do D3 aplicado pelo dono da rotina dele.
4. `modo=avisar`, observar; só depois `modo=exigir`. Ligar `exigir` antes do passo 3 deixa toda correção esperando.
5. Desligar na hora: `modo=desligado`; a correção que estava parada sai sozinha, uma vez (PI-06).

## Instrução proposta para o D3
O texto é o de `../ROTINA-D3-PROPOSTA.md`. A rotina privada não foi aberta nem alterada. Dois acréscimos por causa do D2:
- **Usar a ferramenta de um checkout da `main`**, não do commit auditado: ramos criados antes da mescla não têm `material-d4/`. O commit auditado vai em `--raiz` e `--commit`.
- **Correção para o D2 que usa `ia-propria-solutions`:** a ferramenta só conhece o alcance do D1 e pede para declarar `repo:rf-sistemas/ia-propria-solutions` em `exige`. Declarar basta: o banco sabe que o D2 alcança esse repositório (PI-05, MT-15).

## Pendências para a auditoria do D3
O D3 tem o `solutions-tests`; esta rotina não.
1. **Rodar `SOLUTIONS_TESTS=<clone> bash material-d4/testes/rodar.sh`.** A evidência do D4 é de antes de 90031dc. Desde então a bancada do D2 trocou a função v24 pela em uso (Edge v23). Aqui a função da Joana Nativa é a v21 pública com o encaixe do D2, **sem a missão autônoma**.
2. **Rodar `MODO=desligado` e `MODO=avisar bash material-d4/testes/regressao.sh`** nessa mesma base.
3. **Limite real da Edge no canal do D3** (`limites.mjs`): aqui há um substituto que só confere 4.000 caracteres por nota. O tamanho máximo do corpo só é provado com o arquivo real.
4. **HML:** as somas do pós-D2 vêm do pacote do D2, não de leitura do banco. O passo 1 da instalação é que confirma.
5. **Prova real** com sessões do D1, do D2 e do D3: não feita.
6. Limites já declarados pelo D4: só confere o que foi declarado ou citado; o alcance é uma lista que precisa acompanhar as rotinas; `fora` só é conferido pela ferramenta.
