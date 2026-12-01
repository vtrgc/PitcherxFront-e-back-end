-- Cidade no endereço: o perfil passa a mostrar "Cidade, UF" na localização. A coluna já existia
-- em bancos criados com ddl-auto (o modelo Endereco a declarava), mas nenhuma migration a criava
-- e a API não a recebia nem devolvia. Endereços antigos ficam sem cidade (o perfil mostra o
-- estado) até a pessoa salvar o endereço de novo.

ALTER TABLE endereco ADD COLUMN IF NOT EXISTS cidade VARCHAR(120);
