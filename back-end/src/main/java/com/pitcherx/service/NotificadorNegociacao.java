package com.pitcherx.service;

import com.pitcherx.model.Notificacao;
import com.pitcherx.model.Usuario;
import com.pitcherx.repository.NotificacaoRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * Avisos das etapas da negociação (proposta, contraproposta e contrato) para a outra parte.
 * Tipos usados: PROPOSTA_ACEITA, PROPOSTA_RECUSADA, CONTRATO_PENDENTE e CONTRATO_CONFIRMADO
 * (as contrapropostas continuam com os tipos CONTRAPROPOSTA_*).
 */
@Component
@RequiredArgsConstructor
public class NotificadorNegociacao {

    private final NotificacaoRepository notificacaoRepository;

    public void notificar(Usuario destinatario, String titulo, String mensagem, String tipo, Long referenciaId) {
        if (destinatario == null) return;
        Notificacao notificacao = new Notificacao();
        notificacao.setUsuario(destinatario);
        notificacao.setTitulo(titulo);
        notificacao.setMensagem(mensagem);
        notificacao.setTipo(tipo);
        notificacao.setReferenciaId(referenciaId);
        notificacaoRepository.save(notificacao);
    }
}
