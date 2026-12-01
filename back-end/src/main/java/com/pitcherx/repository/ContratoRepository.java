package com.pitcherx.repository;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;
import com.pitcherx.model.Contrato;

import jakarta.persistence.LockModeType;

@Repository
public interface ContratoRepository extends JpaRepository<Contrato, Long> {

    /** Contratos que formalizam a proposta (no fluxo atual existe no máximo um). */
    @Query("SELECT c FROM Contrato c WHERE c.proposta.idProposta = ?1 ORDER BY c.idContrato DESC")
    List<Contrato> findByPropostaId(Long idProposta);

    @Query("SELECT COUNT(c) > 0 FROM Contrato c WHERE c.proposta.idProposta = ?1")
    boolean existsByPropostaId(Long idProposta);

    @Query("SELECT COUNT(c) > 0 FROM Contrato c WHERE c.proposta.idProposta = ?1 AND c.statusContrato = ?2")
    boolean existsByPropostaIdAndStatusContrato(Long idProposta, String statusContrato);

    /** Trava a linha do contrato durante a confirmação (evita aceite repetido em paralelo). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM Contrato c WHERE c.idContrato = ?1")
    Optional<Contrato> findByIdParaAtualizar(Long idContrato);

}
