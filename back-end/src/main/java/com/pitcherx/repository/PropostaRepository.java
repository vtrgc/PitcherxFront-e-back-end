package com.pitcherx.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;
import com.pitcherx.model.Proposta;

import jakarta.persistence.LockModeType;

import java.util.List;
import java.util.Optional;

@Repository
public interface PropostaRepository extends JpaRepository<Proposta, Long> {

    List<Proposta> findByProjeto_IdProjeto(Long projetoId);

    /** Trava a proposta enquanto o status muda (aceites simultâneos não passam duas vezes). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM Proposta p WHERE p.idProposta = ?1")
    Optional<Proposta> findByIdParaAtualizar(Long idProposta);

}
