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
