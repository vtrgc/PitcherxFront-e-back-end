package com.pitcherx.repository;

import com.pitcherx.model.MensagemReacao;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface MensagemReacaoRepository extends JpaRepository<MensagemReacao, Long> {

    /** Reações de um lote de mensagens (o histórico monta todas de uma vez, sem N+1). */
    @Query("SELECT r FROM MensagemReacao r JOIN FETCH r.usuario WHERE r.mensagem.idMensagem IN :ids ORDER BY r.idReacao ASC")
    List<MensagemReacao> dasMensagens(@Param("ids") Collection<Long> ids);

    Optional<MensagemReacao> findByMensagem_IdMensagemAndUsuario_IdUsuario(Long mensagemId, Long usuarioId);

    /** Exclusão de conta: as reações das conversas de que o usuário participa (antes das mensagens). */
    @Modifying
    @Query("DELETE FROM MensagemReacao r WHERE r.mensagem.idMensagem IN (SELECT m.idMensagem FROM Mensagem m "
            + "WHERE m.conversa.usuarioA.idUsuario = :usuarioId OR m.conversa.usuarioB.idUsuario = :usuarioId)")
    int apagarDasConversasDoUsuario(@Param("usuarioId") Long usuarioId);
}
