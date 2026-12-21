# Encaixe mínimo do canal da Joana na SOL do D7 (Demanda nº 20, item 10)

Para o D7. **A v14 (@96ee6e3) não foi alterada.** São 3 peças, ensaiadas numa cópia descartável da v14:

| Peça | O que é |
|---|---|
| `sol-canal-joana.js` (D8) | script clássico, **desligado por padrão**. Carrega só `joana-estudio-d4/nucleo/cliente-estudio.mjs` e `joana-estudio-d4/adaptador/canal-joana-d4.mjs` do D4 @be0b5be. Não é outro canal: é o cliente e o adaptador do D4 com a sessão da SOL. |
| `sol-v14-canal-joana.patch` | 15 linhas em `index.html` da v14: 1 `<script>`, 2 notas do seletor de IA, 3 linhas no começo de `enviar()` e a função `enviarJoana()`. |
| `ensaiar-sol-v14.mjs` | aplica o patch numa cópia de 96ee6e3 e testa no Chromium. Toda chamada ao Supabase é interceptada e respondida no laboratório. |

## O que muda na v14 com o patch

- **Desligado** (como está no patch): `SolCanalJoana.decidir()` devolve `null` e a SOL faz exatamente o que faz hoje (S02).
- **Ligado** (`data-ligado="1"` no `<script>`, decisão do Renato depois do SQL v3 e da rota publicados):
  - Automático e Joana → canal da Joana (`escolherCanal` do D4). O pedido ganha protocolo `DEM-…` e a bolha diz que nada foi ao Motor (S03).
  - Motor sem protocolo autorizado → aviso do D4, nada sai (S04).
  - Sem conexão: a chave fica guardada antes do envio, o texto continua na caixa e o segundo toque chega **uma** vez (S05).
  - IA Própria e projeto SOL seguem o caminho de hoje.

## Contrato usado

```
SolCanalJoana.decidir({ ia, projeto, token })   → null | { canal: "joana" | "bloqueado" | "motor" | "iap" | "pts_sol", motivo }
SolCanalJoana.enviar({ projeto, pessoa, texto, arquivos, token, func, anon })
                                                 → { ok: true, protocolo, recebida_em } | { ok: false, codigo, motivo, guardado }
SolCanalJoana.novidades({ projeto, pessoa, token, func, anon, desde })   → mensagens da Joana e retornos (opcional, para a vez seguinte)
SolCanalJoana.retomar({ projeto, token, func, anon }) / pendentes(projeto)
```

Chamadas: `FUNC + "/estudio-joana" + "/estudio/v1/…"`, com `apikey` e `Authorization: Bearer <sessão>`. O token não é guardado.

## Onde ficam os arquivos depois do merge

- `estudio-integrado/canal-d4/encaixe-sol/sol-canal-joana.js` (D8) e `joana-estudio-d4/` (D4) na raiz publicada. Nenhuma cópia: o `<script>` aponta para eles (`data-d4="../../../joana-estudio-d4/"`).

## Fora deste encaixe (fica no Estúdio integrado do D8)

Fila de saída com anexos guardados no aparelho, aba **Joana · DEM**, vínculo com a demanda, anexos do D6 e o laboratório. No encaixe mínimo, anexos sobem no mesmo toque e os bytes não ficam no aparelho.

## Resultado do ensaio

`node estudio-integrado/canal-d4/encaixe-sol/ensaiar-sol-v14.mjs` → **6/6** (S06: rascunho do D7 com imagem do D6 vai à Joana com o mesmo SHA-256 e é confirmado pelo DEM) (saída em `../../saidas/saida-encaixe-sol-v14.txt`).

## Atualização para a v14 @96ee6e3 e o D4 v4 @9835cf8
- O patch foi gerado de novo sobre 96ee6e3 (`git apply --check` limpo). As 4 edições são as mesmas.
- O rascunho do D7 (`paineis/estudio-rascunho.js`) segura o conteúdo do D6 até o Motor responder. Quando o pedido vai à Joana, o encaixe confirma o rascunho pelo DEM. Usa só a API pública `EstudioRascunho.chave/pendentes` e `SOL_VISUAL`. O que não estava na caixa de texto continua guardado.
- Ligar (`data-ligado="1"`) só depois de a função `estudio-joana` estar no ar (ver `../implantacao/ROTEIRO-1o-TESTE-REAL.md`).

## C-7 (21/12/2026, integração D1 × D4 × D7)

O envio guardado por queda de rede volta **sozinho** quando a rede volta (evento `online` e a cada 15 s), com a mesma chave (o D4 não duplica); o mesmo texto tocado de novo logo depois também reaproveita a chave. A página recebe `window` → `sol-canal-joana:reenvio` com `detail = [{ ok, protocolo, chave, texto }]`: **a SOL do D7 deve, nesse evento, limpar a caixa de texto e mostrar "Registrado para a Joana com o protocolo …"** (a conversa do D5 passa a acompanhar). Prova: `integracao-d1d4d7`, I-07 com `D8_ENCAIXE=novo`.

**Continuação C-7 com anexos (21/12/2026, ramo `claude/d8-encaixe-c7-anexos`)**: o reenvio nunca manda uma mensagem sem o anexo dela. Os bytes ficam só na memória da página (30 min), nunca no aparelho. Se a página foi fechada ou atualizada, a mensagem fica parada e a faixa fixa `#solJoanaReanexar` pede para anexar o mesmo arquivo de novo (ou Descartar). Envios guardados são por pessoa: outro login no mesmo aparelho não vê nem reenvia. API nova: `SolCanalJoana.descartar(chave)`; `pendentes()` traz `precisa_anexar` e `faltam`. Detalhes e evidências: `C7-ANEXOS.md`.
