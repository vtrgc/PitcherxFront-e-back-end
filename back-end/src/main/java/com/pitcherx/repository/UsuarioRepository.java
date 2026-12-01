package com.pitcherx.repository;

import com.pitcherx.model.Usuario;
import com.pitcherx.security.RoleType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface UsuarioRepository extends JpaRepository<Usuario, Long> {

    boolean existsUsuarioByEmailUsuario(String emailUsuario);

    boolean existsUsuarioByEmailUsuarioAndIdUsuarioNot(String emailUsuario, Long idUsuario);

    Optional<Usuario> findUserByEmailUsuario(String emailUsuario);

    Optional<Usuario> findByCodigoVerificacao(String codigoVerificacao);

    List<Usuario> findByRoles_NomeRole(RoleType role);

    List<Usuario> findByStatusAnaliseIdentidade(String statusAnaliseIdentidade);

    Page<Usuario> findByStatusAnaliseIdentidade(String statusAnaliseIdentidade, Pageable pageable);

    /** Fila da análise de identidade: só quem já enviou a foto (o cadastro pode estar no meio). */
    Page<Usuario> findByStatusAnaliseIdentidadeAndUrlComprovanteIdentidadeIsNotNull(String statusAnaliseIdentidade, Pageable pageable);

    /**
     * Fila da análise de identidade: quem já enviou documentos (ou, nas contas antigas, a foto de
     * verificação). O cadastro de quem ainda não enviou nada pode estar no meio.
     */
    @org.springframework.data.jpa.repository.Query(
            value = "SELECT u FROM Usuario u WHERE u.statusAnaliseIdentidade = :status AND (u.urlComprovanteIdentidade IS NOT NULL"
                    + " OR EXISTS (SELECT 1 FROM DocumentoIdentidade d WHERE d.usuario = u))",
            countQuery = "SELECT COUNT(u) FROM Usuario u WHERE u.statusAnaliseIdentidade = :status AND (u.urlComprovanteIdentidade IS NOT NULL"
                    + " OR EXISTS (SELECT 1 FROM DocumentoIdentidade d WHERE d.usuario = u))")
    Page<Usuario> filaAnaliseIdentidade(@org.springframework.data.repository.query.Param("status") String status, Pageable pageable);

    /** Grava o "visto por último" sem carregar a entidade nem mexer em data_atualizacao_usuario. */
    @org.springframework.data.jpa.repository.Modifying
    @org.springframework.data.jpa.repository.Query("UPDATE Usuario u SET u.ultimoAcesso = :instante WHERE u.idUsuario = :id")
    int registrarUltimoAcesso(@org.springframework.data.repository.query.Param("id") Long id,
                              @org.springframework.data.repository.query.Param("instante") java.time.Instant instante);
}
