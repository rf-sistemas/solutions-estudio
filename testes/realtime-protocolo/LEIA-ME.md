# Erro "invalid column for filter protocolo" (D8, 26/12/2026)

**Causa.** `paineis/estudio-joana-rapida.js` entregava o login ao supabase-js só por `realtime.setAuth(token)`. O supabase-js 2.120.0 trata o próprio
`accessToken` como fonte da verdade: depois da primeira inscrição aceita ele relê o login pela sessão dele, que a página não usa, e volta à chave pública.
As inscrições seguintes (outra conversa, mensagem nova, volta de queda) iam como `anon`. `anon` não lê `joana_memoria.rascunhos`, então
`realtime.subscription_check_filters()` recusa o filtro. A coluna existe e a permissão do banco está certa: **não** dar leitura a `anon`.

**Correção.** O cliente nasce com `accessToken: () => login atual da pessoa` (o mesmo desenho de `aviso-imediato.js`). Banco, tabela, RLS e função não mudam.

**Prova.** `bash testes/realtime-protocolo/rodar.sh` (cerca de 3 min; docker, node 20+, playwright). Realtime v2.196.0 e Postgres 17.6.1.141 do Supabase em
contêineres descartáveis, `index.html` deste ramo no Chromium, dados fictícios. Compara o módulo publicado (`c91f753`) com o corrigido.
Saída: `saidas/realtime-protocolo.txt`.

**Diferenças para o HML.** A versão do serviço Realtime hospedado não é visível daqui. A tradução da chave pública para `anon`, que lá é do serviço,
aqui é feita pelo servidor do teste; as mensagens do canal passam sem mudança. `auth.uid()` foi igualada à do HML.

**Limite conhecido, não alterado.** A tela marca o canal como inscrito mesmo quando o banco recusa (a recusa vem depois, na mensagem `system`).

**Voltar atrás.** Reverter o commit; nada mais depende dele.
