# Janelas autônomas da Joana: instalação, limites e reversão

**Nada aqui foi executado no HML.** Cada parte precisa de autorização própria do Renato. O teste no tablet é o `ROTEIRO-TABLET.md` do D7 (`db48190`).

## Depois de pronto, o que ainda pede o Renato
| Situação | O que ele faz |
|---|---|
| Dia a dia: abrir, renovar, fechar, próxima ordem | nada |
| Começar | uma assinatura (delegação); duas se quiser mais de 24 em 24 horas |
| Mudar desenvolvedor, projeto ou limite para cima | assina outra |
| Desenvolvedor que perdeu o cadastro e foi recadastrado | assina outra, depois do recadastro |
| Reduzir limite, pausar, retomar ou revogar | sem assinatura |

## Peças
| Peça | De onde |
|---|---|
| Banco, leitor de frases e propostas do painel | esta pasta |
| Encaixe na nativa r9.1 (`919bde4`) | D1, `db48190`: `integracao-janelas-joana/nativa/nativa-r9-1.patch` |
| Função `pts-hml` com sufixo `-jj2`, sobre a v2.14-d3 | D1 monta e publica no solutions-tests |
| Tela de assinatura | D7, `09d49e6` |

Ao trazer esta pasta, o D1 copia também `nativa/janelas.mjs` para `integracao-janelas-joana/nativa/`: o `preparar.sh` dele exige os dois iguais. O patch da r9.1 entra sem mudança.

**O encaixe é para a r9.1.** Na r9.3 (`fe8644e`) o patch não entra. Se ela for publicada antes, o D1 refaz o encaixe primeiro.

## Parte 1: instalar desligado
1. O Lote 1 já está aplicado: não reaplicar. Conferir que não há janela aberta e guardar cópia das funções publicadas.
2. Um pedido do D3 pelo canal direto, para comparar depois.
3. Banco, nesta ordem: chave e passkey (`d1_chave_renato()`, `d1_passkey_banco.sql`); `d1_janela_passkey.sql`, se for usado; `joana_operacional`, se for usada; `sql/janelas_delegadas.sql`. As duas opcionais entram **antes** das janelas.
4. `sql/conferir.sql` e o `conferir-integracao.sql` do D1: tudo `t`. Uma linha `f`: parar e voltar.
5. Função `pts-hml` `-jj2`. Repetir o pedido do D3 pelo canal direto. Nunca partir da v2.13.
6. Nativa r9.1 com o encaixe e, por último, `sql/retomada_nativa.sql`.
7. Tela do D7.

**Não rodar `ligar.sql`.** Desligada, a peça não abre janela nem aciona ninguém.

## Parte 2: assinar os limites
1. Conferir em https://claude.ai/settings/usage que os créditos extras estão **desligados**. Ligados, o que passar do plano pode ser cobrado.
2. Sem janela assinada pelo Renato aberta, assinar a capacidade: 24, 50, 100 ou 200 por agente em 24 horas. Ficando em 24, pular.
   `CAPACIDADE-JANELA/1 nivel=200 | desenvolvedor-3 janela=50 dia=200 | dev1-claude janela=50 dia=200 | custo 0`
3. Conferir o cadastro de cada agente que vai entrar: canal, identidade ativa e na validade, e limites aprovados. Faltando um, o banco recusa a assinatura inteira (`agente`) e diz qual é.
4. Assinar a delegação, sempre **depois** da capacidade e do cadastro, com os números desejados:
   `DELEGACAO-JANELA/1 joana-nativa | desenvolvedor-3 janela=50 dia=200 horas=12 | dev1-claude janela=50 dia=200 horas=12 | projetos * | custo 0 | ate permanente`
5. `select public.joana_janelas('situacao', '{}')`: conferir a delegação, o nível e o campo `pratico`.

A tela monta os textos. Para o piloto, o D3 pediu capacidade em 24 e só D1 e D3. Os 200 são teto, não meta: a rotina aceita 30 disparos por hora, o intervalo do canal limita o dia (10 min dão até 144; 30 min, 48) e a conta tem o limite do plano. Acima disso a ordem espera, sem custo.

## Parte 3: ligar
Só com o F-4 e o B-1 (`33a8867`) conferidos pelo D3, passkey real testada, `jd_prontidao` do D1 e do D3 sem faltas, vigia ligada e Renato, Joana e D1 presentes. Então `sql/ligar.sql` e os passos C1 a C8 do D7.

**Limite conhecido (F-3 do D3).** Se a janela já fechou, a ordem de um projeto que só entra na nova delegação não sai sozinha, e a situação mostra "sem trabalho". Com a janela ainda aberta, ela sai. Contorno: depois de assinar outra delegação, abrir a janela do agente uma vez. Não ocorre na primeira assinatura com `projetos *`.

**Recadastro.** Quem perde o canal, a identidade ou os limites sai da autorização e, recadastrado, não volta sozinho: o Renato assina outra delegação. A validade da identidade precisa ser renovada **antes** de vencer; o D3 registrou que a do `d3-hml` vence em 31/12 às 23h59.

## Reversão, da mais leve à completa
| Para | Fazer | Efeito |
|---|---|---|
| Parar um agente | "Pause as janelas do D1" | nada novo sai; quem trabalha termina |
| Baixar limite | operação `limitar`; voltar ao assinado só com `restaurar: true` | vale na hora |
| Voltar para 24 | assinar capacidade 24 e delegação nova | janelas maiores são trocadas na hora |
| Acabar com a delegação | "Revogar agora", sem assinatura | fecha as janelas da Joana; só outra assinatura libera |
| Parar tudo | `sql/desligar.sql` | fecha só as janelas da Joana e guarda a assinatura |
| Remover | ordem abaixo | banco idêntico ao de antes; a trilha fica em `d4_guarda` |

Remover, sem janela aberta: `desligar.sql`; nativa r9.1 sem o encaixe; função anterior, sempre v2.14-d3; `retomada_nativa_volta.sql`; `janelas_delegadas_volta.sql`. Esta última devolve também política, canal e limite da nativa ao que eram antes da capacidade.

**Desligar na hora se:** a mesma ordem sair duas vezes; abrir janela para quem não foi assinado; passar do limite; a Joana mexer em janela do Renato; ou houver qualquer cobrança.
