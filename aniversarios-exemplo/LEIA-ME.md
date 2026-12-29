# Módulo de lista de aniversários de exemplo
ORD-20261229-19NNZDZY · TSK-20261229-KDSCQB · missão MIS-20261229-1789DC. **LABORATÓRIO: nada publicado, implantado, mesclado ou gasto.**

## Premissas a confirmar
O pedido diz só "módulo de lista de aniversários de exemplo com testes". Foi entendido assim:
- **As regras da lista**, com uso por linha de comando e **sem tela**.
- Quem nasceu em **29/02** aparece em **28/02** nos anos comuns.

Para desistir do módulo, basta apagar esta pasta: nada fora dela mudou.

## O que faz
| Função (`aniversarios.mjs`) | Resultado |
|---|---|
| `nova()` | lista vazia |
| `adicionar(lista, dados)` | inclui a pessoa e dá a ela um número (id) |
| `alterar(lista, id, mudancas)` | muda só os campos enviados |
| `remover(lista, id)` | tira a pessoa |
| `doMes(lista, mes)` | aniversariantes do mês, por dia e nome |
| `proximos(lista, hoje, dias)` | quem faz anos de hoje até `dias` à frente (padrão 30, máximo 365), com quantos dias faltam e a idade que faz |
| `conferir(lista)` | aponta cada problema da lista, também se foi editada à mão |

As funções não alteram a lista recebida: devolvem outra. Não usam rede, banco, relógio nem dependência, e não gravam nada; a data de hoje é sempre informada. As pessoas de `exemplo.json` são fictícias.

## Regras
- **Campos:** nome e nascimento, os dois obrigatórios.
- **Nascimento:** `AAAA-MM-DD`, ou `--MM-DD` quando não se sabe o ano (a idade fica sem valor). Data que não existe é recusada.
- **Repetido:** mesmo nome (sem ligar para acento e maiúscula) com o mesmo nascimento é recusado. Homônimos com datas diferentes podem.
- **Id:** o de uma pessoa removida não volta a ser usado.
- **Dia do nascimento:** não conta como aniversário; o primeiro é no ano seguinte.

## Usar e testar
Na raiz do repositório, com Node 22:
```
node aniversarios-exemplo/cli.mjs proximos aniversarios-exemplo/exemplo.json 2026-12-29 30
node aniversarios-exemplo/cli.mjs mes aniversarios-exemplo/exemplo.json 1
node aniversarios-exemplo/cli.mjs remover aniversarios-exemplo/exemplo.json 2 > nova-lista.json
bash aniversarios-exemplo/testes/rodar.sh
```
O comando só mostra a lista nova na tela. Para guardar, use **outro** arquivo: `> o-mesmo-arquivo.json` apagaria a lista antes da leitura.
Código de saída: 0 certo · 1 recusado por uma regra · 2 comando ou arquivo inválido.

São 15 testes e 19 defeitos plantados. Um dos testes compara o resultado com uma contagem dia a dia no calendário. Resultado em `evidencias/rodar.txt`.

## Limites conhecidos
- Nascimento de 1900 a 2999; data futura é aceita, e a pessoa só aparece depois de nascer.
- Não tem tela, banco, aviso automático nem controle de acesso. Para pessoas reais, isso e o tratamento de dados pessoais precisam ser definidos antes.
