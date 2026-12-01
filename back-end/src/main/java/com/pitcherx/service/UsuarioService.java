package com.pitcherx.service;

import com.pitcherx.dto.usuario.AnaliseIdentidadeDTO;
import com.pitcherx.dto.usuario.DocumentoIdentidadeDTO;
import com.pitcherx.dto.usuario.IdentidadePendenteDTO;
import com.pitcherx.dto.usuario.RedefinirSenhaRequestDTO;
import com.pitcherx.model.CategoriaDocumentoIdentidade;
import com.pitcherx.model.DocumentoIdentidade;
import com.pitcherx.model.TipoCadastro;
import com.pitcherx.repository.DocumentoIdentidadeRepository;
import com.pitcherx.utils.DocumentoIdentidadeStorage;
import com.pitcherx.dto.usuario.UsuarioRequestDTO;
import com.pitcherx.dto.usuario.UsuarioResponseDTO;
import com.pitcherx.dto.usuario.login.LoginRequestDTO;
import com.pitcherx.dto.usuario.login.LoginResponseDTO;
import com.pitcherx.exceptions.BusinessException;
import com.pitcherx.mapper.UsuarioMapper;
import com.pitcherx.model.NivelConta;
import com.pitcherx.model.Notificacao;
import com.pitcherx.model.Role;
import com.pitcherx.model.Usuario;
import com.pitcherx.repository.NivelContaRepository;
import com.pitcherx.repository.NotificacaoRepository;
import com.pitcherx.repository.ProjetoRepository;
import com.pitcherx.repository.ProjetoUsuarioRepository;
import com.pitcherx.repository.RoleRepository;
import com.pitcherx.repository.UsuarioRepository;
import com.pitcherx.security.RoleType;
import com.pitcherx.security.TokenConfig;
import com.pitcherx.utils.UploadUtil;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

@Service
public class UsuarioService {

    private final UsuarioRepository usuarioRepository;
    private final UsuarioMapper usuarioMapper;
    private final RoleRepository roleRepository;
    private final NivelContaRepository nivelContaRepository;
    private final NotificacaoRepository notificacaoRepository;
    private final ProjetoRepository projetoRepository;
    private final ProjetoUsuarioRepository projetoUsuarioRepository;
    private final PasswordEncoder passwordEncoder;
    private final TokenConfig tokenConfig;
    private final EmailService emailService;
    private final UploadUtil uploadUtil;

    public UsuarioService(UsuarioRepository usuarioRepository, UsuarioMapper usuarioMapper,
                          RoleRepository roleRepository, NivelContaRepository nivelContaRepository,
                          NotificacaoRepository notificacaoRepository, ProjetoRepository projetoRepository,
                          ProjetoUsuarioRepository projetoUsuarioRepository, PasswordEncoder passwordEncoder,
                          TokenConfig tokenConfig, EmailService emailService, UploadUtil uploadUtil) {
        this.usuarioRepository = usuarioRepository;
        this.usuarioMapper = usuarioMapper;
        this.roleRepository = roleRepository;
        this.nivelContaRepository = nivelContaRepository;
        this.notificacaoRepository = notificacaoRepository;
        this.projetoRepository = projetoRepository;
        this.projetoUsuarioRepository = projetoUsuarioRepository;
        this.passwordEncoder = passwordEncoder;
        this.tokenConfig = tokenConfig;
        this.emailService = emailService;
        this.uploadUtil = uploadUtil;
    }

    @Transactional(readOnly = true)
    public List<UsuarioResponseDTO> listarUsuarios() {
        return usuarioRepository.findAll().stream()
                .map(this::paraLeitura)
                .toList();
    }

    @org.springframework.beans.factory.annotation.Autowired
    private com.pitcherx.security.Permissoes permissoes;

    @org.springframework.beans.factory.annotation.Autowired
    private com.pitcherx.repository.ConexaoRepository conexaoRepository;
    @org.springframework.beans.factory.annotation.Autowired
    private com.pitcherx.repository.MensagemRepository mensagemRepository;
    @org.springframework.beans.factory.annotation.Autowired
    private com.pitcherx.repository.ConversaRepository conversaRepository;
    @org.springframework.beans.factory.annotation.Autowired
    private com.pitcherx.repository.MensagemReacaoRepository mensagemReacaoRepository;
    @org.springframework.beans.factory.annotation.Autowired
    private com.pitcherx.repository.CurtidaRepository curtidaRepository;
    @org.springframework.beans.factory.annotation.Autowired
    private com.pitcherx.repository.SenhaResetTokenRepository senhaResetTokenRepository;
    @org.springframework.beans.factory.annotation.Autowired
    private com.pitcherx.repository.ProjetoInteracaoRepository projetoInteracaoRepository;
    @org.springframework.beans.factory.annotation.Autowired
    private com.pitcherx.repository.EnderecoRepository enderecoRepository;
    @org.springframework.beans.factory.annotation.Autowired
    private DocumentoIdentidadeRepository documentoIdentidadeRepository;
    @org.springframework.beans.factory.annotation.Autowired
    private DocumentoIdentidadeStorage documentoIdentidadeStorage;


    /**
     * Dados pessoais (telefone, comprovante de identidade e tentativas) só para o próprio
     * usuário e o administrador. Antes, GET /usuario os expunha para qualquer conta.
     */
    private UsuarioResponseDTO paraLeitura(Usuario usuario) {
        UsuarioResponseDTO dto = usuarioMapper.toDTO(usuario);
        boolean podeVerTudo;
        try {
            podeVerTudo = permissoes.isAdmin() || java.util.Objects.equals(permissoes.idUsuarioAtual(), usuario.getIdUsuario());
        } catch (org.springframework.security.access.AccessDeniedException e) {
            podeVerTudo = false;
        }
        if (podeVerTudo) return dto;
        return new UsuarioResponseDTO(dto.idUsuario(), dto.nomeUsuario(), dto.emailUsuario(), null, dto.urlImagemUsuario(),
                dto.urlVideoUsuario(), null, dto.statusAnaliseIdentidade(), null, dto.active(), dto.roles(), dto.nivelConta(),
                dto.tipoCadastro());
    }

    @Transactional(readOnly = true)
    public UsuarioResponseDTO buscarUsuarioPorId(Long idUsuario) {
        Usuario usuario = usuarioRepository.findById(idUsuario).orElseThrow(() -> new EntityNotFoundException("Sem usuário com o ID informado!"));
        return paraLeitura(usuario);
    }

    @Transactional
    public UsuarioResponseDTO criarUsuario(UsuarioRequestDTO usuarioRequestDTO) {

        if (usuarioRepository.existsUsuarioByEmailUsuario(usuarioRequestDTO.emailUsuario())) {
            throw new IllegalArgumentException("Já existe um usuário com esse email!");
        }

        Role role = roleRepository.findRoleByNomeRole(RoleType.USUARIO)
                .orElseThrow(() -> new RuntimeException("Role com o nome informado não encontrada!"));

        NivelConta nivelIniciante = nivelContaRepository.findByNome(NivelConta.NivelContaNome.INICIANTE)
                .orElseThrow(() -> new RuntimeException("Nível INICIANTE não encontrado!"));

        Usuario usuario = usuarioMapper.toEntity(usuarioRequestDTO);
        String senhaHash = passwordEncoder.encode(usuarioRequestDTO.senhaUsuario());
        usuario.setSenhaUsuario(senhaHash);
        usuario.setRoles(Set.of(role));
        usuario.setNivelConta(nivelIniciante);

        String codigoVerificacao = gerarCodigoVerificacao();
        usuario.setCodigoVerificacao(codigoVerificacao);
        usuario.setVerificado(false);
        usuario.setActive(false);
        usuario.setStatusAnaliseIdentidade("PENDENTE");
        usuario.setTentativasIdentidade(0);

        usuario.setTentativasCodigoVerificacao(0);

        Usuario salvo;
        try {
            // flush agora: dois envios simultâneos do mesmo formulário (duplo clique) passavam pela
            // verificação acima e o segundo estourava a chave única como erro 500.
            salvo = usuarioRepository.saveAndFlush(usuario);
        } catch (DataIntegrityViolationException e) {
            throw new IllegalArgumentException("Já existe um usuário com esse email!");
        }
        enviarEmailSemInterromper("código de verificação",
                () -> emailService.enviarCodigoVerificacao(usuario.getEmailUsuario(), usuario.getNomeUsuario(), codigoVerificacao));
        return usuarioMapper.toDTO(salvo);
    }

    private String gerarCodigoVerificacao() {
        return String.format("%06d", new java.util.Random().nextInt(999999));
    }

    @Transactional
    public UsuarioResponseDTO atualizarUsuario(Long idUsuario, UsuarioRequestDTO usuarioRequestDTO) {
        Usuario usuario = usuarioRepository.findById(idUsuario).orElseThrow(() -> new EntityNotFoundException("Sem usuário com o ID informado!"));

        if (usuarioRepository.existsUsuarioByEmailUsuarioAndIdUsuarioNot(usuarioRequestDTO.emailUsuario(), idUsuario)) {
            throw new IllegalArgumentException("Já existe um usuário com esse email!");
        }

        // "senhaUsuario" confirma a identidade de quem edita (a troca de senha é feita em
        // PUT /usuario/redefinir-senha/{id}). Antes o valor enviado virava a nova senha sem
        // nenhuma conferência. O administrador editando outra conta não precisa da senha dela.
        boolean adminEditandoOutro = permissoes.isAdmin() && !java.util.Objects.equals(permissoes.idUsuarioAtual(), idUsuario);
        if (!adminEditandoOutro && !passwordEncoder.matches(usuarioRequestDTO.senhaUsuario(), usuario.getSenhaUsuario())) {
            throw new IllegalArgumentException("Senha atual incorreta. Confirme sua senha para salvar as alterações.");
        }
        usuarioMapper.updateFromDTO(usuarioRequestDTO, usuario);

        Usuario salvo = usuarioRepository.save(usuario);
        return usuarioMapper.toDTO(salvo);
    }

    @Transactional
    public UsuarioResponseDTO ativarDesativarUsuario(Long idUsuario) {
        Usuario usuario = usuarioRepository.findById(idUsuario).orElseThrow(() -> new EntityNotFoundException("Sem usuário com o ID informado!"));

        if (usuario.getActive()) {
            usuario.setActive(false);
        } else {
            usuario.setActive(true);
        }

        Usuario salvo = usuarioRepository.save(usuario);
        return usuarioMapper.toDTO(salvo);
    }

    /**
     * Confere o código da conta LOGADA. Antes a busca era pelo código no banco inteiro: qualquer
     * pessoa logada confirmava a conta de outra se acertasse o código dela, e dois cadastros com
     * o mesmo código (6 dígitos) faziam a busca devolver dois resultados e falhar.
     */
    @Transactional(noRollbackFor = BusinessException.class)
    public UsuarioResponseDTO verificarConta(String codigoVerificacao) {
        Usuario usuario = usuarioRepository.findById(permissoes.idUsuarioAtual())
                .orElseThrow(() -> new EntityNotFoundException("Sem usuário com o ID informado!"));

        if (usuario.isVerificado()) {
            throw new IllegalArgumentException("Conta já foi verificada!");
        }
        conferirCodigo(usuario, codigoVerificacao);
        return usuarioMapper.toDTO(usuarioRepository.save(usuario));
    }

    /** Erros seguidos permitidos antes de o código ser invalidado. */
    static final int LIMITE_TENTATIVAS_CODIGO = 5;

    /**
     * Confere o código e marca o e-mail como verificado. Cada erro conta uma tentativa e é gravado
     * na hora; no limite o código deixa de valer (a pessoa pede outro), o que impede adivinhar os
     * 6 dígitos por força bruta.
     */
    private void conferirCodigo(Usuario usuario, String codigoDigitado) {
        String esperado = usuario.getCodigoVerificacao();
        if (esperado == null) {
            throw new BusinessException("Este código não vale mais. Peça um novo código de verificação.", "CODIGO_EXPIRADO");
        }
        String digitado = codigoDigitado == null ? "" : codigoDigitado.replaceAll("\\D", "");
        if (!esperado.equals(digitado)) {
            int tentativas = (usuario.getTentativasCodigoVerificacao() == null ? 0 : usuario.getTentativasCodigoVerificacao()) + 1;
            usuario.setTentativasCodigoVerificacao(tentativas);
            if (tentativas >= LIMITE_TENTATIVAS_CODIGO) usuario.setCodigoVerificacao(null);
            usuarioRepository.saveAndFlush(usuario);
            if (tentativas >= LIMITE_TENTATIVAS_CODIGO) {
                throw new BusinessException("Você errou o código " + LIMITE_TENTATIVAS_CODIGO
                        + " vezes. Por segurança ele foi cancelado: peça um novo código.", "CODIGO_BLOQUEADO");
            }
            int restantes = LIMITE_TENTATIVAS_CODIGO - tentativas;
            throw new BusinessException("Código de verificação inválido! Restam " + restantes
                    + (restantes == 1 ? " tentativa." : " tentativas."), "CODIGO_INVALIDO");
        }
        usuario.setVerificado(true);
        usuario.setCodigoVerificacao(null);
        usuario.setTentativasCodigoVerificacao(0);
    }

    private java.util.Optional<Usuario> buscarPorEmailInformado(String email) {
        String normalizado = email == null ? "" : email.trim();
        return usuarioRepository.findUserByEmailUsuario(normalizado.toLowerCase())
                .or(() -> usuarioRepository.findUserByEmailUsuario(normalizado));
    }

    /**
     * Etapa 2 do cadastro: confirma o e-mail com o código, sem sessão (a conta só fica ativa depois
     * da aprovação da foto). E-mail inexistente e código errado têm a mesma resposta.
     * noRollbackFor: a tentativa errada precisa ficar gravada.
     */
    @Transactional(noRollbackFor = BusinessException.class)
    public UsuarioResponseDTO verificarEmailCadastro(String email, String codigo) {
        Usuario usuario = buscarPorEmailInformado(email)
                .orElseThrow(() -> new BusinessException("Código de verificação inválido!", "CODIGO_INVALIDO"));
        if (usuario.isVerificado()) {
            // Já confirmado (outra aba, botão clicado duas vezes): segue para a próxima etapa.
            return usuarioMapper.toDTO(usuario);
        }
        conferirCodigo(usuario, codigo);
        return usuarioMapper.toDTO(usuarioRepository.save(usuario));
    }

    /**
     * Novo código durante o cadastro. Responde igual para e-mail inexistente ou já verificado, para
     * não revelar quais e-mails têm conta.
     */
    @Transactional
    public void reenviarCodigoCadastro(String email) {
        Usuario usuario = buscarPorEmailInformado(email).orElse(null);
        if (usuario == null || usuario.isVerificado()) return;
        String codigo = gerarCodigoVerificacao();
        usuario.setCodigoVerificacao(codigo);
        usuario.setTentativasCodigoVerificacao(0);
        usuarioRepository.save(usuario);
        try {
            emailService.enviarCodigoVerificacao(usuario.getEmailUsuario(), usuario.getNomeUsuario(), codigo);
        } catch (RuntimeException e) {
            LOG_EMAIL.error("Falha ao reenviar o código de verificação do cadastro: {}", e.getMessage());
            throw new BusinessException("Não foi possível enviar o e-mail com o novo código agora. Tente novamente em alguns minutos.", "FALHA_ENVIO_EMAIL");
        }
    }

    /** Gera um novo código para a conta logada (ainda não verificada) e o envia por e-mail. */
    @Transactional
    public void reenviarCodigoVerificacao() {
        Usuario usuario = usuarioRepository.findById(permissoes.idUsuarioAtual())
                .orElseThrow(() -> new EntityNotFoundException("Sem usuário com o ID informado!"));
        if (usuario.isVerificado()) {
            throw new IllegalArgumentException("Conta já foi verificada!");
        }
        String codigo = gerarCodigoVerificacao();
        usuario.setCodigoVerificacao(codigo);
        usuario.setTentativasCodigoVerificacao(0);
        usuarioRepository.save(usuario);
        try {
            emailService.enviarCodigoVerificacao(usuario.getEmailUsuario(), usuario.getNomeUsuario(), codigo);
        } catch (RuntimeException e) {
            LOG_EMAIL.error("Falha ao reenviar o código de verificação: {}", e.getMessage());
            throw new BusinessException("Não foi possível enviar o e-mail com o novo código agora. Tente novamente em alguns minutos.", "FALHA_ENVIO_EMAIL");
        }
    }

    @Transactional
    public void deletarUsuario(Long idUsuario) {
        Usuario usuario = usuarioRepository.findById(idUsuario)
                .orElseThrow(() -> new EntityNotFoundException("Sem usuário com o ID informado!"));
        if (projetoRepository.countByUsuarioCriadorId(idUsuario) > 0) {
            throw new BusinessException("Esta conta ainda é criadora de projetos. Exclua os projetos antes de excluir a conta.", "CONTA_COM_PROJETOS");
        }
        // Registros pessoais que só existem por causa da conta. Antes, a notificação de
        // "identidade aprovada" (que toda conta ativa recebe) impedia a exclusão: o erro só
        // surgia no commit e virava 500.
        notificacaoRepository.apagarDoUsuario(idUsuario);
        // Conversas privadas da conta (reações, depois mensagens, por causa das chaves estrangeiras).
        List<String> fotosDasConversas = mensagemRepository.imagensDasConversasDoUsuario(idUsuario);
        mensagemReacaoRepository.apagarDasConversasDoUsuario(idUsuario);
        mensagemRepository.apagarDasConversasDoUsuario(idUsuario);
        if (!fotosDasConversas.isEmpty()) uploadUtil.limparAposTransacaoImagens(fotosDasConversas, List.of());
        conversaRepository.apagarDoUsuario(idUsuario);
        conexaoRepository.apagarDoUsuario(idUsuario);
        curtidaRepository.apagarDoUsuario(idUsuario);
        senhaResetTokenRepository.apagarDoUsuario(idUsuario);
        projetoInteracaoRepository.apagarDoUsuario(idUsuario);
        enderecoRepository.apagarDoUsuario(idUsuario);
        // Documentos de identidade: os registros saem aqui e os arquivos privados depois do commit.
        List<String> arquivosDocumentos = documentoIdentidadeRepository.findByUsuario_IdUsuarioOrderByIdDocumentoAsc(idUsuario)
                .stream().map(DocumentoIdentidade::getNomeArquivo).toList();
        documentoIdentidadeRepository.apagarDoUsuario(idUsuario);
        if (!arquivosDocumentos.isEmpty()) documentoIdentidadeStorage.limparAposTransacao(arquivosDocumentos, List.of());
        // O perfil profissional sai junto (cascade ALL em Usuario.perfilUsuario).
        try {
            usuarioRepository.delete(usuario);
            // Força o DELETE agora para que uma violação de chave estrangeira caia no catch.
            usuarioRepository.flush();
            uploadUtil.limparAposTransacaoImagens(
                    java.util.stream.Stream.of(usuario.getUrlImagemUsuario(), usuario.getUrlComprovanteIdentidade())
                            .filter(java.util.Objects::nonNull).toList(),
                    List.of());
            uploadUtil.limparAposTransacaoVideos(
                    usuario.getUrlVideoUsuario() == null ? List.of() : List.of(usuario.getUrlVideoUsuario()),
                    List.of());
        } catch (org.springframework.dao.DataAccessException e) {
            // Conteúdo de negócio (publicações, comentários, projetos, propostas, contratos...)
            // não é apagado em silêncio: a pessoa precisa removê-lo antes.
            throw new BusinessException("Esta conta ainda tem publicações, comentários, projetos ou propostas. Exclua esse conteúdo antes de excluir a conta.", "CONTA_COM_CONTEUDO");
        }
    }

    @Transactional
    public LoginResponseDTO login(LoginRequestDTO loginRequestDTO) {
        Usuario usuario = usuarioRepository.findUserByEmailUsuario(loginRequestDTO.emailUsuario())
                .orElseThrow(() -> new EntityNotFoundException("Sem usuário com o email informado!"));

        if (!passwordEncoder.matches(loginRequestDTO.senhaUsuario(), usuario.getSenhaUsuario())) {
            throw new IllegalArgumentException("Credenciais incorretas!");
        }

        if (!usuario.getActive()) {
            throw etapaPendenteDoCadastro(usuario);
        }

        UsernamePasswordAuthenticationToken authenticationToken =
                new UsernamePasswordAuthenticationToken(
                        usuario,
                        null,
                        usuario.getAuthorities()
                );

        SecurityContextHolder.getContext().setAuthentication(authenticationToken);

        String token = tokenConfig.generateToken(usuario);

        return new LoginResponseDTO(
                usuario.getIdUsuario(),
                usuario.getNomeUsuario(),
                usuario.getEmailUsuario(),
                usuario.getActive(),
                token,
                usuario.getRoles(),
                usuario.isVerificado(),
                usuario.getTipoCadastro() == null ? null : usuario.getTipoCadastro().name()
        );
    }

    /**
     * Conta inativa: devolve em que ponto do cadastro ela parou (só depois de a senha conferir), para
     * a tela de login levar a pessoa direto à etapa que falta. O texto mantém "ativada" para os
     * clientes antigos, que reconheciam a conta inativa pela mensagem.
     */
    private BusinessException etapaPendenteDoCadastro(Usuario usuario) {
        if (!usuario.isVerificado()) {
            return new BusinessException("Sua conta ainda não foi ativada: confirme o seu e-mail com o código que enviamos.", "EMAIL_NAO_VERIFICADO");
        }
        String status = usuario.getStatusAnaliseIdentidade();
        if ("REPROVADA".equals(status)) {
            return new BusinessException("Sua conta ainda não foi ativada: os documentos de verificação foram reprovados. Envie novos documentos.", "IDENTIDADE_REPROVADA");
        }
        if ("APROVADA".equals(status)) {
            return new BusinessException("Esta conta está desativada. Fale com um administrador da plataforma.", "CONTA_DESATIVADA");
        }
        if (!enviouIdentidade(usuario)) {
            return new BusinessException("Sua conta ainda não foi ativada: envie os documentos para a verificação de identidade.", "IDENTIDADE_NAO_ENVIADA");
        }
        return new BusinessException("Sua conta ainda não foi ativada. A administração está analisando os seus documentos.", "IDENTIDADE_EM_ANALISE");
    }

    /** Já mandou documentos (ou, nas contas antigas, a foto de verificação). */
    private boolean enviouIdentidade(Usuario usuario) {
        return (usuario.getUrlComprovanteIdentidade() != null && !usuario.getUrlComprovanteIdentidade().isBlank())
                || documentoIdentidadeRepository.existsByUsuario_IdUsuario(usuario.getIdUsuario());
    }

    @Transactional
    public UsuarioResponseDTO redefinirSenha(Long idUsuario, RedefinirSenhaRequestDTO redefinirSenhaRequestDTO) {
        Usuario usuario = usuarioRepository.findById(idUsuario).orElseThrow(() -> new EntityNotFoundException("Sem usuário com o ID informado!"));

        if (!passwordEncoder.matches(redefinirSenhaRequestDTO.senhaAtual(), usuario.getSenhaUsuario())) {
            throw new IllegalArgumentException("A senha atual está incorreta!");
        }

        String novaSenhaHash = passwordEncoder.encode(redefinirSenhaRequestDTO.novaSenha());
        usuario.setSenhaUsuario(novaSenhaHash);

        Usuario salvo = usuarioRepository.save(usuario);
        return usuarioMapper.toDTO(salvo);
    }

    @Transactional
    public UsuarioResponseDTO alterarRole(Long idUsuario, Long idRole) {

        Usuario usuario = usuarioRepository.findById(idUsuario).
                orElseThrow(() -> new EntityNotFoundException("Sem usuário com o ID informado!"));

        com.pitcherx.model.Role role = roleRepository.findById(idRole).
                orElseThrow(() -> new EntityNotFoundException("Sem função com o ID informado!"));

        usuario.getRoles().add(role);

        Usuario salvo = usuarioRepository.save(usuario);
        return usuarioMapper.toDTO(salvo);
    }

    @Transactional
    public UsuarioResponseDTO atualizarFotoUsuario(Long idUsuario, MultipartFile arquivo) {
        Usuario usuario = usuarioRepository.findById(idUsuario)
                .orElseThrow(() -> new EntityNotFoundException("Sem usuário com o ID informado!"));

        String novaUrl = uploadUtil.salvarImagem(arquivo);
        uploadUtil.limparAposTransacaoImagens(
                usuario.getUrlImagemUsuario() == null ? List.of() : List.of(usuario.getUrlImagemUsuario()),
                List.of(novaUrl));
        usuario.setUrlImagemUsuario(novaUrl);

        Usuario salvo = usuarioRepository.save(usuario);
        return usuarioMapper.toDTO(salvo);
    }

    @Transactional
    public void removerFotoUsuario(Long idUsuario) {
        Usuario usuario = usuarioRepository.findById(idUsuario)
                .orElseThrow(() -> new EntityNotFoundException("Sem usuário com o ID informado!"));

        uploadUtil.limparAposTransacaoImagens(
                usuario.getUrlImagemUsuario() == null ? List.of() : List.of(usuario.getUrlImagemUsuario()),
                List.of());
        usuario.setUrlImagemUsuario(null);

        usuarioRepository.save(usuario);
    }

    /* ========================================================================
       NOVO: Verificação de identidade (comprovante)
       ======================================================================== */

    /**
     * Envio dos documentos por quem ainda não pode entrar (conta inativa aguardando aprovação ou
     * reprovada). A pessoa se identifica com e-mail e senha; a mensagem de erro é a mesma para
     * e-mail inexistente e senha errada.
     */
    @Transactional
    public UsuarioResponseDTO enviarDocumentosAntesDoLogin(String email, String senha, String tipoCadastro,
                                                         List<MultipartFile> arquivos, List<String> categorias) {
        String emailNormalizado = email == null ? "" : email.trim();
        Usuario usuario = usuarioRepository.findUserByEmailUsuario(emailNormalizado)
                .filter(u -> senha != null && passwordEncoder.matches(senha, u.getSenhaUsuario()))
                .orElseThrow(() -> new IllegalArgumentException("E-mail ou senha incorretos."));

        if (Boolean.TRUE.equals(usuario.getActive())) {
            throw new BusinessException("Sua conta já está ativa. Entre na plataforma para ver a sua verificação.", "CONTA_JA_ATIVA");
        }
        if (!usuario.isVerificado()) {
            throw new BusinessException("Confirme o seu e-mail com o código de verificação antes de enviar os documentos.", "EMAIL_NAO_VERIFICADO");
        }
        return enviarDocumentosIdentidade(usuario.getIdUsuario(), tipoCadastro, arquivos, categorias);
    }

    /** Compatibilidade: um único arquivo, sem tipo nem categoria (clientes anteriores). */
    @Transactional
    public UsuarioResponseDTO enviarComprovanteAntesDoLogin(String email, String senha, MultipartFile arquivo) {
        return enviarDocumentosAntesDoLogin(email, senha, null, List.of(arquivo), null);
    }

    /** Compatibilidade: um único arquivo, sem tipo nem categoria (clientes anteriores). */
    @Transactional
    public UsuarioResponseDTO enviarComprovanteIdentidade(Long idUsuario, MultipartFile arquivo) {
        return enviarDocumentosIdentidade(idUsuario, null, List.of(arquivo), null);
    }

    /**
     * Envio dos documentos de verificação de identidade (vários arquivos de uma vez: fotos da frente
     * e do verso, PDF, cartão CNPJ, contrato social...). Substitui o envio anterior, volta a análise
     * para PENDENTE e conta uma tentativa (máximo de 5 depois de reprovações).
     *
     * @param tipoCadastro PESSOA_FISICA ou EMPRESA; ausente = o já gravado na conta, ou pessoa física
     * @param categorias   uma por arquivo, na mesma ordem; ausente = todos como OUTRO
     */
    @Transactional
    public UsuarioResponseDTO enviarDocumentosIdentidade(Long idUsuario, String tipoCadastro,
                                                        List<MultipartFile> arquivos, List<String> categorias) {
        Usuario usuario = usuarioRepository.findById(idUsuario)
                .orElseThrow(() -> new EntityNotFoundException("Sem usuário com o ID informado!"));

        if ("APROVADA".equals(usuario.getStatusAnaliseIdentidade())) {
            throw new BusinessException("Sua identidade já foi aprovada.", "IDENTIDADE_JA_APROVADA");
        }
        if ("REPROVADA".equals(usuario.getStatusAnaliseIdentidade()) && usuario.getTentativasIdentidade() >= 5) {
            throw new BusinessException("Limite máximo de 5 tentativas de envio de documentos excedido.", "LIMITE_TENTATIVAS_IDENTIDADE");
        }

        TipoCadastro tipo = TipoCadastro.deTexto(tipoCadastro);
        if (tipo == null) tipo = usuario.getTipoCadastro() != null ? usuario.getTipoCadastro() : TipoCadastro.PESSOA_FISICA;

        List<MultipartFile> lista = arquivos == null ? List.of() : arquivos.stream().filter(java.util.Objects::nonNull).toList();
        List<CategoriaDocumentoIdentidade> categoriasLista;
        if (categorias == null || categorias.isEmpty()) {
            // Sem categoria (clientes anteriores): o arquivo é a identificação completa.
            CategoriaDocumentoIdentidade padrao = tipo == TipoCadastro.EMPRESA
                    ? CategoriaDocumentoIdentidade.OUTRO : CategoriaDocumentoIdentidade.DOCUMENTO_COMPLETO;
            categoriasLista = lista.stream().map(a -> padrao).toList();
        } else {
            if (categorias.size() != lista.size()) {
                throw new IllegalArgumentException("Informe a categoria de cada arquivo enviado.");
            }
            categoriasLista = categorias.stream().map(CategoriaDocumentoIdentidade::deTexto).toList();
        }
        CategoriaDocumentoIdentidade.validarConjunto(tipo, categoriasLista);
        // Tudo validado antes de gravar o primeiro arquivo: um arquivo ruim não deixa envio pela metade.
        lista.forEach(documentoIdentidadeStorage::validar);

        List<DocumentoIdentidade> anteriores = documentoIdentidadeRepository.findByUsuario_IdUsuarioOrderByIdDocumentoAsc(idUsuario);
        List<String> nomesNovos = new java.util.ArrayList<>();
        List<DocumentoIdentidade> novos = new java.util.ArrayList<>();
        java.time.Instant agora = java.time.Instant.now();
        try {
            for (int i = 0; i < lista.size(); i++) {
                DocumentoIdentidadeStorage.ArquivoSalvo salvo = documentoIdentidadeStorage.salvar(lista.get(i));
                nomesNovos.add(salvo.nomeArquivo());
                DocumentoIdentidade doc = new DocumentoIdentidade();
                doc.setUsuario(usuario);
                doc.setCategoria(categoriasLista.get(i));
                doc.setNomeArquivo(salvo.nomeArquivo());
                doc.setNomeOriginal(salvo.nomeOriginal());
                doc.setTipoConteudo(salvo.tipoConteudo());
                doc.setTamanhoBytes(salvo.tamanhoBytes());
                doc.setDataEnvio(agora);
                novos.add(doc);
            }
        } catch (RuntimeException e) {
            nomesNovos.forEach(nome -> {
                try {
                    documentoIdentidadeStorage.deletar(nome);
                } catch (RuntimeException limpeza) {
                    e.addSuppressed(limpeza);
                }
            });
            throw e;
        }
        // Confirmado: some com os arquivos do envio anterior. Desfeito: some com os novos.
        documentoIdentidadeStorage.limparAposTransacao(
                anteriores.stream().map(DocumentoIdentidade::getNomeArquivo).toList(), nomesNovos);
        documentoIdentidadeRepository.deleteAll(anteriores);
        documentoIdentidadeRepository.saveAll(novos);

        // A foto antiga (pasta pública de uploads) dá lugar aos documentos privados.
        if (usuario.getUrlComprovanteIdentidade() != null) {
            uploadUtil.limparAposTransacaoImagens(List.of(usuario.getUrlComprovanteIdentidade()), List.of());
            usuario.setUrlComprovanteIdentidade(null);
        }
        usuario.setTipoCadastro(tipo);
        usuario.setStatusAnaliseIdentidade("PENDENTE");
        usuario.setTentativasIdentidade((usuario.getTentativasIdentidade() == null ? 0 : usuario.getTentativasIdentidade()) + 1);

        Usuario salvo = usuarioRepository.save(usuario);

        notificarAdminsNovoComprovante(salvo);

        return usuarioMapper.toDTO(salvo);
    }

    /** Documentos do envio atual (dono ou admin — conferido no controller). */
    @Transactional(readOnly = true)
    public List<DocumentoIdentidadeDTO> listarDocumentosIdentidade(Long idUsuario) {
        if (!usuarioRepository.existsById(idUsuario)) {
            throw new EntityNotFoundException("Sem usuário com o ID informado!");
        }
        return documentoIdentidadeRepository.findByUsuario_IdUsuarioOrderByIdDocumentoAsc(idUsuario).stream()
                .map(DocumentoIdentidadeDTO::de)
                .toList();
    }

    /** Arquivo de um documento, para o controller devolver (dono ou admin — conferido no controller). */
    public record ArquivoDocumentoIdentidade(java.nio.file.Path caminho, String tipoConteudo, String nomeOriginal) {}

    @Transactional(readOnly = true)
    public ArquivoDocumentoIdentidade abrirDocumentoIdentidade(Long idUsuario, Long idDocumento) {
        DocumentoIdentidade doc = documentoIdentidadeRepository.findByIdDocumentoAndUsuario_IdUsuario(idDocumento, idUsuario)
                .orElseThrow(() -> new EntityNotFoundException("Documento não encontrado."));
        java.nio.file.Path caminho = documentoIdentidadeStorage.caminho(doc.getNomeArquivo());
        if (!java.nio.file.Files.isRegularFile(caminho)) {
            throw new EntityNotFoundException("O arquivo deste documento não foi encontrado no servidor.");
        }
        return new ArquivoDocumentoIdentidade(caminho, doc.getTipoConteudo(), doc.getNomeOriginal());
    }

    @Transactional
    public UsuarioResponseDTO analisarIdentidade(Long idUsuario, AnaliseIdentidadeDTO dto, Usuario admin) {
        Usuario usuario = usuarioRepository.findById(idUsuario)
                .orElseThrow(() -> new EntityNotFoundException("Sem usuário com o ID informado!"));

        if (!"PENDENTE".equals(usuario.getStatusAnaliseIdentidade())) {
            throw new BusinessException("Identidade já foi analisada anteriormente.", "IDENTIDADE_JA_ANALISADA");
        }

        if ("APROVADA".equalsIgnoreCase(dto.status())) {
            usuario.setStatusAnaliseIdentidade("APROVADA");
            usuario.setActive(true);
            enviarEmailSemInterromper("identidade aprovada",
                    () -> emailService.enviarIdentidadeAprovada(usuario.getEmailUsuario(), usuario.getNomeUsuario()));
            criarNotificacao(usuario.getIdUsuario(),
                    "Identidade aprovada",
                    "Sua identidade foi aprovada e sua conta está ativa. Você já pode usar a PitcherX!",
                    "IDENTIDADE_APROVADA", usuario.getIdUsuario());
        } else if ("REPROVADA".equalsIgnoreCase(dto.status())) {
            if (dto.justificativa() == null || dto.justificativa().isBlank()) {
                throw new BusinessException("Justificativa é obrigatória para reprovação de identidade.", "JUSTIFICATIVA_OBRIGATORIA");
            }
            usuario.setStatusAnaliseIdentidade("REPROVADA");
            enviarEmailSemInterromper("identidade reprovada",
                    () -> emailService.enviarIdentidadeReprovada(usuario.getEmailUsuario(), usuario.getNomeUsuario(), dto.justificativa()));
            criarNotificacao(usuario.getIdUsuario(),
                    "Identidade reprovada",
                    "Sua identidade foi reprovada. Motivo: " + dto.justificativa() + ". Você pode reenviar o comprovante.",
                    "IDENTIDADE_REPROVADA", usuario.getIdUsuario());
        } else {
            throw new BusinessException("Status inválido. Use APROVADA ou REPROVADA.", "STATUS_INVALIDO");
        }

        Usuario salvo = usuarioRepository.save(usuario);
        return usuarioMapper.toDTO(salvo);
    }

    /** Fila da análise (admin): cada conta com o tipo de cadastro e os documentos do envio atual. */
    @Transactional(readOnly = true)
    public Page<IdentidadePendenteDTO> listarPendentesIdentidade(Pageable pageable) {
        Page<Usuario> pagina = usuarioRepository.filaAnaliseIdentidade("PENDENTE", pageable);
        List<Long> ids = pagina.getContent().stream().map(Usuario::getIdUsuario).toList();
        java.util.Map<Long, List<DocumentoIdentidadeDTO>> documentos = ids.isEmpty()
                ? java.util.Map.of()
                : documentoIdentidadeRepository.findByUsuario_IdUsuarioInOrderByIdDocumentoAsc(ids).stream()
                        .collect(java.util.stream.Collectors.groupingBy(d -> d.getUsuario().getIdUsuario(),
                                java.util.stream.Collectors.mapping(DocumentoIdentidadeDTO::de, java.util.stream.Collectors.toList())));
        return pagina.map(u -> {
            UsuarioResponseDTO dto = usuarioMapper.toDTO(u);
            return new IdentidadePendenteDTO(dto.idUsuario(), dto.nomeUsuario(), dto.emailUsuario(), dto.urlImagemUsuario(),
                    dto.urlComprovanteIdentidade(), dto.statusAnaliseIdentidade(), dto.tentativasIdentidade(), dto.active(),
                    dto.roles(), dto.nivelConta(), dto.tipoCadastro(), documentos.getOrDefault(u.getIdUsuario(), List.of()));
        });
    }

    @Transactional
    public UsuarioResponseDTO alterarNivelConta(Long idUsuario, Long nivelId, Usuario admin) {
        Usuario usuario = usuarioRepository.findById(idUsuario)
                .orElseThrow(() -> new EntityNotFoundException("Sem usuário com o ID informado!"));

        NivelConta nivel = nivelContaRepository.findById(nivelId)
                .orElseThrow(() -> new EntityNotFoundException("Nível de conta não encontrado!"));

        usuario.setNivelConta(nivel);

        Usuario salvo = usuarioRepository.save(usuario);
        criarNotificacao(usuario.getIdUsuario(),
                "Nível de conta alterado",
                "Seu nível de conta foi alterado para: " + nivel.getNome().name(),
                "NIVEL_CONTA_ALTERADO", usuario.getIdUsuario());
        return usuarioMapper.toDTO(salvo);
    }

    /* ========================================================================
       NOVO: Cálculo automático de nível de conta
       ======================================================================== */

    @Transactional
    public void recalcularNivel(Usuario usuario) {
        Long usuarioId = usuario.getIdUsuario();
        NivelConta nivelAtual = usuario.getNivelConta();
        int ordemAtual = nivelAtual != null ? (nivelAtual.getOrdem() != null ? nivelAtual.getOrdem() : 0) : 0;

        int ordemAlvo = ordemAtual;

        // PROFISSIONAL: criou ao menos um projeto
        long projetosCriados = projetoRepository.countByUsuarioCriadorId(usuarioId);
        if (projetosCriados >= 1 && ordemAlvo < 3) {
            ordemAlvo = 3;
        }

        // ESPECIALISTA: criou projeto E é sócio/investidor em outros projetos
        boolean eSocioInvestidor = projetoUsuarioRepository.existsByUsuario_IdUsuarioAndTipoVinculo_NomeTipoVinculoIn(
                usuarioId, List.of("SOCIO", "INVESTIDOR"));
        if (projetosCriados >= 1 && eSocioInvestidor && ordemAlvo < 4) {
            ordemAlvo = 4;
        }

        // REFERENCIA: projeto próprio com 100+ visualizações e 100+ seguidores
        boolean referencia = projetoRepository.existsByUsuarioCriadorIdAndVisualizacoesGreaterThanEqualAndSeguidoresGreaterThanEqual(
                usuarioId, 100, 100);
        if (referencia && ordemAlvo < 5) {
            ordemAlvo = 5;
        }

        // ELITE: projeto próprio com 200+ visualizações e 200+ seguidores
        boolean elite = projetoRepository.existsByUsuarioCriadorIdAndVisualizacoesGreaterThanEqualAndSeguidoresGreaterThanEqual(
                usuarioId, 200, 200);
        if (elite && ordemAlvo < 6) {
            ordemAlvo = 6;
        }

        if (ordemAlvo > ordemAtual) {
            final int ordemFinal = ordemAlvo;
            NivelConta novoNivel = nivelContaRepository.findAllByOrderByOrdemAsc().stream()
                    .filter(n -> n.getOrdem() != null && n.getOrdem() == ordemFinal)
                    .findFirst()
                    .orElse(null);
            if (novoNivel != null) {
                usuario.setNivelConta(novoNivel);
                usuarioRepository.save(usuario);
                criarNotificacao(usuario.getIdUsuario(),
                        "Nível de conta evoluído",
                        "Parabéns! Seu nível de conta evoluiu para: " + novoNivel.getNome().name(),
                        "NIVEL_CONTA_EVOLUICAO", usuario.getIdUsuario());
            }
        }
    }

    private static final org.slf4j.Logger LOG_EMAIL = org.slf4j.LoggerFactory.getLogger(UsuarioService.class);

    /**
     * Falha no envio de e-mail (SMTP fora do ar, credenciais erradas) não pode desfazer o cadastro
     * ou a análise de identidade: antes, o erro virava 500 e a transação inteira era revertida.
     * A notificação dentro da plataforma continua sendo gravada.
     */
    private void enviarEmailSemInterromper(String descricao, Runnable envio) {
        try {
            envio.run();
        } catch (RuntimeException e) {
            LOG_EMAIL.error("Falha ao enviar e-mail ({}): {}", descricao, e.getMessage());
        }
    }

    private void criarNotificacao(Long usuarioId, String titulo, String mensagem, String tipo, Long referenciaId) {
        Usuario usuario = usuarioRepository.findById(usuarioId)
                .orElseThrow(() -> new BusinessException("Usuário não encontrado para notificação.", "USER_NOT_FOUND"));
        Notificacao notificacao = new Notificacao();
        notificacao.setUsuario(usuario);
        notificacao.setTitulo(titulo);
        notificacao.setMensagem(mensagem);
        notificacao.setTipo(tipo);
        notificacao.setReferenciaId(referenciaId);
        notificacaoRepository.save(notificacao);
    }

    private void notificarAdminsNovoComprovante(Usuario usuario) {
        List<Usuario> admins = usuarioRepository.findByRoles_NomeRole(RoleType.ADMIN);
        String tipo = usuario.getTipoCadastro() == TipoCadastro.EMPRESA ? "empresa" : "pessoa física";
        String mensagem = String.format("Novos documentos de identidade (%s) aguardando análise: %s (ID: %d)",
                tipo, usuario.getNomeUsuario(), usuario.getIdUsuario());
        for (Usuario admin : admins) {
            criarNotificacao(admin.getIdUsuario(),
                    "Novos documentos de identidade",
                    mensagem,
                    "COMPROVANTE_IDENTIDADE_NOVO", usuario.getIdUsuario());
            enviarEmailSemInterromper("aviso de novo comprovante ao admin",
                    () -> emailService.enviarAceiteTermoVinculo(admin.getEmailUsuario(), admin.getNomeUsuario(), null, mensagem));
        }
    }
}
