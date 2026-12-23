# NZ1PNT — conferência C2 (parecer D3 909f273) no banco real e correções C7/C8

**D1 · 17/12/2026 ~21h30 (Bahia).** Banco real `lxotkjkthjviuectamtl`, **só leitura** (SELECT e a configuração pública do Auth). Nada foi alterado.

## C2 — resultado
| Item | Resultado | Evidência |
|---|---|---|
| (a) "Allow new users to sign up" desligado | ❌ **NÃO ATENDE** — cadastro público **aberto** | `GET /auth/v1/settings`: `disable_signup: false`; `mailer_autoconfirm: false` (cadastro novo precisa confirmar o e-mail); só o provedor e-mail ligado; anônimo desligado |
| (b) `public.operadores` sem comercial@ residual | ✅ | uma única linha: `renato.couto@rflogistica.com.br`, ativo, "Renato". `auth.users` não tem nenhuma conta comercial@ (0) |
| (c) `humano_por_email`/`pts_api` | ✅ | `public.pts_api(op text, p jsonb)`, md5 da definição `b93bfb1f42ed65abb8d8f883fca11888`. O ramo real é igual ao imitado nos testes: busca em `humanos_email`, `e_humano` e operador ativo com o mesmo e-mail, `limit 1`. Só a pts_api usa `humano_por_email`; o mapa aparece 1 vez; não usa `auth.jwt` |
| (d) literal `renato.couto@rflogistica.com.br` | ✅ (só o esperado) | **Funções, políticas, views e gatilhos: nenhum.** **pg_cron:** os 5 jobs ativos (pts-hml-motor, -vigia, -central, -central-funcao, -janela) não citam o literal. **pts_hml.config:** só `humanos_email`, que o SQL corrige |
| (e) `provider_id` = ID | ✅ | identidade email `provider_id = a8900fbb-9838-45cd-9c27-897ccb7837fb` = user_id |

Contexto: o Auth tem 2 contas (renato.couto@ e renato.couto+joana@), as duas confirmadas e criadas nos últimos 7 dias.

### O que falta para fechar a C2(a)
- **Ajuste:** o Renato desliga, no painel, Authentication → Sign In / Providers → **"Allow new users to sign up"**.
  - É configuração e não tem custo.
  - Não amplia permissão: ao contrário, fecha uma porta.
  - As contas são criadas pelo painel, então nada do Estúdio depende do cadastro público.
- **Volta:** religar a mesma opção.
- **Risco enquanto aberto:** baixo, porque o e-mail precisa ser confirmado. Mas o e-mail fabricado fica **livre** depois do SQL. Com a **v8.1** (C7), o login por usuário **nunca** tenta esse e-mail, e o T-1 deixa de existir.

## C7 — SOL v8.1 sem transição (preparada, não publicada)
- `conta.js`: `entrarComSenha` faz **uma** chamada, ao e-mail real do mapa. A 2ª tentativa no e-mail fabricado foi retirada (fecha T-1 e T-3).
- `index.html` **SOL v8.1**, `homologacao.html` **hml 8.1**; a red 2 não muda.
- Testes: PS-24 refeito. Uma conta criada no e-mail fabricado **não** entra como renato.couto; senha errada = 1 chamada.
- **Recomendação:** publicar **direto a v8.1** junto com o SQL, sem passar pela v8. A ordem fica:
  1. desligar o cadastro público;
  2. rodar o SQL;
  3. publicar a v8.1, logo em seguida.
- Entre o SQL e a publicação, a v7 no ar não entra com "renato.couto". Entra digitando `comercial@rflogistica.com.br`.

## C8 — semente corrigida (preparada)
- `supabase/schema.sql` semeia o operador com `comercial@rflogistica.com.br`, com comentário do porquê.
- O dado de demonstração do `index.html` também (nenhuma tela usa mais o e-mail fabricado; PS-29).

## Testes
- Telas: **29/29** (`saida-testes-v81.txt`).
- Mutações MU1, MU2 (transição de volta), MU4, MU5 e MU6 (semente de volta ao fabricado): todas pegas (`saida-mutacoes-v81-MU.txt`).
- SQL da correção inalterado: 11/11, já reproduzido pelo D3.

## Condições ainda abertas para autorizar a implantação conjunta
- **C1:** confirmação escrita do Renato de que `comercial@` é de uso **exclusivo** dele e tem verificação em duas etapas. Se não for, trocar por outra caixa exclusiva (1 linha no SQL e no mapa).
- **C2(a):** desligar o cadastro público (acima).
- **D3:** revisar só o delta da v8.1 (C7/C8), que é pequeno.
