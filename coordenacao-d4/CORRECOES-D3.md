# Correções do parecer D3 2d45925 (sobre a entrega 2ca9fc4)

Laboratório. Nada aplicado, desbloqueado ou gasto. Testes CJ são os do D3; CO são os deste ramo.

| Achado | O que mudou | Onde | Testes |
|---|---|---|---|
| C-1 | Limites lidos só do corpo assinado. O texto é refeito dos itens gravados e comparado com o SHA-256 assinado, no banco e fora dele. A ordem é refeita antes de assinar e antes de acionar. | `d4_co_limites`, `nucleo/conferencia.mjs`, `coordenador.mjs` | CJ-01, 02, 03, CO-07, 25, 26, 27 |
| C-2 | Invisíveis, linhas vazias e espaços em excesso recusados no banco, na tela e no coordenador, com a mesma regra (comparada código por código do Unicode). Espaço especial vira comum antes de montar o texto. | `d4_co_invisivel`, `d4_co_limpo`, cliente | CJ-04, CO-28 |
| C-3 | Um lançamento de custo por acionamento, inclusive retomada. O texto assinado diz que o consumo de IA não está incluído. | `d4_co_custos`, `d4_co_guarda_acionamento` | CJ-05, 06, CO-29 |
| C-4 | Teto mínimo de 2 ordens por execução. A auditoria fica reservada em ordens e em custo. Complemento assinado pela passkey. Ordem vencida sem ser recebida não consome o teto. | `d4_co_saldo`, `d4_co_bloqueio`, op `complementar` | CJ-07, 08, 09, 11, CO-10, 30 |
| C-5 | Uma só leitura do parecer: no começo da conclusão, da própria ordem, do commit pedido e autenticada por Ed25519. Avisos e conversa usam essa leitura. A exceção `aceitar_sem_ed25519` foi removida. | `d4_co_parecer`, `d4_canal_parecer_e_situacao.sql` | CJ-14 a 17, 24, CO-20, 34 |
| C-6 | Desligada, a rodada continua para vigia, retomada e demandas comuns. Só ordem de proposta não começa. | `coordenador.mjs`, `despachante.mjs` | CJ-10, CO-16, 31 |
| C-7 | Aprovação visual conferida ao ligar, emitir, acionar e retomar. | `d4_co_vigencia` | CJ-23, CO-32 |
| C-10 | Com duas ou mais tarefas, a situação da conversa é a da mais atrasada. | `d4_canal_parecer_e_situacao.sql` | CJ-12, 13, CO-35 |
| Canal do D3 | Bloqueado na Central e com o canal Ed25519 ativo: a auditoria é emitida para a rotina dele, sem janela e sem acionamento. A política da Central não muda. | `d4_co_canal_d3`, `extras` | CO-14, 33 |
| C-8 (D1) | Proposta: estados do PTS só com fato na Central, registrados por ela com ordem e commit. | `proposta-d1/c8_estados_pts.sql` | CJ-18, CO-36 |
| C-9 e RT-4 (D1) | Proposta: a custódia lista as autorizações e as ordens; o conferidor acusa autorização apagada, ordem além do assinado e decisão disfarçada de fechamento automático. | `proposta-d1/c9_rt4_custodia.sql`, `conferidor-rt4-c9.patch` | CJ-21, 22, CO-37 |

## Os 24 testes do D3

- **Sem mudar nada:** 18 passam. CJ-02, 06 e 08 montam a proposta com `teto_ordens: 1`, que a correção de C-4 passou a recusar. CJ-18, 21 e 22 dependem do D1.
- **Com `testes/d3/teto-minimo.patch`:** 21 passam. O ajuste troca o teto para 2 e consome a segunda ordem com uma auditoria; o que cada teste cobra não muda.
- **Numa cópia com a proposta C-9 e RT-4:** 23 passam; falta CJ-18.
- **Numa cópia com C-8, C-9 e RT-4:** 23 passam. CJ-21 falha porque o próprio teste registra no PTS, pelo caminho antigo, estados que a C-8 passa a recusar antes do parecer. O cenário do RT-4 deixa de ser alcançável para tarefas da coordenação. **Não existe uma única configuração com 24 de 24.**

O que o D1 precisa decidir na C-8: os emissores do PTS alcançam só alguns projetos. A proposta não amplia nenhum. Projeto sem emissor autorizado fica parado, com o motivo.

---

> **Na versão integrada**, as propostas do D4 citadas aqui (`c8_estados_pts.sql`, `c9_rt4_custodia.sql`, `conferidor-rt4-c9.patch`) foram retiradas: valem a regra e o conferidor do D1. Ver [INTEGRACAO-D1.md](INTEGRACAO-D1.md).

# Correções da reauditoria D3 232d00d (sobre a entrega 4dad3b9)

C-1 a C-7 e C-10 foram encerrados pelo D3 e não foram reabertos. RJ são os testes da reauditoria.

| Achado | O que mudou | Onde | Testes |
|---|---|---|---|
| N-1 | Ordens e custos contam desde a hora em que o servidor gravou a autorização. Relógio adiantado também não estica a validade. | `d4_co_limites` | RJ-05, 06, CO-38 |
| N-2 | Cada autorização, complemento e suspensão é um ato numerado, e o número vai no corpo assinado. Só o próximo ato vale, então a suspensão invalida tudo o que veio antes, com qualquer relógio. Suspensão em tabela só de inserção; a coluna `estado` não decide. Ato apagado do meio é percebido. A tela mostra o histórico e a conversa recebe o aviso. | `d4_co_suspensoes`, `d4_co_suspensa`, `d4_co_atos`, `conferencia.mjs` | RJ-07, 08, 09, 13, CO-39, 40 |
| N-3 | Auditoria cancelada ou recusada segue a regra da que terminou sem parecer válido: a mesma demanda ganha outra ordem depois de assinatura nova. Uma assinatura libera uma. O banco recusa a segunda ordem em aberto da mesma demanda. | `d4_co_auditoria_perdida`, `d4_co_guarda_emissao` | RJ-15, CO-41, 42 |
| N-4 | A reserva é por item. A auditoria repetida só usa o que sobra depois da reserva dos outros, em ordens e em custo, e não trava a primeira auditoria de ninguém. | `d4_co_saldo`, `d4_co_bloqueio` | RJ-16, CO-43 |
| N-5 | A resposta da suspensão, a tela e a conversa citam cada auditoria já emitida, se o D3 a recebeu e o que ainda acontece. | `d4_co_em_aberto`, `d4_co_aviso_aberto` | RJ-14, CO-44 |
| N-6 e C-8 (D1) | Na proposta ao D1, item de revisão chega a `executada` com a conclusão da própria ordem. Quem chama o registro passou a ser o coordenador. | `proposta-d1/c8_estados_pts.sql`, op `estados` | RJ-21, 22, CO-45 |
| C-9 (D1) | A proposta também confere custo assinado, suspensão desfeita e ato apagado. | `proposta-d1/conferidor-rt4-c9.patch` | RJ-20, CO-46 |

O formato do corpo assinado mudou (`ato=N` antes de `em=`). Nada estava em uso, então não há assinatura a migrar.

## Testes do D3 nesta entrega

- **RJ sem mudar nada:** 19 de 22 (antes, 11). **RJ com `testes/d3/rj-15-20.patch`:** 21 de 22.
  - RJ-15: o complemento já recupera a auditoria na primeira tentativa. O teste espera uma segunda emissão com a primeira ainda aberta, o que seria duplicar. O ajuste cobra as duas vias, cancelando a primeira antes de tentar a segunda.
  - RJ-20: o preparo conta com o coordenador emitindo depois da suspensão desfeita, e ele não emite mais. O ajuste grava a ordem à força e cobra a acusação da custódia.
  - RJ-11: continua aberto. É o limite declarado da porta direta, que o parecer classificou como a confiança já existente.
- **CJ com o teto ajustado:** 21 de 24; com C-9 e RT-4, 23 de 24; iguais à entrega anterior.
- **CJ com C-8, C-9 e RT-4:** 22 de 24. CJ-21 falha como antes. CJ-20 passa a falhar porque o teste registra os estados à mão e conta zero pedidos ao Renato antes disso; agora o coordenador já registrou e abriu o pedido. CO-45 cobra o mesmo objetivo: depois de uma correção, há um pedido aberto e nenhuma decisão automática.
