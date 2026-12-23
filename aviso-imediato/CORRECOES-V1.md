# PIL-03 v1: correções do parecer D3 sobre e1fe74c (D1, 23/12/2026)

**Situação:** só laboratório, com Postgres 16 descartável e dados fictícios. Nada foi aplicado no HML, publicado ou ligado, e não houve despesa.

- **Parecer:** `rf-sistemas/solutions-tests` @8356387, `homologacao/od016/pil03-aviso-imediato-20261223/`.
- **Base:** `e1fe74ca`. Este ramo traz só o delta.

| Achado | O que foi feito | Prova |
|---|---|---|
| **V-1** leitura lenta com volume | Corrigido com o patch do D3 (`with z as materialized`): a permissão é conferida uma vez por projeto | V08: 20.000 tarefas em ~6 ms (o D3 mediu 1.877 ms sem a correção). A contraprova m23 pega |
| **V-2** login vencido | Corrigido: no 401 a leitura para, os cartões saem e o Estúdio encerra a sessão (`aoSessaoVencida` = `sair("Sessão vencida. Entre de novo.")`, como o `rest()`). Fora do Estúdio, o próprio aviso pede para entrar de novo. Nada de tentar para sempre | T19, T20, T17 (o encaixe aplica no `index.html`). Contraprovas m17 e m18 |
| **V-3** 403/404 tratado como queda de rede | Corrigido: sem faixa de erro, cartões limpos, nova leitura só a cada 5 min. Quando a leitura volta, os avisos voltam | T21 (não operador), T22 (SQL ausente), T23 (operador desativado com cartões abertos). Contraprovas m19, m20 e m22 |
| **V-4** conexão muda | Atenuado: a leitura periódica passou de 60 s para 30 s. O limite está no LEIA-ME | T25 |
| **V-5** impedimento repetido | Corrigido: um cartão por ordem e fase, o mais novo, também na leitura completa | T24. Contraprova m21 |
| **V-6** a volta desligava a RLS | Corrigido: o estado de antes fica anotado no comentário de `public.avisos_imediatos`, e a volta só desfaz o que a aplicação ligou. Sem anotação (aplicação antiga), a RLS fica ligada e a volta avisa | V05, V06. Contraprovas m24 e m25 |
| **V-7** aplicação segura a Central | Corrigido: `set local lock_timeout = '3s'` na aplicação e na volta | V07: com uma leitura longa na fila, a aplicação desiste em 3 s e a gravação da Central passa em ~2,8 s, em vez de esperar a leitura acabar. Contraprova m26 |
| **V-8** Realtime revela "algo aconteceu" | Aceito e registrado: nenhum dado da ordem sai, e é o comportamento do Supabase para tabela publicada (LEIA-ME, limite 8) | — |

## Resultados
| Suíte | Resultado |
|---|---|
| Banco (S01–S11) | 11/11 |
| Tela (T01–T25) | 25/25 |
| Aplicação e volta (V01–V08) | 8/8 |
| Contraprovas | 26/26 (16 antigas + 10 novas) |
| Medida de laboratório, Realtime simulado | mediana ~0,1 s, máximo ~0,17 s |

A meta de 2 s no real continua dependendo do HML. A medida do D3, feita com as funções reais do Realtime, ficou entre 0,48 e 1,23 s, conforme a rede.

## Para o D7
- O `encaixe/index-html.patch` mudou em uma linha: o `iniciar` passa `aoSessaoVencida`. O patch aplica no `main` 3a314c8, mas não no ramo `claude/d7-coordenacao-estudio`; lá precisa ser encaixado à mão, como o D3 já apontou.
- O módulo ficou na versão 0.2.0.

## Como repetir
`DEPS=<pasta com pg, ws e @supabase/supabase-js@2.120.0> bash aviso-imediato/testes/rodar.sh` (cerca de 50 s), e `… rodar.sh mutacoes` para as contraprovas.
