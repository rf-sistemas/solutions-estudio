# Módulo de lista de contatos de exemplo
ORD-20261229-MSE7ACXJ · TSK-20261229-51XD0P · missão MIS-20261229-3F0D94. **LABORATÓRIO: nada publicado, implantado, mesclado ou gasto.**

## Premissa a confirmar
O pedido diz só "módulo de lista de contatos de exemplo". Foi entendido como **as regras da lista** (incluir, alterar, remover, buscar), com uso por linha de comando e **sem tela**. Para desistir do módulo, basta apagar esta pasta: nada fora dela mudou.

## O que faz
| Função (`contatos.mjs`) | Resultado |
|---|---|
| `nova()` | lista vazia |
| `adicionar(lista, dados)` | inclui o contato e dá a ele um número (id) |
| `alterar(lista, id, mudancas)` | muda só os campos enviados; `null` ou texto vazio apaga o campo |
| `remover(lista, id)` | tira o contato |
| `buscar(lista, texto)` | contatos em ordem de nome; sem texto, traz todos |
| `conferir(lista)` | aponta cada problema da lista, também se foi editada à mão |

As funções não alteram a lista recebida: devolvem outra. Não usam rede, banco nem dependência, e não gravam nada. Os contatos de `exemplo.json` são fictícios.

## Regras
- **Campos:** nome (obrigatório), telefone, email e empresa. Precisa de telefone ou email.
- **Telefone:** do Brasil, com DDD, em qualquer formato comum, com ou sem +55. Só os dígitos são guardados.
- **Repetido:** telefone ou email que já está em outro contato é recusado, e a mensagem diz em qual. Nome igual pode.
- **Id:** o de um contato removido não volta a ser usado.
- **Busca:** ignora acento e maiúscula. Todas as palavras têm de aparecer em nome, empresa ou email; número também procura no telefone.

## Usar e testar
Na raiz do repositório, com Node 22:
```
node contatos-exemplo/cli.mjs listar contatos-exemplo/exemplo.json zelia
node contatos-exemplo/cli.mjs remover contatos-exemplo/exemplo.json 2 > nova-lista.json
node contatos-exemplo/cli.mjs conferir nova-lista.json
bash contatos-exemplo/testes/rodar.sh
```
O comando só mostra a lista nova na tela. Para guardar, use **outro** arquivo: `> o-mesmo-arquivo.json` apagaria a lista antes da leitura.
Código de saída: 0 certo · 1 recusado por uma regra · 2 comando ou arquivo inválido.

São 14 testes (um deles com 300 operações variadas) e 14 defeitos plantados. Resultado em `evidencias/rodar.txt`.

## Limites conhecidos
- Confere o formato, não se o DDD, a linha ou o email existem. Telefone de outro país é recusado.
- Um telefone e um email por contato.
- Não tem tela, banco, controle de acesso nem uso por duas pessoas ao mesmo tempo. Para contatos reais, isso e o tratamento de dados pessoais precisam ser definidos antes.
