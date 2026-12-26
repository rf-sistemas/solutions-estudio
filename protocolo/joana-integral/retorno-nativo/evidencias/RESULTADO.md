# Resultado (26/12/2026, laboratório, sessão 62ea17d4-9dc1-518d-97a1-0c86e8af7cb3)

| Prova | r9.1 (`919bde4`) | r9.2 (`3123f76`) |
|---|---|---|
| Retorno nativo (`testes-*.txt`) | 34/34 | 33/33 (IN-04 só se aplica à r9.1) |
| Defeitos plantados (`defeitos-plantados.txt`) | 41 de 41 reprovados; 1 equivalente, declarado | não rodado |
| Testes da própria nativa, retorno **ligado** | 89 ok, 2 diferenças | 97 ok, 2 diferenças |
| Idem, retorno instalado e desligado | 89 ok, 2 diferenças | não rodado |
| Idem, sem o retorno (comparação) | 91 ok, 0 diferenças | não rodado |

As 2 diferenças são SQ-01 e DG-02. Os dois comparam o banco com outro **sem** a peça (gatilhos, tabelas, configuração); com ela instalada, a diferença é o próprio retorno. A volta idêntica é provada em IN-01.

O equivalente: trocar a chave do aviso não o repete, porque a trilha já impede gravar a mesma situação duas vezes.

## Critério de aceite da ordem
| Pedido | Teste |
|---|---|
| ciclo D1 → D3 → decisão nativa, identificadores distintos | RN-01; RN-24 (sequência do piloto, sem atalho de bancada) |
| nenhuma duplicação: reentrega, concorrência, reinício | RN-02, RN-04, RN-16 |
| recuperação de interrupção | RN-03, RN-04 (6 pontos), RN-21, RN-23 |
| janela, ocupação e saldo bloqueiam ação indevida | RN-05, RN-06, RN-07 |
| parecer não apto, ilegível ou não autenticado | RN-01 (correção), RN-08, RN-10 |
| impedimento e PTS divergente | RN-11, RN-12 |
| evento antigo não é novo; pós-commit | RN-13, RN-22 |
| C-9, I-1/I-2/I-4, veto | RN-14, RN-15, RN-18 |
| texto do agente não vira instrução | RN-17 |
| aviso ou HTTP não é consumo | RN-03, RN-18 |
| volta e compatibilidade r9.1 → r9.2 | IN-01, IN-02, IN-04 |

## Achado durante os testes
A guarda real do D3 recusa escopo `*` e exige 60 min de validade. A primeira versão emitia a ordem, que ficava parada. A pré-checagem passou a conferir isso antes de emitir (RN-06).
