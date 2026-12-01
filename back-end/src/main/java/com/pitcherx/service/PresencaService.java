package com.pitcherx.service;

import com.pitcherx.model.Usuario;
import com.pitcherx.repository.UsuarioRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Presença para as mensagens: "online", "visto por último" e "digitando…".
 *
 * Fica em memória (o front consulta a cada poucos segundos, então cada requisição autenticada
 * já é um sinal de vida). O "visto por último" também é gravado no banco, no máximo uma vez por
 * minuto por pessoa, para sobreviver a um reinício do servidor.
 */
@Service
public class PresencaService {

    private static final Logger LOG = LoggerFactory.getLogger(PresencaService.class);

    /** Sem requisições há mais tempo que isso = offline (o contador do front consulta a cada 30 s). */
    static final Duration JANELA_ONLINE = Duration.ofSeconds(70);
    /** O front avisa a cada ~2,5 s enquanto a pessoa digita. */
    static final Duration JANELA_DIGITANDO = Duration.ofSeconds(6);
    static final Duration INTERVALO_GRAVACAO = Duration.ofMinutes(1);

    private final Map<Long, Instant> atividade = new ConcurrentHashMap<>();
    private final Map<Long, Instant> gravadoEm = new ConcurrentHashMap<>();
    /** chave "conversaId:usuarioId" → último aviso de digitação. */
    private final Map<String, Instant> digitando = new ConcurrentHashMap<>();

    private final UsuarioRepository usuarioRepository;
    private final TransactionTemplate transacao;

    public PresencaService(UsuarioRepository usuarioRepository, PlatformTransactionManager transactionManager) {
        this.usuarioRepository = usuarioRepository;
        this.transacao = new TransactionTemplate(transactionManager);
    }

    /** Chamado pelo filtro de segurança a cada requisição autenticada. Nunca interrompe a requisição. */
    public void registrarAtividade(Long usuarioId) {
        if (usuarioId == null) return;
        Instant agora = Instant.now();
        atividade.put(usuarioId, agora);
        Instant ultimaGravacao = gravadoEm.get(usuarioId);
        if (ultimaGravacao != null && ultimaGravacao.plus(INTERVALO_GRAVACAO).isAfter(agora)) return;
        gravadoEm.put(usuarioId, agora);
        try {
            transacao.executeWithoutResult(status -> usuarioRepository.registrarUltimoAcesso(usuarioId, agora));
        } catch (RuntimeException e) {
            LOG.debug("Não foi possível gravar o último acesso de {}: {}", usuarioId, e.getMessage());
        }
    }

    public boolean online(Long usuarioId) {
        Instant ultima = atividade.get(usuarioId);
        return ultima != null && ultima.plus(JANELA_ONLINE).isAfter(Instant.now());
    }

    /** O mais recente entre a memória e o banco (null = nunca entrou depois desta versão). */
    public Instant ultimoAcesso(Usuario usuario) {
        Instant memoria = atividade.get(usuario.getIdUsuario());
        Instant banco = usuario.getUltimoAcesso();
        if (memoria == null) return banco;
        if (banco == null) return memoria;
        return memoria.isAfter(banco) ? memoria : banco;
    }

    public void registrarDigitacao(Long conversaId, Long usuarioId) {
        digitando.put(conversaId + ":" + usuarioId, Instant.now());
    }

    /** A mensagem foi enviada: o "digitando…" some na hora, sem esperar a janela expirar. */
    public void pararDigitacao(Long conversaId, Long usuarioId) {
        digitando.remove(conversaId + ":" + usuarioId);
    }

    public boolean estaDigitando(Long conversaId, Long usuarioId) {
        String chave = conversaId + ":" + usuarioId;
        Instant ultimo = digitando.get(chave);
        if (ultimo == null) return false;
        if (ultimo.plus(JANELA_DIGITANDO).isAfter(Instant.now())) return true;
        digitando.remove(chave, ultimo);
        return false;
    }
}
