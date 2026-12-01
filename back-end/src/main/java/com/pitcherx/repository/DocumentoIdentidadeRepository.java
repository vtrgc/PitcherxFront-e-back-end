package com.pitcherx.repository;

import com.pitcherx.model.DocumentoIdentidade;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface DocumentoIdentidadeRepository extends JpaRepository<DocumentoIdentidade, Long> {

    List<DocumentoIdentidade> findByUsuario_IdUsuarioOrderByIdDocumentoAsc(Long idUsuario);

    List<DocumentoIdentidade> findByUsuario_IdUsuarioInOrderByIdDocumentoAsc(Collection<Long> idsUsuarios);

    Optional<DocumentoIdentidade> findByIdDocumentoAndUsuario_IdUsuario(Long idDocumento, Long idUsuario);

    boolean existsByUsuario_IdUsuario(Long idUsuario);

    @Modifying(flushAutomatically = true)
    @Query("delete from DocumentoIdentidade d where d.usuario.idUsuario = :idUsuario")
    void apagarDoUsuario(@Param("idUsuario") Long idUsuario);
}
