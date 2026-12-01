-- Valor acordado na negociação, gravado no contrato pelo servidor (antes o contrato não tinha valor
-- e dependia da proposta, que podia mudar).
ALTER TABLE contrato ADD COLUMN IF NOT EXISTS valor_contrato DECIMAL(19, 2);

-- As colunas contrato.id_proposta e proposta.status_proposta são criadas pelo Hibernate
-- (ddl-auto=update), que roda depois do Flyway: num banco novo ainda não existem aqui.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_name = 'contrato' AND column_name = 'id_proposta') THEN
        UPDATE contrato c
           SET valor_contrato = p.valor_proposta
          FROM proposta p
         WHERE c.id_proposta = p.id_proposta
           AND c.valor_contrato IS NULL;
    END IF;

    -- Negociações que ficaram travadas no fluxo antigo (proposta parada em PENDENTE embora os termos
    -- já estivessem fechados por uma contraproposta aceita ou formalizados num contrato), sem
    -- contraproposta em aberto: passam para ACORDADA, a etapa de formalização do contrato.
    IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_name = 'proposta' AND column_name = 'status_proposta')
       AND EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_name = 'contrato' AND column_name = 'status_contrato') THEN
        UPDATE proposta p
           SET status_proposta = 'ACORDADA'
         WHERE p.status_proposta = 'PENDENTE'
           AND NOT EXISTS (SELECT 1 FROM contra_proposta cp
                            WHERE cp.proposta_id = p.id_proposta AND cp.status_contra_proposta = 'PENDENTE')
           AND (EXISTS (SELECT 1 FROM contra_proposta cp
                         WHERE cp.proposta_id = p.id_proposta AND cp.status_contra_proposta = 'ACEITA')
                OR EXISTS (SELECT 1 FROM contrato c WHERE c.id_proposta = p.id_proposta));

        -- No fluxo antigo o "aceite" do contrato era do autor e não concluía nada (sem sócio, sem
        -- arrecadado). Contratos aceitos de propostas ainda não concluídas voltam para PENDENTE
        -- para o criador do projeto fazer a confirmação, que agora conclui a negociação.
        UPDATE contrato c
           SET status_contrato = 'PENDENTE'
          FROM proposta p
         WHERE c.id_proposta = p.id_proposta
           AND c.status_contrato = 'ACEITE'
           AND p.status_proposta = 'ACORDADA';
    END IF;
END $$;
