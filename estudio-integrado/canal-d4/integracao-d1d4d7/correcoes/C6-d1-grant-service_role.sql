-- C-6 (proposta ao D1): concessão EXPLÍCITA. A v1.1 só revoga de public/anon/authenticated e conta com o privilégio padrão do
-- Supabase para o service_role. Se o lote P1 do D3 (privilégios padrão do public) for aplicado, a função perde a trava e a
-- recuperação. No laboratório (PG16 puro) a concessão foi feita à mão por isso (bin/banco-integrado.sh).
grant execute on function public.joana_integral_trava(text, jsonb), public.joana_integral_recuperar() to service_role;
