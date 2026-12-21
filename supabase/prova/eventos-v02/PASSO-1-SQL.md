# Passo 1 · aplicar o SQL da v0.2 no HML (D1, 21/12/2026) — aguardando autorização do Renato

**O que faz:** acrescenta à função `public.prova_eventos` três operações (`emitir_estudio`, `pendentes`, `mensagem`) e cria `public.prova_eventos_ciclo()`.

**O que não faz:**
- não liga agenda nenhuma;
- não muda a Edge (que continua na v0.1);
- não emite evento;
- não toca no canal do D4 (`estudio_joana`) nem na assinatura da P0.

As operações da P0 ficam **iguais**: a comparação local mostra só a linha do `declare` ganhando uma variável, mais 34 linhas novas.

Arquivo: `supabase/prova/prova_eventos_v02.sql` @ `35f887c` · sha256 `680fee74f5223552dfa4b6af0eac7e1453e312fe98ee4e31d7c1a7ca82ff21c3`

## 1a. Conferir antes (só leitura) — esperado entre parênteses
```sql
select md5(pg_get_functiondef('public.prova_eventos(text,jsonb)'::regprocedure)) = 'a3ac9e0628afbf00d963fa479394b0d3' p0_intacta,   -- (true)
  to_regprocedure('public.prova_eventos_ciclo()') is null v02_ausente,                                                                  -- (true)
  (select count(*) from prova_eventos.assinaturas where cancelada_em is null) assinaturas_ativas,                                     -- (1: sub_ce21…)
  (select count(*) from prova_eventos.envios) envios,                                                                                   -- (7)
  (select public.estudio_joana('versao','{}'::jsonb)->>'contrato') canal_d4;                                                            -- (estudio_joana/4)
```

## 1b. Aplicar (★ Renato autoriza)
Conteúdo de `supabase/prova/prova_eventos_v02.sql` @ `35f887c` (sha256 acima).

## 1c. Conferir depois (só leitura; nada é gravado)
```sql
select to_regprocedure('public.prova_eventos_ciclo()') is not null ciclo_criado,                       -- (true)
  public.prova_eventos('emitir_estudio','{}'::jsonb) emitir,                                           -- ({"envios": []}: ninguém assina o evento do Estúdio ainda)
  public.prova_eventos('pendentes','{}'::jsonb) pendentes,                                             -- ({"envios": []}: os 7 envios da P0 já foram entregues)
  (select count(*) from prova_eventos.assinaturas where cancelada_em is null) assinaturas_ativas,      -- (1, a mesma)
  (select count(*) from prova_eventos.envios) envios,                                                  -- (7, os mesmos)
  has_function_privilege('anon','public.prova_eventos_ciclo()','execute') anon_ciclo,                  -- (false)
  has_function_privilege('anon','public.prova_eventos(text,jsonb)','execute') anon_funcao;             -- (false)
```

## Volta do passo 1 (exata)
1. `drop function if exists public.prova_eventos_ciclo();`
2. `eventos-v02/volta-exata-prova_eventos-hml.sql`: a função **como está no ar hoje**, e o md5 volta a `a3ac9e06…`.

## Próximos passos (depois deste)
2. Publicar o wrapper `@3ff0307`.
3. A Joana assina `solutions.estudio.mensagem` no ChatGPT.
4. Ligar a agenda.
5. Teste do Renato.

Cada um sai com a sua conferência, como no roteiro. A assinatura da P0 continua: o ChatGPT a renova sozinho até as 10:48 UTC de hoje.
