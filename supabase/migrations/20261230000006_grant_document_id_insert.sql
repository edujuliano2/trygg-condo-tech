-- Ajuste pós-homologação (Incremento 3): permite que o upload confirme o
-- documento usando o mesmo id gerado na preparação (usado no caminho do
-- Storage, no retorno ao cliente e no agendamento da indexação), evitando
-- divergência entre o id retornado e o id gerado pelo banco.
-- A RLS de condominium_documents continua exigindo is_condominium_member(condominium_id)
-- e o id não é atualizável por clientes (sem grant de UPDATE).

grant insert (id) on table public.condominium_documents to authenticated;
