-- Aceite dos termos de postagem definidos pela administração. Antes da primeira publicação o
-- usuário precisa aceitar os termos vigentes; a data do aceite fica registrada aqui. Contas
-- antigas ficam sem aceite e o pedido aparece na próxima vez que forem publicar.

ALTER TABLE usuario ADD COLUMN IF NOT EXISTS data_aceite_termos_postagem TIMESTAMP;
