# Aviso imediato no Solutions (PIL-03)

**Ordem:** ORD-20261223-GMC1VRVS · **Tarefa:** TSK-20261223-WFD56V · **D1, 23/12/2026**

**Situação:** protótipo de laboratório. Nada foi aplicado no HML, publicado, mesclado ou ligado. Sem despesa e sem modelo.

Quando um desenvolvedor conclui uma ordem ou registra impedimento, o aviso aparece no Solutions para quem tem acesso ao projeto.
Ele não espera o ChatGPT. A Joana continua recebendo e analisando pelo canal atual, que não mudou.

Para ver: abra `demonstracao.html` no navegador (dados fictícios, sem servidor).

## Como funciona
1. A Central grava a atividade. O gatilho do v0.3, que já existe, põe a linha em `prova_eventos.dev_fila`.
2. O Realtime avisa o navegador: "atividade N". Só recebe quem pode ver o projeto.
3. O navegador lê a atividade na Central (`avisos_imediatos`) e mostra o cartão: fase, agente, hora, projeto, ordem e, separado, o estado da tarefa no PTS.
4. Se o sinal faltar, o aviso vem pela leitura: ao conectar, ao reconectar, ao voltar para a aba e a cada 60 s (10 s sem Realtime).

## O que foi aproveitado
| Já existe | Uso aqui |
|---|---|
| `pts_hml.ordem_atividade` (Central) | Fonte única do que aparece |
| Fila `dev_fila` e gatilho do v0.3 (e085645) | Sinal. A fila, o gatilho e o envio à Joana não mudam |
| `estudio_joana._membro` (D4) e `sou_operador` | Permissão por pessoa e projeto |
| Realtime com RLS (como `joana_memoria.rascunhos`) e o mesmo SDK do `conta.js` | Transporte |
| Regra do PIL-01 (ordem de controle fica fora) | Mesmo recorte |

**Não repetido:**
- PIL-01 (resumo da noite) e PIL-02 (despertar, medição e diagnóstico);
- avisos do D4, que são mensagens da Joana na conversa, na rodada do coordenador;
- Central "Hoje" (leitura a cada 30 s) e Acompanhamento (5 min), que são painéis de consulta.

## Medidas
Laboratório, 30 fatos, do horário gravado na Central até o cartão na tela: **mediana 86 ms, p95 134 ms, máximo 140 ms**.

Isso **não comprova** a meta de 2 s no ambiente real. O banco, o navegador e o supabase-js são de verdade, mas o Realtime e a API são simulados na mesma máquina, sem internet.
No real, `EstudioAvisoImediato.medidas()` dá o intervalo de cada aviso (`min_ms` e `max_ms`) sem depender do relógio do aparelho.

Sem Realtime, o aviso pode levar cerca de 10 s. Se só o gatilho do v0.3 falhar, até cerca de 60 s.

## Testes
| Prova | Resultado |
|---|---|
| Banco (S01–S11) | 11/11 |
| Tela (T01–T18), inclusive o encaixe no `index.html` real | 18/18 |
| Aplicação repetida e volta (V01–V04) | 4/4 |
| Defeitos plantados | 16/16 pegos |

Saídas em `evidencias/`. Para repetir, é preciso Postgres 16, Playwright global e uma pasta com `pg`, `ws` e `@supabase/supabase-js@2.120.0`:
```
DEPS=<pasta> bash aviso-imediato/testes/rodar.sh
DEPS=<pasta> bash aviso-imediato/testes/rodar.sh mutacoes
```

## Passos para ligar (nenhum foi feito)
| # | Quem | Passo | Conferir |
|---|---|---|---|
| 1 | D3 | Auditar este ramo | Parecer |
| 2 | Renato | Autorizar e aplicar `sql/aviso_imediato.sql` no HML, já com o v0.3 e a Joana do D4 | `pg_publication_tables` lista `prova_eventos.dev_fila`; com o login do Renato, `avisos_imediatos` responde |
| 3 | D7 | Copiar `aviso-imediato.js` e aplicar `encaixe/index-html.patch` (3 linhas: script, `iniciar`, `sair`) na versão vigente do Estúdio | Teste T17; posição do cartão nos modos 30/70, tela cheia e tablet |
| 4 | D8 | Se quiser o aviso no Estúdio integral, chamar `iniciar` com `destino` e a mesma fonte | Um só `iniciar` por página |
| 5 | Renato e Joana | Uma ordem real, com o Estúdio aberto | `EstudioAvisoImediato.medidas()` com `max_ms` até 2000 |

O patch foi feito sobre o main `3a314c8`. O D7 decide se o cartão fica no alto à direita (padrão) ou num lugar próprio, com `destino`. No padrão, ele cobre o que estiver embaixo até ser fechado.

## Reversão
- **Só a tela:** tirar a linha do script. As outras duas linhas não fazem nada sem ele.
- **Banco:** `sql/aviso_imediato_volta.sql`. A estrutura volta idêntica (V02), antes ou depois da volta do v0.3.
  - v1 (V-6): a volta só desfaz o que a aplicação ligou. RLS, uso do esquema, colunas e publicação que já existiam antes ficam (V05). Se a aplicação foi feita pela versão antiga, sem a anotação, a RLS fica ligada e a volta avisa (V06).
  - v1 (V-7): aplicação e volta usam `lock_timeout` de 3 s. Com uma leitura longa na fila, desistem em vez de segurar a Central; basta repetir depois (V07).
- **Ordem recomendada:** SQL antes da tela; na volta, tela antes do SQL. Na v1 a ordem errada não quebra mais nada (sem faixa de erro e sem cartões, V-3), mas o aviso só funciona com os dois.
- **Tudo:** apagar este ramo.

## Limites conhecidos
1. O HML não foi acessado. A base do laboratório vem dos commits 4b4bd02, 3ff0307, e085645 e do main; diferenças do HML atual precisam ser conferidas no passo 2.
2. Aparece só para operador com cadastro ativo no projeto da tarefa (`estudio_joana.acessos`). **Se o Renato não tiver cadastro no projeto, não verá os avisos dele.**
3. A assinatura do cadastro é ligada ao texto pelo banco; a conferência criptográfica fica na rota do D4, como hoje. Quem grava direto na tabela de acessos passaria por aqui.
4. Reaplicar o SQL do v0.3 retira a permissão do sinal. O aviso segue pela leitura até reaplicar este SQL.
5. "Fechar" vale por aparelho. O aviso aberto some depois de 24 h.
6. Aba fechada não recebe aviso; ao abrir, aparecem os das últimas 24 h ainda não fechados.
7. **(V-4) Conexão muda.** Se a conexão do Realtime morre sem fechar (troca de Wi-Fi, cabo solto), o sinal não chega. A leitura periódica traz o aviso em até 30 s; se o aparelho percebe a volta da rede, em milissegundos. Antes eram até 60 s (T25).
8. **(V-8) Aceito.** O Realtime avisa a quem só tem a chave pública que houve um erro de inscrição, sem ordem, agente ou número. Numa exclusão na fila, quem tem login recebe só o número da atividade. É o comportamento do Supabase para tabela publicada; nenhum dado da ordem sai, e a fila não tem exclusão no uso normal.
9. **Login vencido (V-2).** A leitura para, os cartões saem e o Estúdio encerra a sessão com "Sessão vencida. Entre de novo.", como o `rest()` já faz. Fora do Estúdio, o próprio aviso pede para entrar de novo.
10. **(R-1, v1.1) Tela ligada antes do SQL.** Depois da primeira recusa, leitura e sinal só tentam a cada 5 min. Aplicado o SQL, a tela aberta percebe em até 5 min; recarregar ou voltar para a aba faz isso na hora.
