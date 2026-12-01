    package com.pitcherx.controller;

    import com.pitcherx.dto.usuario.*;
    import com.pitcherx.dto.usuario.AnaliseIdentidadeDTO;
    import com.pitcherx.dto.usuario.ValidarCodigoVerificacaoRequestDTO;

    import com.pitcherx.dto.usuario.esqueciSenha.EsqueciSenhaRequestDTO;
    import com.pitcherx.dto.usuario.esqueciSenha.ResetarSenhaRequestDTO;
    import com.pitcherx.dto.usuario.esqueciSenha.ValidarTokenRequestDTO;
    import com.pitcherx.dto.usuario.login.LoginRequestDTO;
    import com.pitcherx.dto.usuario.login.LoginResponseDTO;
    import com.pitcherx.service.SenhaResetService;
    import com.pitcherx.service.UsuarioService;
    import io.swagger.v3.oas.annotations.Operation;
    import io.swagger.v3.oas.annotations.tags.Tag;
    import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import com.pitcherx.model.Usuario;

import java.util.List;

    @RestController
    @RequestMapping("/usuario")
    @Tag(name = "Usuario", description = "Endpoints relacionados a usuários")
    public class UsuarioController {

        private final UsuarioService usuarioService;
        private final SenhaResetService senhaResetService;

        public UsuarioController(UsuarioService usuarioService, SenhaResetService senhaResetService) {
            this.usuarioService = usuarioService;
            this.senhaResetService = senhaResetService;
        }

        @GetMapping
        @PreAuthorize("hasRole('ADMIN')")
        @Operation(description = "Este endpoint faz a listagem de todos os usuários.")
        public ResponseEntity<List<UsuarioResponseDTO>> getUsuario() {
            return ResponseEntity.status(HttpStatus.OK).body(usuarioService.listarUsuarios());
        }

        @GetMapping("/{id}")
        @PreAuthorize("permitAll()")
        @Operation(description = "Este endpoint faz a busca de usuário através do ID.")
        public ResponseEntity<UsuarioResponseDTO> getUsuarioById(@PathVariable Long id) {
            return ResponseEntity.status(HttpStatus.OK).body(usuarioService.buscarUsuarioPorId(id));
        }

        @PostMapping("/cadastro-usuario")
        @Operation(description = "Este endpoint faz o cadastro de usuário.")
        public ResponseEntity<UsuarioResponseDTO> saveUsuario(@Valid @RequestBody UsuarioRequestDTO usuarioRequestDTO) {
            UsuarioResponseDTO usuarioResponseDTO = usuarioService.criarUsuario(usuarioRequestDTO);
            return ResponseEntity.status(HttpStatus.CREATED).body(usuarioResponseDTO);
        }

        @PostMapping("/verificar-conta")
        @Operation(description = "Este endpoint verifica o código de verificação da conta do usuário.")
        public ResponseEntity<UsuarioResponseDTO> verificarConta(@Valid @RequestBody ValidarCodigoVerificacaoRequestDTO dto) {
            UsuarioResponseDTO usuarioResponseDTO = usuarioService.verificarConta(dto.getCodigoVerificacao());
            return ResponseEntity.status(HttpStatus.OK).body(usuarioResponseDTO);
        }

        /*
         * Cadastro em etapas, sem sessão (a conta só é ativada depois da aprovação da foto):
         *   1. POST /usuario/cadastro-usuario            → cria a conta e envia o código por e-mail
         *   2. POST /usuario/cadastro/verificar-email    → confirma o e-mail com o código
         *   3. POST /usuario/cadastro/comprovante-identidade → foto de verificação (exige a etapa 2)
         *   4. a administração aprova a foto e a conta é ativada
         */
        @PostMapping("/cadastro/verificar-email")
        @Operation(summary = "Confirmar o e-mail no cadastro (etapa 2, sem login)",
                description = "Confere o código enviado por e-mail. Após 5 erros o código é cancelado e é preciso pedir outro.")
        public ResponseEntity<UsuarioResponseDTO> verificarEmailCadastro(@Valid @RequestBody VerificarEmailCadastroRequestDTO dto) {
            return ResponseEntity.ok(usuarioService.verificarEmailCadastro(dto.emailUsuario(), dto.codigoVerificacao()));
        }

        @PostMapping("/cadastro/reenviar-codigo")
        @Operation(summary = "Pedir um novo código no cadastro (sem login)",
                description = "Responde 204 mesmo para e-mail inexistente ou já verificado (não revela quais e-mails têm conta).")
        public ResponseEntity<Void> reenviarCodigoCadastro(@Valid @RequestBody ReenviarCodigoCadastroRequestDTO dto) {
            usuarioService.reenviarCodigoCadastro(dto.emailUsuario());
            return ResponseEntity.noContent().build();
        }

        @PostMapping("/reenviar-codigo-verificacao")
        @PreAuthorize("isAuthenticated()")
        @Operation(description = "Gera e envia por e-mail um novo código de verificação para a conta logada (ainda não verificada).")
        public ResponseEntity<Void> reenviarCodigoVerificacao() {
            usuarioService.reenviarCodigoVerificacao();
            return ResponseEntity.noContent().build();
        }

        /* ========================================================================
           Documentos de verificação de identidade
           ------------------------------------------------------------------------
           Multipart: tipoCadastro (PESSOA_FISICA | EMPRESA), arquivos (repetido, um por arquivo:
           JPG, PNG, WEBP ou PDF, até 10 MB cada, no máximo 10) e categorias (repetido, na mesma
           ordem: FRENTE, VERSO, DOCUMENTO_COMPLETO, CARTAO_CNPJ, CONTRATO_SOCIAL ou OUTRO).
           O campo "arquivo" (único, sem tipo nem categoria) continua aceito para clientes antigos.
           ======================================================================== */

        @PostMapping(value = "/{id}/comprovante-identidade", consumes = "multipart/form-data")
        @PreAuthorize("hasRole('ADMIN') or #id == principal.idUsuario")
        @Operation(summary = "Enviar documentos de verificação de identidade (pessoa física ou empresa)")
        public ResponseEntity<UsuarioResponseDTO> enviarComprovanteIdentidade(
                @PathVariable Long id,
                @RequestParam(value = "tipoCadastro", required = false) String tipoCadastro,
                @RequestParam(value = "arquivos", required = false) List<MultipartFile> arquivos,
                @RequestParam(value = "categorias", required = false) List<String> categorias,
                @RequestParam(value = "arquivo", required = false) MultipartFile arquivo) {
            UsuarioResponseDTO response = usuarioService.enviarDocumentosIdentidade(
                    id, tipoCadastro, arquivosDoEnvio(arquivos, arquivo), categorias);
            return ResponseEntity.status(HttpStatus.OK).body(response);
        }

        /**
         * Conta nova (ou reprovada) ainda não consegue entrar — o login só vale depois da aprovação —,
         * então não tem token para usar o endpoint acima. Aqui ela envia os documentos confirmando
         * e-mail e senha. Só funciona enquanto a conta estiver inativa.
         */
        @PostMapping(value = "/cadastro/comprovante-identidade", consumes = "multipart/form-data")
        @Operation(summary = "Enviar documentos de verificação antes da aprovação (conta inativa, com e-mail e senha)")
        public ResponseEntity<UsuarioResponseDTO> enviarComprovanteAntesDoLogin(
                @RequestParam("emailUsuario") String emailUsuario,
                @RequestParam("senhaUsuario") String senhaUsuario,
                @RequestParam(value = "tipoCadastro", required = false) String tipoCadastro,
                @RequestParam(value = "arquivos", required = false) List<MultipartFile> arquivos,
                @RequestParam(value = "categorias", required = false) List<String> categorias,
                @RequestParam(value = "arquivo", required = false) MultipartFile arquivo) {
            UsuarioResponseDTO response = usuarioService.enviarDocumentosAntesDoLogin(
                    emailUsuario, senhaUsuario, tipoCadastro, arquivosDoEnvio(arquivos, arquivo), categorias);
            return ResponseEntity.status(HttpStatus.OK).body(response);
        }

        private static List<MultipartFile> arquivosDoEnvio(List<MultipartFile> arquivos, MultipartFile arquivo) {
            if (arquivos != null && !arquivos.isEmpty()) return arquivos;
            return arquivo == null ? List.of() : List.of(arquivo);
        }

        @GetMapping("/{id}/documentos-identidade")
        @PreAuthorize("hasRole('ADMIN') or #id == principal.idUsuario")
        @Operation(summary = "Listar os documentos de identidade enviados (dono ou admin)")
        public ResponseEntity<List<DocumentoIdentidadeDTO>> listarDocumentosIdentidade(@PathVariable Long id) {
            return ResponseEntity.ok(usuarioService.listarDocumentosIdentidade(id));
        }

        /**
         * Conteúdo de um documento. Os arquivos ficam fora da pasta pública: só chegam por aqui,
         * para o dono da conta ou a administração, e nunca vão para cache compartilhado.
         */
        @GetMapping("/{id}/documentos-identidade/{idDocumento}/arquivo")
        @PreAuthorize("hasRole('ADMIN') or #id == principal.idUsuario")
        @Operation(summary = "Abrir um documento de identidade (dono ou admin)")
        public ResponseEntity<org.springframework.core.io.Resource> abrirDocumentoIdentidade(
                @PathVariable Long id, @PathVariable Long idDocumento) {
            UsuarioService.ArquivoDocumentoIdentidade arquivo = usuarioService.abrirDocumentoIdentidade(id, idDocumento);
            org.springframework.http.ContentDisposition disposicao = org.springframework.http.ContentDisposition.inline()
                    .filename(arquivo.nomeOriginal() == null ? "documento" : arquivo.nomeOriginal(), java.nio.charset.StandardCharsets.UTF_8)
                    .build();
            return ResponseEntity.ok()
                    .contentType(org.springframework.http.MediaType.parseMediaType(arquivo.tipoConteudo()))
                    .header(org.springframework.http.HttpHeaders.CONTENT_DISPOSITION, disposicao.toString())
                    .header("X-Content-Type-Options", "nosniff")
                    .cacheControl(org.springframework.http.CacheControl.noStore().cachePrivate())
                    .body(new org.springframework.core.io.FileSystemResource(arquivo.caminho()));
        }

        /* ========================================================================
           NOVO: Análise de identidade (apenas admin)
           ======================================================================== */

        @GetMapping("/admin/identidade-pendentes")
        @PreAuthorize("hasRole('ADMIN')")
        @Operation(summary = "Listar contas com documentos de identidade aguardando análise, com os documentos (apenas admin)")
        public ResponseEntity<Page<IdentidadePendenteDTO>> listarPendentesIdentidade(
                @PageableDefault(page = 0, size = 20) Pageable pageable) {
            return ResponseEntity.ok(usuarioService.listarPendentesIdentidade(pageable));
        }

        @PostMapping("/admin/analise-identidade/{idUsuario}")
        @PreAuthorize("hasRole('ADMIN')")
        @Operation(summary = "Aprovar ou reprovar identidade de usuário (apenas admin)")
        public ResponseEntity<UsuarioResponseDTO> analisarIdentidade(
                @PathVariable Long idUsuario,
                @Valid @RequestBody AnaliseIdentidadeDTO dto,
                @AuthenticationPrincipal Usuario admin) {
            UsuarioResponseDTO response = usuarioService.analisarIdentidade(idUsuario, dto, admin);
            return ResponseEntity.status(HttpStatus.OK).body(response);
        }

        /* ========================================================================
           NOVO: Alterar nível de conta (apenas admin)
           ======================================================================== */

        @PutMapping("/admin/nivel-conta/{idUsuario}")
        @PreAuthorize("hasRole('ADMIN')")
        @Operation(summary = "Alterar nível de conta de um usuário (apenas admin)")
        public ResponseEntity<UsuarioResponseDTO> alterarNivelConta(
                @PathVariable Long idUsuario,
                @Valid @RequestBody NivelContaAlteracaoDTO dto,
                @AuthenticationPrincipal Usuario admin) {
            UsuarioResponseDTO response = usuarioService.alterarNivelConta(idUsuario, dto.nivelId(), admin);
            return ResponseEntity.status(HttpStatus.OK).body(response);
        }

        @PutMapping("/{id}")
        @PreAuthorize("hasRole('ADMIN') or #id == principal.idUsuario")
        @Operation(description = "Este endpoint faz a atualização de usuário através do ID.")
        public ResponseEntity<UsuarioResponseDTO> updateUsuario(@PathVariable Long id, @Valid @RequestBody UsuarioRequestDTO usuarioRequestDTO) {
            UsuarioResponseDTO usuarioResponseDTO = usuarioService.atualizarUsuario(id, usuarioRequestDTO);
            return ResponseEntity.status(HttpStatus.OK).body(usuarioResponseDTO);
        }

        @PutMapping("/ativar-desativar/{id}")
        @PreAuthorize("hasRole('ADMIN') or #id == principal.idUsuario")
        @Operation(description = "Este endpoint faz a ativação ou desativação de usuário através do ID.")
        public ResponseEntity<UsuarioResponseDTO> ativarDesativarUsuario(@PathVariable Long id) {
            return ResponseEntity.status(HttpStatus.OK).body(usuarioService.ativarDesativarUsuario(id));
        }

        @DeleteMapping("/{id}")
        @PreAuthorize("hasRole('ADMIN') or #id == principal.idUsuario")
        @Operation(description = "Este endpoint faz a exclusão de usuário através do ID.")
        public ResponseEntity<Void> deleteUsuario(@PathVariable Long id) {
            usuarioService.deletarUsuario(id);
            return ResponseEntity.status(HttpStatus.NO_CONTENT).build();
        }

        @PostMapping("/login")
        @Operation(description = "Este endpoint faz o login de usuário.")
        public ResponseEntity<LoginResponseDTO> login(@Valid @RequestBody LoginRequestDTO loginRequestDTO) {
            LoginResponseDTO loginResponseDTO = usuarioService.login(loginRequestDTO);
            return ResponseEntity.status(HttpStatus.OK).body(loginResponseDTO);
        }

        @PutMapping("/redefinir-senha/{id}")
        @PreAuthorize("hasRole('ADMIN') or #id == principal.idUsuario")
        @Operation(description = "Este endpoint faz a redefinição de senha de usuário.")
        public ResponseEntity<UsuarioResponseDTO> redefinirSenha(@PathVariable Long id, @Valid @RequestBody RedefinirSenhaRequestDTO redefinirSenhaRequestDTO) {
            UsuarioResponseDTO usuarioResponseDTO = usuarioService.redefinirSenha(id, redefinirSenhaRequestDTO);
            return ResponseEntity.status(HttpStatus.OK).body(usuarioResponseDTO);
        }

        @PostMapping("/esqueci-senha")
        @Operation(description = "Este endpoint permite que o usuário solicite a redefinição de senha.")
        public ResponseEntity<Void> esqueciSenha(@Valid @RequestBody EsqueciSenhaRequestDTO esqueciSenhaRequestDTO) {
            senhaResetService.solicitarRedefinicaoSenha(esqueciSenhaRequestDTO.usuarioEmail());
            return ResponseEntity.status(HttpStatus.NO_CONTENT).build();
        }

        @PostMapping("/validar-token")
        @Operation(description = "Este endpoint permite que o usuário valide o token de redefinição de senha.")
        public ResponseEntity<Void> validarToken(@Valid @RequestBody ValidarTokenRequestDTO validarTokenRequestDTO) {
            // Antes o resultado era ignorado e qualquer código recebia 204.
            if (!senhaResetService.validarToken(validarTokenRequestDTO.emailUsuario(), validarTokenRequestDTO.codigoRedefinicao())) {
                throw new IllegalArgumentException("Código de redefinição inválido ou expirado!");
            }
            return ResponseEntity.status(HttpStatus.NO_CONTENT).build();
        }

        @PostMapping("/resetar-senha")
        @Operation(description = "Este endpoint permite que o usuário redefina a senha.")
        public ResponseEntity<Void> resetarSenha(@Valid @RequestBody ResetarSenhaRequestDTO resetarSenhaRequestDTO) {
            senhaResetService.resetarSenha(resetarSenhaRequestDTO.emailUsuario(), resetarSenhaRequestDTO.codigoRedefinicao(), resetarSenhaRequestDTO.novaSenha());
            return ResponseEntity.status(HttpStatus.NO_CONTENT).build();
        }

        @PostMapping("/alterar-role/{idUsuario}/{idRole}")
        @PreAuthorize("hasRole('ADMIN')")
        @Operation(description = "Este endpoint permite que o usuário altere a role de outro usuário.")
        public ResponseEntity<UsuarioResponseDTO> alterarRole(@PathVariable Long idUsuario, @PathVariable Long idRole) {
            UsuarioResponseDTO usuarioResponseDTO = usuarioService.alterarRole(idUsuario, idRole);
            return ResponseEntity.status(HttpStatus.OK).body(usuarioResponseDTO);
        }

        @PostMapping(value = "/{id}/foto", consumes = "multipart/form-data")
        @PreAuthorize("hasRole('ADMIN') or #id == principal.idUsuario")
        @Operation(description = "Endpoint para atualizar a foto de perfil do usuário")
        public ResponseEntity<UsuarioResponseDTO> atualizarFoto(@PathVariable Long id, @RequestParam("arquivo") MultipartFile arquivo) {
            return ResponseEntity.status(HttpStatus.OK).body(usuarioService.atualizarFotoUsuario(id, arquivo));
        }

        @DeleteMapping("/{id}/foto")
        @PreAuthorize("hasRole('ADMIN') or #id == principal.idUsuario")
        @Operation(description = "Endpoint para remover a foto de perfil do usuário")
        public ResponseEntity<Void> removerFoto(@PathVariable Long id) {
            usuarioService.removerFotoUsuario(id);
            return ResponseEntity.status(HttpStatus.NO_CONTENT).build();
        }

    }
