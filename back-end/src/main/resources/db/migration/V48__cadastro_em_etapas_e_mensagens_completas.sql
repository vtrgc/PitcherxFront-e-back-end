-- Cadastro em etapas: tentativas de código de verificação (o código é cancelado após 5 erros).
ALTER TABLE usuario ADD COLUMN IF NOT EXISTS tentativas_codigo_verificacao INTEGER NOT NULL DEFAULT 0;

-- "Visto por último" nas mensagens.
ALTER TABLE usuario ADD COLUMN IF NOT EXISTS ultimo_acesso TIMESTAMP(6) WITH TIME ZONE;

-- Mensagens: entrega (segundo tique), resposta a outra mensagem e fotos.
ALTER TABLE mensagem ADD COLUMN IF NOT EXISTS data_entrega TIMESTAMP(6) WITH TIME ZONE;
ALTER TABLE mensagem ADD COLUMN IF NOT EXISTS resposta_a_id BIGINT REFERENCES mensagem (id_mensagem);
ALTER TABLE mensagem ADD COLUMN IF NOT EXISTS url_imagem VARCHAR(500);

-- Mensagens antigas já lidas contam como entregues.
UPDATE mensagem SET data_entrega = COALESCE(data_leitura, data_envio) WHERE lida = TRUE AND data_entrega IS NULL;

-- Reações com emoji (uma por pessoa e mensagem).
CREATE TABLE IF NOT EXISTS mensagem_reacao (
    id_reacao   BIGSERIAL PRIMARY KEY,
    mensagem_id BIGINT      NOT NULL REFERENCES mensagem (id_mensagem),
    usuario_id  BIGINT      NOT NULL REFERENCES usuario (id_usuario),
    emoji       VARCHAR(32) NOT NULL,
    data_reacao TIMESTAMP(6) WITH TIME ZONE NOT NULL,
    CONSTRAINT uk_reacao_mensagem_usuario UNIQUE (mensagem_id, usuario_id)
);

CREATE INDEX IF NOT EXISTS idx_mensagem_reacao_mensagem ON mensagem_reacao (mensagem_id);
