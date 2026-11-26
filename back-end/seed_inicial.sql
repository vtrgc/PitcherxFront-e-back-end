-- =====================================================================
-- PitcherX - Seed inicial (dados de catálogo)
--
-- Popula as tabelas de domínio necessárias para o cadastro de usuários
-- e o preenchimento do perfil. NÃO cria usuários, projetos nem postagens.
--
-- Rode DEPOIS de iniciar o back-end (o Hibernate cria as tabelas no start).
-- Atenção: com spring.jpa.hibernate.ddl-auto=create, o banco é recriado a
-- cada inicialização, então este script precisa ser rodado de novo.
--
-- O script é idempotente: pode ser executado várias vezes sem duplicar dados.
-- Exemplo:  psql -h localhost -p 5434 -U postgres -d pitcherx -f seed_inicial.sql
-- =====================================================================

BEGIN;

-- ---------------------------------------------------------------------
-- ROLE (também criada pelo DataInitializer; aqui por segurança)
-- Valores válidos: enum RoleType
-- ---------------------------------------------------------------------
INSERT INTO role (nome_role)
SELECT v.nome FROM (VALUES ('ADMIN'), ('EMPRESA'), ('USUARIO')) AS v(nome)
WHERE NOT EXISTS (SELECT 1 FROM role r WHERE r.nome_role = v.nome);

-- ---------------------------------------------------------------------
-- NIVEL_CONTA (OBRIGATÓRIO para o cadastro: o usuário novo recebe INICIANTE)
-- Valores válidos: enum NivelConta.NivelContaNome
-- ---------------------------------------------------------------------
INSERT INTO nivel_conta (nome, descricao, ordem)
SELECT v.nome, v.descricao, v.ordem FROM (VALUES
    ('INICIANTE',    'Conta recém-criada, dando os primeiros passos na plataforma.', 1),
    ('EXPLORADOR',   'Já interage com projetos e postagens e começa a criar conexões.', 2),
    ('PROFISSIONAL', 'Perfil completo, com participação ativa em projetos.', 3),
    ('ESPECIALISTA', 'Reconhecido pela comunidade em sua área de atuação.', 4),
    ('REFERENCIA',   'Referência na plataforma, com histórico consistente de projetos.', 5),
    ('ELITE',        'Nível máximo: membros de destaque e alto impacto.', 6)
) AS v(nome, descricao, ordem)
WHERE NOT EXISTS (SELECT 1 FROM nivel_conta n WHERE n.nome = v.nome);

-- ---------------------------------------------------------------------
-- TIPO_VINCULO (também criado pelo DataInitializer)
-- Valores usados pelo código: enum TipoVinculoEnum
-- ---------------------------------------------------------------------
INSERT INTO tipo_vinculo (nome_tipo_vinculo)
SELECT v.nome FROM (VALUES ('CRIADOR'), ('SOCIO'), ('INVESTIDOR'), ('VISUALIZADOR')) AS v(nome)
WHERE NOT EXISTS (SELECT 1 FROM tipo_vinculo t WHERE t.nome_tipo_vinculo = v.nome);

-- ---------------------------------------------------------------------
-- TIPO_CONTEUDO (também criado pelo DataInitializer)
-- Valores válidos: enum TipoConteudoEnum
-- ---------------------------------------------------------------------
INSERT INTO tipo_conteudo (nome_tipo_conteudo)
SELECT v.nome FROM (VALUES ('POSTAGEM'), ('COMENTARIO'), ('SUBCOMENTARIO'), ('PROJETO')) AS v(nome)
WHERE NOT EXISTS (SELECT 1 FROM tipo_conteudo t WHERE t.nome_tipo_conteudo = v.nome);

-- ---------------------------------------------------------------------
-- ESPECIALIDADE (OBRIGATÓRIA no perfil do usuário)
-- ---------------------------------------------------------------------
INSERT INTO especialidade (nome_especialidade)
SELECT v.nome FROM (VALUES
    ('Desenvolvimento de Software'),
    ('Desenvolvimento Front-end'),
    ('Desenvolvimento Back-end'),
    ('Desenvolvimento Mobile'),
    ('Ciência de Dados'),
    ('Inteligência Artificial'),
    ('DevOps e Cloud'),
    ('Segurança da Informação'),
    ('UX/UI Design'),
    ('Design Gráfico'),
    ('Gestão de Produtos'),
    ('Gestão de Projetos'),
    ('Marketing Digital'),
    ('Vendas e Comercial'),
    ('Finanças'),
    ('Contabilidade'),
    ('Direito Empresarial'),
    ('Recursos Humanos'),
    ('Engenharia'),
    ('Administração'),
    ('Empreendedorismo'),
    ('Investimentos e Venture Capital'),
    ('Sustentabilidade e ESG'),
    ('Saúde'),
    ('Educação')
) AS v(nome)
WHERE NOT EXISTS (SELECT 1 FROM especialidade e WHERE e.nome_especialidade = v.nome);

-- ---------------------------------------------------------------------
-- AREA
-- ---------------------------------------------------------------------
INSERT INTO area (nome_area, descricao_area)
SELECT v.nome, v.descricao FROM (VALUES
    ('Tecnologia',          'Software, hardware, internet, dados e inteligência artificial.'),
    ('Saúde',               'Saúde, bem-estar, medicina, biotecnologia e cuidados.'),
    ('Educação',            'Ensino, aprendizagem, capacitação e tecnologia educacional.'),
    ('Finanças',            'Serviços financeiros, pagamentos, crédito e investimentos.'),
    ('Agronegócio',         'Produção agrícola, pecuária e tecnologia aplicada ao campo.'),
    ('Varejo e Consumo',    'Comércio, e-commerce, bens de consumo e experiência do cliente.'),
    ('Sustentabilidade',    'Meio ambiente, energia limpa, reciclagem e economia circular.'),
    ('Indústria',           'Manufatura, automação industrial e cadeia de suprimentos.'),
    ('Mobilidade e Logística', 'Transporte, entregas, frotas e mobilidade urbana.'),
    ('Entretenimento e Mídia', 'Jogos, música, vídeo, conteúdo digital e eventos.'),
    ('Imobiliário e Construção', 'Construção civil, imóveis e cidades inteligentes.'),
    ('Social e Impacto',    'Projetos de impacto social, ONGs e inclusão.')
) AS v(nome, descricao)
WHERE NOT EXISTS (SELECT 1 FROM area a WHERE a.nome_area = v.nome);

-- ---------------------------------------------------------------------
-- SUB_AREA (vinculadas à área pelo nome)
-- ---------------------------------------------------------------------
INSERT INTO sub_area (nome_sub_area, descricao_sub_area, id_area)
SELECT v.nome, v.descricao, a.id_area
FROM (VALUES
    ('Tecnologia', 'SaaS',                     'Software oferecido como serviço.'),
    ('Tecnologia', 'Inteligência Artificial',  'Aprendizado de máquina, visão computacional e PLN.'),
    ('Tecnologia', 'Cibersegurança',           'Proteção de sistemas, redes e dados.'),
    ('Tecnologia', 'Internet das Coisas',      'Dispositivos conectados e sensores.'),
    ('Tecnologia', 'Aplicativos Mobile',       'Aplicações para smartphones e tablets.'),
    ('Saúde', 'Healthtech',                    'Tecnologia aplicada a serviços de saúde.'),
    ('Saúde', 'Telemedicina',                  'Atendimento médico a distância.'),
    ('Saúde', 'Bem-estar',                     'Saúde mental, atividade física e nutrição.'),
    ('Saúde', 'Biotecnologia',                 'Pesquisa e produtos de base biológica.'),
    ('Educação', 'Edtech',                     'Plataformas e ferramentas de ensino digital.'),
    ('Educação', 'Cursos Livres',              'Capacitação profissional e cursos rápidos.'),
    ('Educação', 'Ensino Corporativo',         'Treinamento e desenvolvimento em empresas.'),
    ('Finanças', 'Fintech',                    'Serviços financeiros digitais.'),
    ('Finanças', 'Meios de Pagamento',         'Carteiras digitais, maquininhas e PIX.'),
    ('Finanças', 'Insurtech',                  'Tecnologia aplicada a seguros.'),
    ('Finanças', 'Criptoativos',               'Blockchain e ativos digitais.'),
    ('Agronegócio', 'Agtech',                  'Tecnologia aplicada à produção agrícola.'),
    ('Agronegócio', 'Agricultura de Precisão', 'Uso de dados e sensores no campo.'),
    ('Agronegócio', 'Foodtech',                'Inovação na produção e distribuição de alimentos.'),
    ('Varejo e Consumo', 'E-commerce',         'Venda de produtos pela internet.'),
    ('Varejo e Consumo', 'Marketplace',        'Plataformas que conectam vendedores e compradores.'),
    ('Varejo e Consumo', 'Moda',               'Vestuário, acessórios e moda sustentável.'),
    ('Sustentabilidade', 'Energia Renovável',  'Energia solar, eólica e outras fontes limpas.'),
    ('Sustentabilidade', 'Reciclagem',         'Gestão de resíduos e reaproveitamento.'),
    ('Sustentabilidade', 'Cleantech',          'Tecnologias que reduzem impacto ambiental.'),
    ('Indústria', 'Indústria 4.0',             'Automação, robótica e fábricas inteligentes.'),
    ('Indústria', 'Cadeia de Suprimentos',     'Compras, estoque e gestão de fornecedores.'),
    ('Mobilidade e Logística', 'Logtech',      'Tecnologia para logística e entregas.'),
    ('Mobilidade e Logística', 'Mobilidade Urbana', 'Transporte compartilhado e micromobilidade.'),
    ('Entretenimento e Mídia', 'Games',        'Desenvolvimento e publicação de jogos.'),
    ('Entretenimento e Mídia', 'Streaming',    'Distribuição de áudio e vídeo sob demanda.'),
    ('Entretenimento e Mídia', 'Eventos',      'Produção e gestão de eventos.'),
    ('Imobiliário e Construção', 'Proptech',   'Tecnologia para o mercado imobiliário.'),
    ('Imobiliário e Construção', 'Construtech','Tecnologia para a construção civil.'),
    ('Social e Impacto', 'Negócios de Impacto','Empresas com propósito social ou ambiental.'),
    ('Social e Impacto', 'Inclusão e Diversidade', 'Iniciativas de acessibilidade e inclusão.')
) AS v(area, nome, descricao)
JOIN area a ON a.nome_area = v.area
WHERE NOT EXISTS (
    SELECT 1 FROM sub_area s WHERE s.nome_sub_area = v.nome AND s.id_area = a.id_area
);

-- ---------------------------------------------------------------------
-- TIPO_PROJETO
-- ---------------------------------------------------------------------
INSERT INTO tipo_projeto (nome_tipo_projeto, descricao_tipo_projeto)
SELECT v.nome, v.descricao FROM (VALUES
    ('Startup',             'Empresa em estágio inicial com modelo de negócio escalável.'),
    ('MVP',                 'Produto mínimo viável para validar uma ideia no mercado.'),
    ('Ideia',               'Conceito em fase de validação, ainda sem produto.'),
    ('Pequena Empresa',     'Negócio já em operação buscando crescimento.'),
    ('Projeto Social',      'Iniciativa sem fins lucrativos com foco em impacto social.'),
    ('Projeto Acadêmico',   'Projeto de pesquisa, TCC ou iniciação científica.'),
    ('Open Source',         'Projeto de código aberto mantido pela comunidade.'),
    ('Franquia',            'Modelo de negócio replicável por franqueados.'),
    ('Spin-off',            'Novo negócio derivado de uma empresa ou universidade.')
) AS v(nome, descricao)
WHERE NOT EXISTS (SELECT 1 FROM tipo_projeto t WHERE t.nome_tipo_projeto = v.nome);

-- ---------------------------------------------------------------------
-- RISCO_PROJETO (nome_risco é único)
-- ---------------------------------------------------------------------
INSERT INTO risco_projeto (nome_risco, descricao_risco)
SELECT v.nome, v.descricao FROM (VALUES
    ('Mercado',        'Incerteza sobre a demanda e a aceitação do produto pelo público-alvo.'),
    ('Financeiro',     'Possibilidade de falta de caixa ou de não atingir o retorno esperado.'),
    ('Técnico',        'Dificuldades de desenvolvimento, escalabilidade ou dependência tecnológica.'),
    ('Concorrência',   'Entrada de concorrentes ou presença de players consolidados.'),
    ('Regulatório',    'Mudanças em leis, normas ou exigência de licenças e certificações.'),
    ('Operacional',    'Falhas em processos, fornecedores ou logística.'),
    ('Equipe',         'Dependência de pessoas-chave ou dificuldade de contratação.'),
    ('Jurídico',       'Disputas contratuais, propriedade intelectual ou passivos legais.'),
    ('Reputacional',   'Danos à imagem da marca perante clientes e investidores.'),
    ('Macroeconômico', 'Efeitos de inflação, câmbio, juros e crises econômicas.')
) AS v(nome, descricao)
WHERE NOT EXISTS (SELECT 1 FROM risco_projeto r WHERE r.nome_risco = v.nome);

COMMIT;
