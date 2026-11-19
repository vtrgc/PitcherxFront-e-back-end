# PitcherX - Backend

## Tecnologias Utilizadas

Este projeto utiliza as seguintes tecnologias e frameworks:

### Backend
- **Java 25** - Linguagem de programação principal
- **Spring Boot 4.0.5** - Framework para desenvolvimento de aplicações Java
- **Spring Data JPA** - Abstração para acesso a dados com JPA/Hibernate
- **PostgreSQL** - Banco de dados relacional
- **Flyway** - Controle de versão e migração do banco de dados
- **Spring Validation** - Validação de dados de entrada
- **Spring Mail** - Envio de emails
- **Lombok** - Redução de código boilerplate
- **MapStruct** - Mapeamento automático entre DTOs e entidades (mappers)
- **SpringDoc OpenAPI** - Documentação da API com Swagger UI

### Infraestrutura
- **Docker & Docker Compose** - Containerização e orquestração
- **Maven** - Gerenciamento de dependências e build

## Arquitetura

### Padrão Arquitetural
- **REST API** seguindo os **níveis de maturidade de Richardson**:
  - **Nível 0**: Uso de HTTP como transporte
  - **Nível 1**: Recursos identificados por URI
  - **Nível 2**: Uso correto dos verbos HTTP (GET, POST, PUT, DELETE)
  - **Nível 3**: HATEOAS (Hypermedia As The Engine Of Application State)

### Estrutura do Projeto
- **Controller**: Camada de apresentação e exposição da API REST
- **Service**: Camada de lógica de negócio
- **Repository**: Camada de acesso a dados
- **DTO**: Objetos de transferência de dados (Data Transfer Objects)
- **Mapper**: Mapeadores (MapStruct) para conversão entre DTOs e entidades
- **Model**: Entidades JPA
- **Config**: Configurações da aplicação

### Padrão de Mapeamento (MapStruct)
O projeto utiliza **MapStruct** para realizar o mapeamento automático entre DTOs e entidades:
- **toDTO()**: Converte uma entidade para DTO de resposta
- **toEntity()**: Converte um DTO de requisição para entidade
- **updateFromDTO()**: Atualiza uma entidade existente com dados de um DTO

## Como Executar

### Pré-requisitos
- Docker e Docker Compose instalados
- Maven 3.6+ (para build local)

### Executando com Docker Compose

1. **Clone o repositório e navegue até a pasta do backend:**
   ```bash
   cd PitcherX/BackEnd/pitcherx
   ```

2. **Execute o build do projeto:**
   ```bash
   mvn clean package -DskipTests
   ```

3. **Inicie os serviços com Docker Compose:**
   ```bash
   docker-compose up -d
   ```

4. **A aplicação estará disponível em:**
   - **API REST**: http://localhost:8080
   - **Documentação Swagger**: http://localhost:8080/swagger-ui/index.html

### Serviços no Docker Compose
- **Aplicação Spring Boot**: Porta 8080
- **Banco PostgreSQL**: Porta 5433 (internamente 5432)

### Parando os serviços
```bash
docker-compose down
```

### Executando Localmente (sem Docker)

1. **Certifique-se que o PostgreSQL está rodando localmente na porta 5432**

2. **Execute a aplicação:**
   ```bash
   mvn spring-boot:run
   ```

3. **Acesse a documentação em:** http://localhost:8080/swagger-ui/index.html

## Upload de imagens

As imagens são gravadas no filesystem configurado por `UPLOAD_DIR` e servidas sob `UPLOAD_BASE_PATH`, com URLs montadas a partir de `UPLOAD_BASE_URL`. Cada imagem pode ter até 10 MB e deve ser JPEG, PNG ou WebP; galerias aceitam de 1 a 10 arquivos. O tamanho máximo de uma requisição multipart é 100 MB.

- Foto do usuário: `POST /usuario/{id}/foto` e `DELETE /usuario/{id}/foto`, com o campo multipart `arquivo`.
- Banner do perfil: `POST /perfil-usuario/{id}/banner` e `DELETE /perfil-usuario/{id}/banner`, com o campo multipart `arquivo`.
- Galeria de postagem: `PUT /postagem/{id}/imagens` e `DELETE /postagem/{id}/imagens`.
- Galeria de projeto: `PUT /projeto/{id}/imagens` e `DELETE /projeto/{id}/imagens`.

Os endpoints de substituição de galeria recebem um campo multipart `arquivos` repetido uma vez por imagem. A ordem dos arquivos enviados define a ordem do carrossel. Somente o proprietário do conteúdo (ou um administrador) pode modificar imagens. Respostas de postagem e projeto incluem a lista `imagens` e mantêm os campos URL antigos apontando para a primeira imagem.

## Cadastro em etapas

A conta só fica ativa depois da aprovação da foto, então as etapas 2 e 3 não usam token:

1. `POST /usuario/cadastro-usuario` cria a conta (inativa) e envia um código de 6 dígitos por e-mail.
2. `POST /usuario/cadastro/verificar-email` `{ emailUsuario, codigoVerificacao }` confirma o e-mail. Depois de 5 códigos errados o código é cancelado (`CODIGO_BLOQUEADO`); `POST /usuario/cadastro/reenviar-codigo` `{ emailUsuario }` gera outro (responde 204 mesmo para e-mail inexistente).
3. `POST /usuario/cadastro/comprovante-identidade` (multipart `emailUsuario`, `senhaUsuario`, `arquivo`) envia a foto. É recusado com `EMAIL_NAO_VERIFICADO` enquanto a etapa 2 não for feita.
4. A administração aprova em `POST /usuario/admin/analise-identidade/{id}`. A fila (`GET /usuario/admin/identidade-pendentes`) só mostra quem já enviou a foto.

O login de uma conta inativa responde 400 com o `errorCode` da etapa pendente — `EMAIL_NAO_VERIFICADO`, `IDENTIDADE_NAO_ENVIADA`, `IDENTIDADE_EM_ANALISE`, `IDENTIDADE_REPROVADA` ou `CONTA_DESATIVADA` (só depois de a senha conferir) —, e o front retoma o cadastro de onde parou.

## Mensagens

Só entre conexões aceitas (em qualquer sentido); a regra é conferida no servidor a cada ação. Além de enviar, editar (15 min) e apagar:

- `GET /mensagem/contatos` — seguidores e pessoas seguidas com conexão aceita, com `online`, `ultimoAcesso` e a conversa existente.
- `POST /mensagem` aceita `respostaAId` (responder citando uma mensagem da mesma conversa).
- `POST /mensagem/imagem` (multipart `destinatarioId`, `arquivo`, `legenda?`, `chaveCliente?`, `respostaAId?`) — foto com legenda.
- `PUT /mensagem/{id}/reacao` `{ emoji }` e `DELETE /mensagem/{id}/reacao` — uma reação por pessoa; o mesmo emoji de novo remove.
- `POST /mensagem/conversas/{id}/digitando` — "digitando…" (vale ~6 s; o front repete enquanto a pessoa digita).
- Tiques: `dataEntrega` é preenchida quando o destinatário consulta as conversas ou o contador (`GET /mensagem/nao-lidas`); `lida`/`dataLeitura` quando ele abre a conversa.
- O histórico (`GET /mensagem/conversas/{id}/mensagens`) devolve também `participante` (online / visto por último) e `digitando`. A presença fica em memória (`PresencaService`): toda requisição autenticada conta como atividade, e o "visto por último" é gravado no máximo uma vez por minuto.