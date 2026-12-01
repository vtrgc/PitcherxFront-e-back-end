package com.pitcherx.service;

import com.pitcherx.dto.mensagem.*;
import com.pitcherx.exceptions.BusinessException;
import com.pitcherx.model.Conexao;
import com.pitcherx.model.Conversa;
import com.pitcherx.model.Mensagem;
import com.pitcherx.model.MensagemReacao;
import com.pitcherx.model.Usuario;
import com.pitcherx.repository.ConexaoRepository;
import com.pitcherx.repository.ConversaRepository;
import com.pitcherx.repository.MensagemReacaoRepository;
import com.pitcherx.repository.MensagemRepository;
import com.pitcherx.repository.UsuarioRepository;
import com.pitcherx.security.Permissoes;
import com.pitcherx.utils.UploadUtil;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.text.Collator;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Mensagens privadas.
 *
 * Regras:
 *  - quem envia é sempre o usuário do token;
 *  - só envia (e edita, e reage) quem tem conexão ACEITA com a outra pessoa, verificada a cada ação;
 *  - só os dois participantes leem a conversa (nem o administrador);
 *  - sem conexão, o histórico continua visível para os dois, mas não aceita mensagens novas.
 *
 * Estados de uma mensagem enviada (os "tiques"): enviada (gravada) → entregue (o front do
 * destinatário consultou as conversas) → lida (o destinatário abriu a conversa).
 */
@Service
public class MensagemService {

    public static final int TAMANHO_MAXIMO = 2000;
    static final int LIMITE_PADRAO = 50;
    static final int LIMITE_MAXIMO = 200;
    /** Prazo para editar uma mensagem enviada. */
    static final Duration PRAZO_EDICAO = Duration.ofMinutes(15);
    /** Trecho da mensagem citada que vai dentro da resposta. */
    static final int TAMANHO_TRECHO_RESPOSTA = 160;
    /**
     * O cursor da atualização incremental volta alguns segundos: uma mensagem gravada por outra
     * transação durante a consulta ainda aparece na próxima (o front junta tudo pelo id).
     */
    static final Duration SOBREPOSICAO_CURSOR = Duration.ofSeconds(5);

    private final ConversaRepository conversaRepository;
    private final MensagemRepository mensagemRepository;
    private final MensagemReacaoRepository reacaoRepository;
    private final ConexaoRepository conexaoRepository;
    private final UsuarioRepository usuarioRepository;
    private final Permissoes permissoes;
    private final PresencaService presenca;
    private final UploadUtil uploadUtil;

    public MensagemService(ConversaRepository conversaRepository,
                           MensagemRepository mensagemRepository,
                           MensagemReacaoRepository reacaoRepository,
                           ConexaoRepository conexaoRepository,
                           UsuarioRepository usuarioRepository,
                           Permissoes permissoes,
                           PresencaService presenca,
                           UploadUtil uploadUtil) {
        this.conversaRepository = conversaRepository;
        this.mensagemRepository = mensagemRepository;
        this.reacaoRepository = reacaoRepository;
        this.conexaoRepository = conexaoRepository;
        this.usuarioRepository = usuarioRepository;
        this.permissoes = permissoes;
        this.presenca = presenca;
        this.uploadUtil = uploadUtil;
    }

    /** Resultado do envio: {@code criada} é false quando a chave do cliente já tinha sido usada. */
    public record ResultadoEnvio(MensagemResponseDTO mensagem, boolean criada) {
    }

    // ------------------------------------------------------------------ consultas

    /** Lista de conversas. Consultar a lista também confirma a entrega das mensagens recebidas. */
    @Transactional
    public List<ConversaResponseDTO> listarConversas() {
        Long eu = permissoes.idUsuarioAtual();
        mensagemRepository.marcarComoEntregues(eu, Instant.now());
        List<Conversa> conversas = conversaRepository.listarDoUsuario(eu);
        if (conversas.isEmpty()) return List.of();

        List<Long> ids = conversas.stream().map(Conversa::getIdConversa).toList();
        Map<Long, Mensagem> ultimas = mensagemRepository.ultimasDasConversas(ids).stream()
                .collect(Collectors.toMap(m -> m.getConversa().getIdConversa(), m -> m));
        Map<Long, Long> naoLidas = new HashMap<>();
        for (Object[] linha : mensagemRepository.naoLidasPorConversa(ids, eu)) {
            naoLidas.put((Long) linha[0], (Long) linha[1]);
        }
        List<SituacaoConexaoMensagem.Vinculo> vinculos = conexaoRepository.vinculosDoUsuario(eu).stream()
                .map(SituacaoConexaoMensagem.Vinculo::de).toList();

        return conversas.stream()
                .map(c -> paraDTO(c, eu, ultimas.get(c.getIdConversa()), naoLidas.getOrDefault(c.getIdConversa(), 0L), vinculos))
                .toList();
    }

    @Transactional(readOnly = true)
    public ConversaResponseDTO buscarConversa(Long conversaId) {
        Long eu = permissoes.idUsuarioAtual();
        Conversa conversa = exigirParticipante(conversaId, eu);
        Long outroId = conversa.outroParticipante(eu).getIdUsuario();
        Mensagem ultima = mensagemRepository.ultimas(conversaId, PageRequest.of(0, 1)).stream().findFirst().orElse(null);
        long naoLidas = mensagemRepository.naoLidasPorConversa(List.of(conversaId), eu).stream()
                .mapToLong(l -> (Long) l[1]).sum();
        return paraDTO(conversa, eu, ultima, naoLidas, vinculosEntre(eu, outroId));
    }

    /**
     * Histórico em ordem de envio.
     *  - sem parâmetros: as últimas {@code limite} mensagens;
     *  - {@code antesDe}: as anteriores a uma mensagem (rolar para cima);
     *  - {@code desde}: o que foi criado, entregue, lido, editado, apagado ou recebeu reação a partir
     *    do cursor anterior.
     * Junto vem a presença da outra pessoa (online, visto por último, digitando).
     */
    @Transactional
    public HistoricoMensagensDTO historico(Long conversaId, Long antesDe, Instant desde, Integer limite) {
        Long eu = permissoes.idUsuarioAtual();
        // Antes de carregar a conversa: a atualização em lote limpa o contexto de persistência.
        mensagemRepository.marcarComoEntregues(eu, Instant.now());
        Conversa conversa = exigirParticipante(conversaId, eu);
        Instant cursor = Instant.now().minus(SOBREPOSICAO_CURSOR);

        List<Mensagem> mensagens;
        boolean temMais;
        if (desde != null) {
            mensagens = new ArrayList<>(mensagemRepository.alteradasDesde(conversaId, desde, PageRequest.of(0, LIMITE_MAXIMO + 1)));
            temMais = mensagens.size() > LIMITE_MAXIMO;
            if (temMais) mensagens = mensagens.subList(0, LIMITE_MAXIMO);
        } else {
            int tamanho = limite == null ? LIMITE_PADRAO : Math.max(1, Math.min(limite, LIMITE_MAXIMO));
            PageRequest pagina = PageRequest.of(0, tamanho + 1);
            mensagens = new ArrayList<>(antesDe == null
                    ? mensagemRepository.ultimas(conversaId, pagina)
                    : mensagemRepository.anteriores(conversaId, antesDe, pagina));
            temMais = mensagens.size() > tamanho;
            if (temMais) mensagens = new ArrayList<>(mensagens.subList(0, tamanho));
            Collections.reverse(mensagens);
        }

        Usuario outro = conversa.outroParticipante(eu);
        boolean conectados = situacaoCom(eu, outro).podeEnviar();
        Map<Long, List<ReacaoMensagemDTO>> reacoes = reacoesDe(mensagens, eu);
        return new HistoricoMensagensDTO(
                mensagens.stream().map(m -> paraDTO(m, eu, reacoes)).toList(),
                temMais,
                cursor,
                participante(outro, conectados),
                conectados && presenca.estaDigitando(conversaId, outro.getIdUsuario()));
    }

    /** Contador da navegação (consultado em todas as páginas): também confirma a entrega. */
    @Transactional
    public long contarNaoLidas() {
        Long eu = permissoes.idUsuarioAtual();
        mensagemRepository.marcarComoEntregues(eu, Instant.now());
        return mensagemRepository.contarNaoLidas(eu);
    }

    /** Se o usuário logado pode conversar com {@code usuarioId} (botão "Enviar mensagem" do perfil). */
    @Transactional(readOnly = true)
    public PermissaoMensagemDTO permissao(Long usuarioId) {
        Long eu = permissoes.idUsuarioAtual();
        Usuario outro = usuarioRepository.findById(usuarioId)
                .orElseThrow(() -> new EntityNotFoundException("Usuário não encontrado."));
        SituacaoConexaoMensagem situacao = situacaoCom(eu, outro);
        Long conversaId = Objects.equals(eu, usuarioId) ? null
                : conversaRepository.buscarEntre(eu, usuarioId).map(Conversa::getIdConversa).orElse(null);
        return new PermissaoMensagemDTO(participante(outro, situacao.podeEnviar()), situacao.podeEnviar(), situacao.name(),
                situacao.motivo(), conversaId);
    }

    /**
     * Pessoas com quem o usuário pode conversar: seguidores e quem ele segue, com conexão aceita
     * e conta ativa. Em ordem alfabética (o front agrupa e filtra).
     */
    @Transactional(readOnly = true)
    public List<ContatoMensagemDTO> contatos() {
        Long eu = permissoes.idUsuarioAtual();
        Map<Long, Long> conversaPorPessoa = new HashMap<>();
        for (Conversa c : conversaRepository.listarDoUsuario(eu)) {
            conversaPorPessoa.putIfAbsent(c.outroParticipante(eu).getIdUsuario(), c.getIdConversa());
        }

        Map<Long, Usuario> pessoas = new LinkedHashMap<>();
        Set<Long> seguidores = new HashSet<>();
        Set<Long> seguindo = new HashSet<>();
        for (Conexao c : conexaoRepository.aceitasDoUsuario(eu)) {
            boolean euSigo = Objects.equals(c.getSeguidor().getIdUsuario(), eu);
            Usuario outro = euSigo ? c.getSeguido() : c.getSeguidor();
            if (Objects.equals(outro.getIdUsuario(), eu) || !Boolean.TRUE.equals(outro.getActive())) continue;
            pessoas.putIfAbsent(outro.getIdUsuario(), outro);
            if (euSigo) seguindo.add(outro.getIdUsuario());
            else seguidores.add(outro.getIdUsuario());
        }

        Collator ordem = Collator.getInstance(Locale.forLanguageTag("pt-BR"));
        ordem.setStrength(Collator.PRIMARY);
        return pessoas.values().stream()
                .sorted(Comparator.comparing(u -> Optional.ofNullable(u.getNomeUsuario()).orElse(""), ordem))
                .map(u -> new ContatoMensagemDTO(
                        u.getIdUsuario(),
                        u.getNomeUsuario(),
                        u.getUrlImagemUsuario(),
                        seguidores.contains(u.getIdUsuario()),
                        seguindo.contains(u.getIdUsuario()),
                        presenca.online(u.getIdUsuario()),
                        presenca.ultimoAcesso(u),
                        conversaPorPessoa.get(u.getIdUsuario())))
                .toList();
    }

    // ------------------------------------------------------------------ alterações

    @Transactional
    public ResultadoEnvio enviar(MensagemRequestDTO dto) {
        Long eu = permissoes.idUsuarioAtual();
        String conteudo = conteudoValido(dto.conteudo(), false);
        String chave = chaveValida(dto.chaveCliente());

        Optional<ResultadoEnvio> repetido = envioRepetido(eu, chave, dto.destinatarioId());
        if (repetido.isPresent()) return repetido.get();

        Destino destino = prepararDestino(eu, dto.destinatarioId());
        Mensagem respostaA = respostaValida(dto.respostaAId(), eu, dto.destinatarioId());
        return new ResultadoEnvio(gravar(destino, conteudo, null, respostaA, chave), true);
    }

    /**
     * Foto (com legenda opcional). A imagem passa pelas mesmas validações das outras fotos da
     * plataforma (JPEG/PNG/WebP, até 10 MB). Se a gravação falhar, o arquivo é apagado.
     */
    @Transactional
    public ResultadoEnvio enviarImagem(Long destinatarioId, MultipartFile arquivo, String legenda, String chaveCliente,
                                       Long respostaAId) {
        Long eu = permissoes.idUsuarioAtual();
        if (destinatarioId == null) throw new BusinessException("Informe o destinatário.", "DESTINATARIO_OBRIGATORIO");
        if (arquivo == null || arquivo.isEmpty()) throw new BusinessException("Escolha uma foto para enviar.", "IMAGEM_OBRIGATORIA");
        String conteudo = conteudoValido(legenda, true);
        String chave = chaveValida(chaveCliente);

        Optional<ResultadoEnvio> repetido = envioRepetido(eu, chave, destinatarioId);
        if (repetido.isPresent()) return repetido.get();

        Destino destino = prepararDestino(eu, destinatarioId);
        Mensagem respostaA = respostaValida(respostaAId, eu, destinatarioId);
        String url = uploadUtil.salvarImagem(arquivo);
        // Se a transação não confirmar, o arquivo recém-gravado é removido.
        uploadUtil.limparAposTransacaoImagens(List.of(), List.of(url));
        return new ResultadoEnvio(gravar(destino, conteudo, url, respostaA, chave), true);
    }

    /** Usado quando dois envios com a mesma chave chegam juntos e um deles perde a corrida. */
    @Transactional(readOnly = true)
    public Optional<MensagemResponseDTO> buscarPorChave(String chaveCliente) {
        if (chaveCliente == null || chaveCliente.isBlank()) return Optional.empty();
        Long eu = permissoes.idUsuarioAtual();
        return mensagemRepository.findByRemetente_IdUsuarioAndChaveCliente(eu, chaveCliente.trim()).map(m -> paraDTO(m, eu));
    }

    /** Marca como lidas as mensagens recebidas na conversa. Devolve quantas mudaram. */
    @Transactional
    public int marcarComoLidas(Long conversaId) {
        Long eu = permissoes.idUsuarioAtual();
        exigirParticipante(conversaId, eu);
        return mensagemRepository.marcarComoLidas(conversaId, eu, Instant.now());
    }

    /** "Digitando…": o front avisa a cada poucos segundos enquanto a pessoa escreve. */
    @Transactional(readOnly = true)
    public void registrarDigitacao(Long conversaId) {
        Long eu = permissoes.idUsuarioAtual();
        exigirParticipante(conversaId, eu);
        presenca.registrarDigitacao(conversaId, eu);
    }

    @Transactional
    public MensagemResponseDTO editar(Long mensagemId, MensagemEdicaoRequestDTO dto) {
        Long eu = permissoes.idUsuarioAtual();
        Mensagem mensagem = exigirAutor(mensagemId, eu, "editar");
        if (mensagem.isExcluida()) {
            throw new BusinessException("Esta mensagem foi apagada.", "MENSAGEM_EXCLUIDA");
        }
        if (Instant.now().isAfter(mensagem.getDataEnvio().plus(PRAZO_EDICAO))) {
            throw new BusinessException("Só é possível editar uma mensagem até " + PRAZO_EDICAO.toMinutes()
                    + " minutos depois do envio.", "PRAZO_EDICAO_ENCERRADO");
        }
        exigirConexao(eu, mensagem.getConversa().outroParticipante(eu));

        String conteudo = conteudoValido(dto.conteudo(), mensagem.getUrlImagem() != null);
        if (!conteudo.equals(mensagem.getConteudo())) {
            Instant agora = Instant.now();
            mensagem.setConteudo(conteudo);
            mensagem.setDataEdicao(agora);
            mensagem.setDataAtualizacao(agora);
            mensagemRepository.save(mensagem);
        }
        return paraDTO(mensagem, eu);
    }

    /** Exclusão lógica: some o texto (e a foto) para os dois participantes e fica o aviso "mensagem apagada". */
    @Transactional
    public void excluir(Long mensagemId) {
        Long eu = permissoes.idUsuarioAtual();
        Mensagem mensagem = exigirAutor(mensagemId, eu, "apagar");
        if (mensagem.isExcluida()) return;
        if (mensagem.getUrlImagem() != null) {
            uploadUtil.limparAposTransacaoImagens(List.of(mensagem.getUrlImagem()), List.of());
            mensagem.setUrlImagem(null);
        }
        mensagem.setExcluida(true);
        mensagem.setConteudo("");
        mensagem.setDataAtualizacao(Instant.now());
        mensagemRepository.save(mensagem);
    }

    /**
     * Reage com um emoji (reagir de novo troca o emoji; o mesmo emoji de novo remove a reação, como
     * no WhatsApp). Qualquer participante conectado pode reagir a qualquer mensagem da conversa.
     */
    @Transactional
    public MensagemResponseDTO reagir(Long mensagemId, String emoji) {
        Long eu = permissoes.idUsuarioAtual();
        Mensagem mensagem = exigirMensagemDaConversa(mensagemId, eu);
        if (mensagem.isExcluida()) throw new BusinessException("Esta mensagem foi apagada.", "MENSAGEM_EXCLUIDA");
        exigirConexao(eu, mensagem.getConversa().outroParticipante(eu));
        String valido = emojiValido(emoji);

        Optional<MensagemReacao> atual = reacaoRepository.findByMensagem_IdMensagemAndUsuario_IdUsuario(mensagemId, eu);
        if (atual.isPresent() && atual.get().getEmoji().equals(valido)) {
            reacaoRepository.delete(atual.get());
        } else {
            MensagemReacao reacao = atual.orElseGet(() -> {
                MensagemReacao nova = new MensagemReacao();
                nova.setMensagem(mensagem);
                nova.setUsuario(usuarioRepository.getReferenceById(eu));
                return nova;
            });
            reacao.setEmoji(valido);
            reacao.setDataReacao(Instant.now());
            reacaoRepository.save(reacao);
        }
        mensagem.setDataAtualizacao(Instant.now());
        mensagemRepository.saveAndFlush(mensagem);
        return paraDTO(mensagem, eu);
    }

    @Transactional
    public MensagemResponseDTO removerReacao(Long mensagemId) {
        Long eu = permissoes.idUsuarioAtual();
        Mensagem mensagem = exigirMensagemDaConversa(mensagemId, eu);
        reacaoRepository.findByMensagem_IdMensagemAndUsuario_IdUsuario(mensagemId, eu).ifPresent(r -> {
            reacaoRepository.delete(r);
            mensagem.setDataAtualizacao(Instant.now());
            mensagemRepository.saveAndFlush(mensagem);
        });
        return paraDTO(mensagem, eu);
    }

    // ------------------------------------------------------------------ envio (partes comuns)

    private record Destino(Usuario remetente, Usuario destinatario) {
    }

    private Optional<ResultadoEnvio> envioRepetido(Long eu, String chave, Long destinatarioId) {
        // Reenvio de uma tentativa que já chegou ao servidor (ex.: a resposta se perdeu na rede).
        if (chave == null) return Optional.empty();
        return mensagemRepository.findByRemetente_IdUsuarioAndChaveCliente(eu, chave).map(m -> {
            if (!m.getConversa().temParticipante(destinatarioId)) {
                throw new BusinessException("Esta chave de envio já foi usada em outra conversa.", "CHAVE_ENVIO_REPETIDA");
            }
            return new ResultadoEnvio(paraDTO(m, eu), false);
        });
    }

    private Destino prepararDestino(Long eu, Long destinatarioId) {
        if (Objects.equals(eu, destinatarioId)) {
            throw new BusinessException(SituacaoConexaoMensagem.MESMO_USUARIO.motivo(), "MENSAGEM_PARA_SI");
        }
        Usuario remetente = usuarioRepository.findById(eu)
                .orElseThrow(() -> new EntityNotFoundException("Usuário não encontrado."));
        Usuario destinatario = usuarioRepository.findById(destinatarioId)
                .orElseThrow(() -> new EntityNotFoundException("Destinatário não encontrado."));
        exigirConexao(eu, destinatario);
        return new Destino(remetente, destinatario);
    }

    private MensagemResponseDTO gravar(Destino destino, String conteudo, String urlImagem, Mensagem respostaA, String chave) {
        Long eu = destino.remetente().getIdUsuario();
        Conversa conversa = conversaRepository.buscarEntre(eu, destino.destinatario().getIdUsuario())
                .orElseGet(() -> conversaRepository.saveAndFlush(Conversa.entre(destino.remetente(), destino.destinatario())));

        Instant agora = Instant.now();
        Mensagem mensagem = new Mensagem();
        mensagem.setConversa(conversa);
        mensagem.setRemetente(destino.remetente());
        mensagem.setConteudo(conteudo);
        mensagem.setUrlImagem(urlImagem);
        mensagem.setRespostaA(respostaA);
        mensagem.setDataEnvio(agora);
        mensagem.setDataAtualizacao(agora);
        mensagem.setChaveCliente(chave);
        // O destinatário está com a plataforma aberta agora: a mensagem já chega como entregue.
        if (presenca.online(destino.destinatario().getIdUsuario())) mensagem.setDataEntrega(agora);
        mensagem = mensagemRepository.saveAndFlush(mensagem);

        conversa.setDataUltimaMensagem(agora);
        conversaRepository.save(conversa);
        presenca.pararDigitacao(conversa.getIdConversa(), eu);
        return paraDTO(mensagem, eu);
    }

    /** A mensagem citada precisa existir e ser da conversa entre as mesmas duas pessoas. */
    private Mensagem respostaValida(Long respostaAId, Long eu, Long destinatarioId) {
        if (respostaAId == null) return null;
        Mensagem citada = mensagemRepository.findById(respostaAId)
                .orElseThrow(() -> new BusinessException("A mensagem respondida não existe mais.", "RESPOSTA_INEXISTENTE"));
        Conversa c = citada.getConversa();
        if (!c.temParticipante(eu) || !c.temParticipante(destinatarioId)) {
            throw new BusinessException("Só é possível responder a mensagens desta conversa.", "RESPOSTA_OUTRA_CONVERSA");
        }
        return citada;
    }

    // ------------------------------------------------------------------ regras

    private Conversa exigirParticipante(Long conversaId, Long eu) {
        Conversa conversa = conversaRepository.findById(conversaId)
                .orElseThrow(() -> new EntityNotFoundException("Conversa não encontrada."));
        if (!conversa.temParticipante(eu)) {
            throw new AccessDeniedException("Você não participa desta conversa.");
        }
        return conversa;
    }

    private Mensagem exigirMensagemDaConversa(Long mensagemId, Long eu) {
        Mensagem mensagem = mensagemRepository.findById(mensagemId)
                .orElseThrow(() -> new EntityNotFoundException("Mensagem não encontrada."));
        if (!mensagem.getConversa().temParticipante(eu)) {
            throw new AccessDeniedException("Você não participa desta conversa.");
        }
        return mensagem;
    }

    private Mensagem exigirAutor(Long mensagemId, Long eu, String acao) {
        Mensagem mensagem = exigirMensagemDaConversa(mensagemId, eu);
        if (!Objects.equals(mensagem.getRemetente().getIdUsuario(), eu)) {
            throw new AccessDeniedException("Só quem enviou a mensagem pode " + acao + ".");
        }
        return mensagem;
    }

    /** A regra central: sem conexão aceita (verificada agora, no banco), nada é enviado. */
    private void exigirConexao(Long eu, Usuario outro) {
        SituacaoConexaoMensagem situacao = situacaoCom(eu, outro);
        if (!situacao.podeEnviar()) {
            throw new AccessDeniedException(situacao.motivo());
        }
    }

    private SituacaoConexaoMensagem situacaoCom(Long eu, Usuario outro) {
        return SituacaoConexaoMensagem.avaliar(eu, outro.getIdUsuario(), Boolean.TRUE.equals(outro.getActive()),
                vinculosEntre(eu, outro.getIdUsuario()));
    }

    private List<SituacaoConexaoMensagem.Vinculo> vinculosEntre(Long eu, Long outroId) {
        return conexaoRepository.vinculosEntre(eu, outroId).stream().map(SituacaoConexaoMensagem.Vinculo::de).toList();
    }

    /** {@code legendaOpcional}: em fotos o texto é a legenda, que pode ficar vazia. */
    private static String conteudoValido(String bruto, boolean legendaOpcional) {
        String conteudo = bruto == null ? "" : bruto.strip();
        if (conteudo.isEmpty() && !legendaOpcional) {
            throw new BusinessException("A mensagem não pode ficar vazia.", "MENSAGEM_VAZIA");
        }
        if (conteudo.length() > TAMANHO_MAXIMO) {
            throw new BusinessException("A mensagem pode ter no máximo " + TAMANHO_MAXIMO + " caracteres.", "MENSAGEM_LONGA");
        }
        return conteudo;
    }

    private static String chaveValida(String bruta) {
        if (bruta == null || bruta.isBlank()) return null;
        String chave = bruta.trim();
        if (chave.length() > 64) throw new BusinessException("Chave de envio inválida.", "CHAVE_ENVIO_INVALIDA");
        return chave;
    }

    /** Um emoji (ou sequência de emoji, como 👍🏽 ou ❤️‍🔥): sem letras, números ou espaços. */
    static String emojiValido(String bruto) {
        String emoji = bruto == null ? "" : bruto.strip();
        long pontos = emoji.codePoints().count();
        boolean temTexto = emoji.codePoints().anyMatch(cp -> Character.isLetterOrDigit(cp) || Character.isWhitespace(cp)
                || cp == '<' || cp == '>' || cp == '&' || cp == '"' || cp == '\'');
        if (emoji.isEmpty() || pontos > 10 || temTexto) {
            throw new BusinessException("Reação inválida. Escolha um emoji.", "REACAO_INVALIDA");
        }
        return emoji;
    }

    // ------------------------------------------------------------------ conversão

    private ConversaResponseDTO paraDTO(Conversa conversa, Long eu, Mensagem ultima, long naoLidas,
                                        List<SituacaoConexaoMensagem.Vinculo> vinculos) {
        Usuario outro = conversa.outroParticipante(eu);
        SituacaoConexaoMensagem situacao = SituacaoConexaoMensagem.avaliar(eu, outro.getIdUsuario(),
                Boolean.TRUE.equals(outro.getActive()), vinculos);
        boolean conectados = situacao.podeEnviar();
        return new ConversaResponseDTO(
                conversa.getIdConversa(),
                participante(outro, conectados),
                ultima == null ? null : paraDTO(ultima, eu),
                naoLidas,
                conectados,
                situacao.name(),
                situacao.motivo(),
                conversa.getDataUltimaMensagem(),
                conectados && presenca.estaDigitando(conversa.getIdConversa(), outro.getIdUsuario()));
    }

    private MensagemResponseDTO paraDTO(Mensagem m, Long eu) {
        return paraDTO(m, eu, reacoesDe(List.of(m), eu));
    }

    private MensagemResponseDTO paraDTO(Mensagem m, Long eu, Map<Long, List<ReacaoMensagemDTO>> reacoes) {
        Long remetenteId = m.getRemetente().getIdUsuario();
        return new MensagemResponseDTO(
                m.getIdMensagem(),
                m.getConversa().getIdConversa(),
                remetenteId,
                m.isExcluida() ? null : m.getConteudo(),
                m.getDataEnvio(),
                m.isLida(),
                m.getDataLeitura(),
                m.getDataEdicao(),
                m.isExcluida(),
                Objects.equals(remetenteId, eu),
                m.getDataEntrega(),
                m.isExcluida() ? null : m.getUrlImagem(),
                m.isExcluida() ? null : resumoResposta(m.getRespostaA(), eu),
                m.isExcluida() ? List.of() : reacoes.getOrDefault(m.getIdMensagem(), List.of()));
    }

    private static RespostaMensagemDTO resumoResposta(Mensagem citada, Long eu) {
        if (citada == null) return null;
        Long autor = citada.getRemetente().getIdUsuario();
        String texto = citada.isExcluida() ? null : citada.getConteudo();
        if (texto != null && texto.length() > TAMANHO_TRECHO_RESPOSTA) {
            texto = texto.substring(0, TAMANHO_TRECHO_RESPOSTA - 1).stripTrailing() + "…";
        }
        return new RespostaMensagemDTO(citada.getIdMensagem(), autor, texto,
                !citada.isExcluida() && citada.getUrlImagem() != null, citada.isExcluida(), Objects.equals(autor, eu));
    }

    /** Reações de um lote de mensagens numa consulta só. */
    private Map<Long, List<ReacaoMensagemDTO>> reacoesDe(List<Mensagem> mensagens, Long eu) {
        List<Long> ids = mensagens.stream().filter(m -> !m.isExcluida()).map(Mensagem::getIdMensagem).toList();
        if (ids.isEmpty()) return Map.of();
        Map<Long, List<ReacaoMensagemDTO>> porMensagem = new HashMap<>();
        for (MensagemReacao r : reacaoRepository.dasMensagens(ids)) {
            Long autor = r.getUsuario().getIdUsuario();
            porMensagem.computeIfAbsent(r.getMensagem().getIdMensagem(), k -> new ArrayList<>())
                    .add(new ReacaoMensagemDTO(r.getEmoji(), autor, Objects.equals(autor, eu)));
        }
        return porMensagem;
    }

    /** Presença ("online", "visto por último") só para quem tem conexão aceita. */
    private ParticipanteConversaDTO participante(Usuario u, boolean mostrarPresenca) {
        return new ParticipanteConversaDTO(u.getIdUsuario(), u.getNomeUsuario(), u.getUrlImagemUsuario(),
                mostrarPresenca && presenca.online(u.getIdUsuario()),
                mostrarPresenca ? presenca.ultimoAcesso(u) : null);
    }
}
