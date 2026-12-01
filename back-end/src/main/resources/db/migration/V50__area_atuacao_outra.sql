-- Área de atuação "Outros": quem não encontra a sua área na lista escolhe "Outros" e escreve a
-- própria área. O texto fica só no perfil da pessoa (a lista de especialidades continua sendo
-- mantida pela administração) e é ele que aparece no perfil, no Explorar e nas recomendações.

ALTER TABLE perfil_usuario ADD COLUMN IF NOT EXISTS area_atuacao_outra VARCHAR(120);

INSERT INTO especialidade (nome_especialidade)
SELECT 'Outros'
WHERE NOT EXISTS (SELECT 1 FROM especialidade WHERE lower(trim(nome_especialidade)) = 'outros');
