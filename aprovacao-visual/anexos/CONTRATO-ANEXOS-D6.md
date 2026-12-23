# Etapa 6 · Integridade de imagens, áudios e anexos — contrato `sol.anexos-d6/1`

Demanda nº 20, etapa 6 (D6). Resolve **só** os achados do componente do D6 no parecer do D5 (`solutions-tests@1dacd07`, `validacao/d5-integracao-aba1ad3/PARECER.md`):

| Achado | O que era | Como ficou |
|---|---|---|
| **G-3** (ALTO) | A mensagem que o D6 entrega ao Estúdio (`{mensagem, texto, imagem, audio, duracao, hash_marcada}`) passada ao `deMensagemD6` do D4 virava **só texto**; o pacote do canal (`tipo:"pacote"`) vinha **sem imagens** (`ref:`) → 422. | O D6 passa a mandar, logo depois da mensagem de sempre, o evento **`anexos`** com o pacote `sol.anexos-d6/1` (original, recorte, marcada, áudio, texto, projeto e versão), e converte para os **dois** formatos que o D4 já lê, sem alterar o D4. O pacote do canal aceita `comImagens:true`. |
| **G-10** (BAIXO) | O D6 calculava o SHA-256 sobre o **texto do data URL**; o D4 e o D8 conferem os **bytes**. | O D6 calcula sobre os **bytes do arquivo** (marcação, captura, áudio, print). Registros anteriores continuam válidos: `conferirHash` reconhece os dois e diz qual (`bytes` ou `legado_texto`). |

Referências lidas (sem alterar): D4 `be0b5be` (`joana-estudio-d4/adaptador/canal-joana-d4.mjs`, `CONTRATO-JOANA-ESTUDIO-2.0.md` §1–2), D8 `d65ff96` (`estudio-integrado/cliente-estudio.js` `Anexos`, `estudio-integrado.js` `ligarPonteD6`), SOL v12 `aba1ad3` (main; já traz o D6 das etapas 3–4 com ajustes do D7 em `prototipo/index.html` e `captura/index.html`). Posterior conferido: `claude/d7-sol-v13-modos @1781d41` (SOL v13 do D7, ainda fora do main). D4 e D8 sem mudanças depois das referências.

## 1. O que a captura e a marcação produzem (conferido no código e no navegador)

| Origem | Evento (`postMessage`, origem fixa) | Conteúdo | Antes da etapa 6 | Agora |
|---|---|---|---|---|
| Marcação (`prototipo/`) | `sol-d6` · `mensagem` | `{revisao, mensagem, autor, texto (≤4000), imagem (PNG data URL), hash_marcada, versao, rotulo, audio (data URL), duracao}` | hash sobre o texto; sem a original; texto cortado em 4000 sem aviso | **igual** (ninguém que já lê quebra) + hash dos bytes |
| Marcação | `sol-d6` · **`anexos`** (novo) | pacote `sol.anexos-d6/1` | — | original + marcada + áudio + texto inteiro + projeto + versão marcada |
| Marcação | `sol-d6` · `pacote` (resposta a `{tipo:"pacote"}`) | `sol.aprovacao-visual/1` | imagens como `ref:` | `{tipo:"pacote", comImagens:true}` → envios e áudios com conteúdo |
| Captura (`captura/`) | `sol-d6-captura` · `pedido` | `sol.captura/1` `{texto (≤4000), projeto, versao, url, anexos:[{tipo: captura\|regiao\|marcada\|print\|imagem\|audio, nome, hash, dados, duracao, origem}]}` | hash sobre o texto | **igual** + hash dos bytes |
| Captura | `sol-d6-captura` · **`anexos`** (novo) | pacote `sol.anexos-d6/1` | — | todos os anexos do pedido + texto inteiro |

As pontes que o D7 já integrou (`d6-no-estudio.js`, `captura-no-estudio.js`) **não mudam**: elas já repassam todo evento como `CustomEvent` no Estúdio → **`d6:anexos`** e **`captura:anexos`** chegam sozinhos.

## 2. Formato `sol.anexos-d6/1`

```js
{ formato: "sol.anexos-d6/1", origem: "marcacao"|"captura", autor, criado_em,
  projeto: "EXE", versao: "12",                       // projeto e versão de referência (captura); na marcação a versão vem em referencia
  referencia: { revisao, mensagem, versao_d6, rotulo, hash_versao } | { url, fonte },
  texto,                                               // até 3 800 caracteres (o D4 junta "[projeto …, versão …]" e corta em 4 000)
  texto_integral: "A4" | null,                         // texto maior: vai inteiro como anexo texto-completo.txt
  anexos: [{ id: "A1", papel: "original"|"recorte"|"marcada"|"audio"|"texto"|"print"|"imagem", papeis: [...],
             nome, tipo /* pelo CONTEÚDO */, tamanho /* bytes */, sha256 /* hex dos bytes */, hash: "sha256:<hex>",
             dados /* data URL base64, bytes originais */, duracao?, largura?, altura?, regiao?,
             hash_original? /* recorte/marcada → "sha256:" dos bytes da original */, original? /* id */,
             hash_registrado? /* o hash que o D6 tinha antes, se era outro: {hash, metodo: "legado_texto"|"nao_confere"} */ }],
  preservados: [{ papel, nome, codigo, motivo, dados /* conteúdo intacto */, hash_registrado }],
  avisos: [{ codigo, texto, papel?, anexo?, status? }],
  completo: true|false,                                // false = algo ficou em preservados (com aviso)
  publicacao_autorizada: false }
```

**Regras (testadas):**
- **SHA-256 dos bytes**, hexadecimal — o mesmo número que o D4 devolve em `POST /estudio/v1/anexos` e que o D8 grava em `Anexos.guardar`.
- **Tipo pelo conteúdo** (primeiros bytes): PNG, JPEG, WebP, GIF, PDF, texto, WebM, Ogg, MP4/M4A, MP3, WAV — a lista do D4. Rótulo errado com conteúdo aceito: o tipo é corrigido, os bytes não mudam, aviso `tipo_corrigido`.
- **Nada some em silêncio.** Vão para `preservados`, com o conteúdo original e aviso claro na tela: base64 inválido ou cortado, PNG/JPEG/GIF sem o fim, arquivo vazio, só referência (`ref:`), formato não aceito (inclusive **SVG**, que é o formato das telas de exemplo), conteúdo que não combina com o papel, mais de 25 MB.
- **Duplicados** (mesmos bytes): um arquivo só, com os papéis somados (`papeis`) e aviso `duplicado`.
- **Limites:** 25 MB por arquivo (`preservados`, 413); mais de 10 anexos → aviso e `dividir(pacote)` em mensagens de até 10 (a original na 1ª), nenhuma imagem fica de fora; texto acima de 3 800 → anexo `texto-completo.txt`; áudio sem duração ou acima de 600 s → aviso (o arquivo segue inteiro).
- **Recorte e marcada** apontam para a original pelos bytes (`hash_original`, `original`). Sem a original no pacote, vale o hash informado e há aviso `sem_original`.
- `publicacao_autorizada` é sempre `false`.

## 3. Para o D7 (SOL) — usar os adaptadores do D4 que já existem

```js
// pacote vindo da marcação ou da captura
document.addEventListener("d6:anexos", ev => enviarAoCanal(ev.detail));
document.addEventListener("captura:anexos", ev => enviarAoCanal(ev.detail));
async function enviarAoCanal(pacote) {
  const I = window.IntegridadeAnexosD6;
  if (!(await I.conferirPacote(pacote)).ok) return aviso("Anexos alterados no caminho; nada enviado.");
  if (!pacote.completo) aviso(I.resumoAvisos(pacote));                   // o que ficou preservado, com o motivo
  for (const parte of I.dividir(pacote))                                   // ≤ 10 anexos por mensagem
    await canal.enviar({ projeto, pessoa, chave, d6: { pedido: I.paraPedidoD4(parte) } });   // D4: dePedidoCapturaD6 (todos os papéis)
}
// conferência explícita antes de subir (opcional): await I.entregarD4(dePedidoCapturaD6, parte) → 409 se faltar ou mudar 1 byte
// caminho antigo do D4 (deMensagemD6): const { mensagem, pacote: p, fora } = I.paraMensagemD4(pacote) — leva marcada + áudio;
//   o que esse caminho não conhece volta em `fora` (nunca some) e deve ir por paraPedidoD4.
```

Na SOL publicada (v12) a conversa ainda manda ao Motor (G-1/G-2 são do D7/D4): este pacote é **o que** enviar quando o canal for ligado; ele não envia nada sozinho.

## 4. Para o D8 — `ClienteEstudio.Anexos` (sem mudar o D8)

```js
const metas = await IntegridadeAnexosD6.entregarD8(ClienteEstudio.Anexos, pacote);   // grava cada arquivo e confere SHA-256 + tamanho (409 se não bater)
// ou: for (const f of IntegridadeAnexosD6.paraArquivosD8(pacote)) await Anexos.guardar(f.arquivo, f.print);
```
Observação ao D8 (não alterado aqui): `ligarPonteD6` lê as imagens da bolha e deixa o áudio fora ("fica no D6"), descarta em silêncio o que não for imagem e corta em 10. Com `d6:anexos`/`captura:anexos` + `paraArquivosD8`, áudio, texto inteiro e as partes acima de 10 entram também.

## 5. Arquivos do delta

| Arquivo | Mudança |
|---|---|
| `aprovacao-visual/anexos/integridade-anexos.js` | **novo** (UMD, sem dependências; `window.IntegridadeAnexosD6`) |
| `aprovacao-visual/prototipo/index.html` | carrega o módulo; `sha256()` dos bytes; evento `anexos` depois da `mensagem`; `pacote` com `comImagens` |
| `aprovacao-visual/captura/index.html` | carrega o módulo; evento `anexos` depois do `pedido` (texto inteiro) |
| `aprovacao-visual/captura/captura-tela.js` | `sha256()` dos bytes |
| `index.html` (SOL) | **+1 linha**: `<script src="aprovacao-visual/anexos/integridade-anexos.js">` antes da ponte do D6 |

Tudo num só patch contra a SOL publicada: `aprovacao-visual/integracao/sol-v12-anexos.patch` (aplica na v12 `aba1ad3` **e** na v13 `1781d41`; já considera as mudanças do D7 nos arquivos do D6). A comparação aprovada (etapa 5) **não muda** (ela tem o próprio hash de identidade das telas, que não viaja como anexo).

## 6. Integração, testes e reversão (D7)

```bash
git fetch origin claude/d6-integridade-anexos
git show origin/claude/d6-integridade-anexos:aprovacao-visual/integracao/sol-v12-anexos.patch > /tmp/sol-v12-anexos.patch
git apply --check /tmp/sol-v12-anexos.patch && git apply /tmp/sol-v12-anexos.patch          # na SOL (main ou v13)
# ensaio completo (roda a partir do ramo do D6 e monta sozinho uma cópia descartável da SOL; nada é enviado):
git worktree add /tmp/d6 origin/claude/d6-integridade-anexos && cd /tmp/d6
bash aprovacao-visual/integracao/ensaiar-sol-v12-anexos.sh origin/main                       # → ENSAIO OK (ou origin/claude/d7-sol-v13-modos)
# reversão:
git apply -R /tmp/sol-v12-anexos.patch                                                       # a SOL volta byte a byte (o ensaio confere)
```

| Teste | Onde | Resultado |
|---|---|---|
| Núcleo dos anexos, com os adaptadores **reais** do D4 (lidos do git) | `teste/anexos.test.mjs` | 12/12 |
| Navegador: marcação e captura reais, D8 real (`Anexos.guardar/ler`) | `teste/anexos-e2e.mjs` | 6/6 |
| Estúdio integrado (cópia da SOL + patch) | `anexos-e2e.mjs --so-sol` | 2/2 |
| Mutações (16 regras novas: M63–M78) | `teste/mutacoes.sh` | 78/78 |
| Ensaio na SOL v12 e na v13 do D7 (painéis, integração visual, conta, modos) | `integracao/ensaiar-sol-v12-anexos.sh` | ENSAIO OK × 2 |

Prova de bytes iguais (item 7): N03/N04/N05/N08 (saída de `dePedidoCapturaD6`/`deMensagemD6` decodificada → SHA-256 igual ao do pacote), N09 (`criarCanalJoanaD4.enviar` → o corpo que chegaria a `/estudio/v1/anexos` tem o mesmo SHA-256 e tamanho), A05 (D8 grava e lê de volta os mesmos bytes no IndexedDB), N10 (1 bit trocado ou 1 anexo perdido → 409).

## 7. Limites desta etapa
Sem banco, servidor, fila, armazenamento central ou tela nova. Nenhum arquivo do D4, D7 ou D8 alterado. Ligar o canal (G-1, G-2), a fila (G-4) e a versão no pedido ao Motor (G-9) continuam com o D7/D4. Teste com a rota real do D4 e no aparelho: P-05.
