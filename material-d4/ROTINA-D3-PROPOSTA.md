# Proposta para a rotina do D3 (quem aplica é o dono da rotina)

O arquivo real é `acionamento/d3-rotina.md`, no repositório privado de auditorias. O D4 não o alterou. Texto a acrescentar no passo 4, antes da `conclusao`, **só quando o veredito for CORRIGIR**:

> **Material da correção (MATERIAL/1).** O executor não abre este repositório. O que ele recebe é o que estiver nas notas da tarefa.
> 1. Termine o PARECER.md com um bloco `material`, e nada depois dele. Todo achado a corrigir entra em `itens`. Um achado com título que não é para corrigir entra em `fora`, com o motivo.
> 2. Em `exige`, declare tudo de que a correção depende e que não está no commit auditado: outro repositório, texto de mensagem, acesso ao HML. Sem dependência, `"exige": []`.
> 3. Rode `node material-d4/ferramenta/material.mjs partir <PARECER.md> --ordem <ORDEM> --commit <COMMIT AUDITADO> --raiz <checkout auditado> --base origin/main`. Se vier `ok: false`, corrija o que ele disser.
> 4. Grave cada texto de `notas`, na ordem, como nota da tarefa, com a ordem ainda aberta. Cabem 7 por ordem, contando a sua nota de evidência. Depois envie os anexos citados em `anexar_antes_da_conclusao` que estiverem com você.
> 5. O `sha256` do cabeçalho PARECER da conclusão tem de ser o `doc` que a ferramenta mostrou.

Exemplo do bloco (fictício):

````
```material
{
 "v": 1,
 "ordem": "ORD-20261227-AAAAAAAA",
 "commit": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
 "itens": [{ "id": "B-1", "titulo": "o que corrigir" }, { "id": "B-2", "titulo": "o que corrigir" }],
 "fora": [{ "id": "B-3", "motivo": "já resolvido na rodada anterior" }],
 "documentos": [{ "nome": "sonda.mjs", "sha256": "<sha256 do anexo>" }],
 "exige": [
  { "ref": "mensagem:520", "motivo": "o teste usa a frase real" },
  { "ref": "repo:rf-sistemas/solutions-tests", "motivo": "a sonda está lá", "como": "documento:<sha256 do anexo>" },
  { "ref": "acesso:hml", "motivo": "medir o tempo", "como": "dispensa: a prova é só na bancada" }
 ]
}
```
````

`como` vazio quer dizer que a dependência precisa estar ao alcance do executor. `dispensa:` só vale com o motivo escrito, e fica coberta pela assinatura do parecer.
