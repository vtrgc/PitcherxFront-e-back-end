-- Verificação de identidade com documentos: tipo de cadastro e vários arquivos por envio.

-- Pessoa física ou empresa (pessoa jurídica). Nulo nas contas criadas antes desta versão.
ALTER TABLE usuario ADD COLUMN IF NOT EXISTS tipo_cadastro VARCHAR(20);
ALTER TABLE usuario DROP CONSTRAINT IF EXISTS chk_usuario_tipo_cadastro;
ALTER TABLE usuario ADD CONSTRAINT chk_usuario_tipo_cadastro
    CHECK (tipo_cadastro IS NULL OR tipo_cadastro IN ('PESSOA_FISICA', 'EMPRESA'));

-- Documentos do envio atual (um registro por arquivo). Os arquivos ficam em um diretório
-- privado (app.upload.documentos-dir), fora da pasta pública de uploads: só o próprio usuário e
-- a administração os leem, por GET /usuario/{id}/documentos-identidade/{idDocumento}/arquivo.
CREATE TABLE IF NOT EXISTS documento_identidade (
    id_documento   BIGSERIAL PRIMARY KEY,
    usuario_id     BIGINT       NOT NULL REFERENCES usuario (id_usuario) ON DELETE CASCADE,
    categoria      VARCHAR(30)  NOT NULL,
    nome_arquivo   VARCHAR(80)  NOT NULL UNIQUE,
    nome_original  VARCHAR(255),
    tipo_conteudo  VARCHAR(60)  NOT NULL,
    tamanho_bytes  BIGINT       NOT NULL,
    data_envio     TIMESTAMP(6) WITH TIME ZONE NOT NULL,
    CONSTRAINT chk_documento_identidade_categoria CHECK (categoria IN
        ('FRENTE', 'VERSO', 'DOCUMENTO_COMPLETO', 'CARTAO_CNPJ', 'CONTRATO_SOCIAL', 'OUTRO'))
);

CREATE INDEX IF NOT EXISTS idx_documento_identidade_usuario ON documento_identidade (usuario_id);
