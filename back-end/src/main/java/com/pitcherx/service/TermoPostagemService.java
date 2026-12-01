package com.pitcherx.service;

import com.pitcherx.dto.termoPostagem.AceiteTermosPostagemDTO;
import com.pitcherx.dto.termoPostagem.TermoPostagemRequestDTO;
import com.pitcherx.dto.termoPostagem.TermoPostagemResponseDTO;
import com.pitcherx.mapper.TermoPostagemMapper;
import com.pitcherx.model.TermoPostagem;
import com.pitcherx.model.Usuario;
import com.pitcherx.repository.TermoPostagemRepository;
import com.pitcherx.repository.UsuarioRepository;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Service
public class TermoPostagemService {

    private final TermoPostagemRepository termoPostagemRepository;
    private final TermoPostagemMapper termoPostagemMapper;
    private final UsuarioRepository usuarioRepository;

    public TermoPostagemService(TermoPostagemRepository termoPostagemRepository, TermoPostagemMapper termoPostagemMapper,
                                UsuarioRepository usuarioRepository) {
        this.termoPostagemRepository = termoPostagemRepository;
        this.termoPostagemMapper = termoPostagemMapper;
        this.usuarioRepository = usuarioRepository;
    }

    /** O usuário precisa aceitar os termos antes de publicar? (há termos e ainda não aceitou) */
    @Transactional(readOnly = true)
    public boolean aceiteNecessario(Usuario usuario) {
        return usuario.getDataAceiteTermosPostagem() == null && termoPostagemRepository.count() > 0;
    }

    @Transactional(readOnly = true)
    public AceiteTermosPostagemDTO situacaoAceite(Long idUsuario) {
        Usuario usuario = usuarioRepository.findById(idUsuario)
                .orElseThrow(() -> new EntityNotFoundException("Sem usuário com o ID informado!"));
        return new AceiteTermosPostagemDTO(aceiteNecessario(usuario), usuario.getDataAceiteTermosPostagem());
    }

    /**
     * Registra o aceite dos termos de postagem. A lista precisa conter todos os termos
     * cadastrados no momento — se o ADM incluiu um termo depois que a tela abriu, o aceite é
     * recusado para que o usuário leia a versão atual.
     */
    @Transactional
    public AceiteTermosPostagemDTO aceitarTermos(Long idUsuario, List<Long> termoIds) {
        Usuario usuario = usuarioRepository.findById(idUsuario)
                .orElseThrow(() -> new EntityNotFoundException("Sem usuário com o ID informado!"));

        Set<Long> aceitos = new HashSet<>(termoIds == null ? List.of() : termoIds);
        boolean faltaAlgum = termoPostagemRepository.findAll().stream()
                .anyMatch(t -> !aceitos.contains(t.getIdTermoPostagem()));
        if (faltaAlgum) {
            throw new IllegalArgumentException("Os termos de postagem foram atualizados. Leia e aceite todos os termos vigentes.");
        }

        usuario.setDataAceiteTermosPostagem(LocalDateTime.now());
        usuarioRepository.save(usuario);
        return new AceiteTermosPostagemDTO(false, usuario.getDataAceiteTermosPostagem());
    }

    @Transactional(readOnly = true)
    public List<TermoPostagemResponseDTO> listarTermosPostagem(){
        return termoPostagemRepository.findAll().stream()
                .map(termoPostagemMapper::toDTO)
                .toList();
    }

    @Transactional(readOnly = true)
    public TermoPostagemResponseDTO buscarTermoPostagemPorId(Long id){
        TermoPostagem termoPostagem = termoPostagemRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Sem termo de postagem com o ID informado!"));
        return termoPostagemMapper.toDTO(termoPostagem);
    }

    @Transactional
    public TermoPostagemResponseDTO criarTermoPostagem(TermoPostagemRequestDTO termoPostagemRequestDTO){
        if (termoPostagemRepository.existsByTituloTermoPostagem(termoPostagemRequestDTO.tituloTermoPostagem())){
            throw new IllegalArgumentException("Já existe um termo de postagem com esse título!");
        }

        TermoPostagem termoPostagem = termoPostagemMapper.toEntity(termoPostagemRequestDTO);

        TermoPostagem salvo = termoPostagemRepository.save(termoPostagem);
        return termoPostagemMapper.toDTO(salvo);
    }

    @Transactional
    public TermoPostagemResponseDTO atualizarTermoPostagem(Long idTermoPostagem, TermoPostagemRequestDTO termoPostagemRequestDTO){
        TermoPostagem termoPostagem = termoPostagemRepository.findById(idTermoPostagem)
                .orElseThrow(() -> new EntityNotFoundException("Sem termo de postagem com o ID informado!"));

        if (termoPostagemRepository.existsByTituloTermoPostagemAndIdTermoPostagemNot(termoPostagemRequestDTO.tituloTermoPostagem(), idTermoPostagem)){
            throw new IllegalArgumentException("Já existe um termo de postagem com esse título!");
        }

        termoPostagemMapper.updateFromDTO(termoPostagemRequestDTO, termoPostagem);

        TermoPostagem salvo = termoPostagemRepository.save(termoPostagem);
        return termoPostagemMapper.toDTO(salvo);
    }

    @Transactional
    public void deletarTermoPostagem(Long idTermoPostagem){
        if (!termoPostagemRepository.existsById(idTermoPostagem)){
            throw new EntityNotFoundException("Sem termo de postagem com o ID informado!");
        }
        try {
            termoPostagemRepository.deleteById(idTermoPostagem);
        } catch (DataIntegrityViolationException e) {
            throw new IllegalStateException("Não é possível deletar o termo de postagem, pois ele está associada a outras entidades!");
        }
    }

}
