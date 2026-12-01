package com.pitcherx.service;

import com.pitcherx.dto.contraProposta.ContraPropostaRequestDTO;
import com.pitcherx.dto.contraProposta.ContraPropostaResponseDTO;
import com.pitcherx.dto.proposta.PropostaRequestDTO;
import com.pitcherx.dto.proposta.PropostaResponseDTO;
import com.pitcherx.exceptions.BusinessException;
import com.pitcherx.mapper.ContraPropostaMapper;
import com.pitcherx.mapper.PropostaMapper;
import com.pitcherx.model.Projeto;
import com.pitcherx.model.ProjetoUsuario;
import com.pitcherx.model.Proposta;
import com.pitcherx.model.TipoVinculo;
import com.pitcherx.model.Usuario;
import com.pitcherx.model.ContraProposta;
import com.pitcherx.repository.ContraPropostaRepository;
import com.pitcherx.repository.ContratoRepository;
import com.pitcherx.repository.ProjetoRepository;
import com.pitcherx.repository.ProjetoUsuarioRepository;
import com.pitcherx.repository.PropostaRepository;
import com.pitcherx.repository.TipoVinculoRepository;
import jakarta.persistence.EntityNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class PropostaService {

    private final PropostaRepository propostaRepository;
    private final PropostaMapper propostaMapper;
    private final ProjetoRepository projetoRepository;
    private final ContratoRepository contratoRepository;
    private final ContraPropostaRepository contraPropostaRepository;
    private final ProjetoUsuarioRepository projetoUsuarioRepository;
    private final TipoVinculoRepository tipoVinculoRepository;
    private final NotificadorNegociacao notificador;

    @Transactional(readOnly = true)
    public List<PropostaResponseDTO> listarPropostas(){
        return propostaRepository.findAll().stream()
                .map(propostaMapper::toDTO)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<PropostaResponseDTO> listarPropostasByProjeto(Long projetoId){
        List<Proposta> propostas = propostaRepository.findByProjeto_IdProjeto(projetoId);
        return propostas.stream()
                .map(propostaMapper::toDTO)
                .toList();
    }

    @Transactional(readOnly = true)
    public PropostaResponseDTO buscarPropostaPorId(Long idProposta) {
        Proposta proposta = propostaRepository.findById(idProposta)
                .orElseThrow(() -> new EntityNotFoundException("Sem proposta com o ID informado!"));
        return propostaMapper.toDTO(proposta);
    }

    @Transactional
    public PropostaResponseDTO criarProposta(PropostaRequestDTO propostaRequestDTO, Usuario usuarioLogado) {

        Proposta proposta = propostaMapper.toEntity(propostaRequestDTO);

        Projeto projeto = projetoRepository.findById(propostaRequestDTO.projetoId())
                .orElseThrow(() -> new EntityNotFoundException("Sem projeto com o ID informado!"));
        if (projeto.getUsuarioCriador() != null && projeto.getUsuarioCriador().getIdUsuario().equals(usuarioLogado.getIdUsuario())) {
            throw new BusinessException("Você não pode enviar proposta para o seu próprio projeto.", "PROPOSTA_PROPRIO_PROJETO");
        }
        if (propostaRequestDTO.valorProposta() != null && propostaRequestDTO.valorProposta() < 0) {
            throw new BusinessException("O valor da proposta não pode ser negativo.", "VALOR_INVALIDO");
        }
        // Uma negociação em aberto por pessoa e projeto (em negociação ou já acordada, aguardando
        // o contrato): evita propostas duplicadas.
        boolean jaTemAberta = propostaRepository.findByProjeto_IdProjeto(projeto.getIdProjeto()).stream()
                .anyMatch(p -> p.getUsuario() != null && p.getUsuario().getIdUsuario().equals(usuarioLogado.getIdUsuario())
                        && (Proposta.PENDENTE.equals(p.getStatusProposta()) || Proposta.ACORDADA.equals(p.getStatusProposta())));
        if (jaTemAberta) {
            throw new BusinessException("Você já tem uma proposta em negociação neste projeto.", "PROPOSTA_DUPLICADA");
        }
        proposta.setProjeto(projeto);

        proposta.setUsuario(usuarioLogado);
        proposta.setStatusProposta(Proposta.PENDENTE);

        Proposta salvo = propostaRepository.save(proposta);
        return propostaMapper.toDTO(salvo);
    }

    /**
     * Aceite dos termos pelo criador do projeto: a proposta passa de PENDENTE para ACORDADA com o
     * valor que está nela (o original ou o de uma contraproposta aceita). Não conclui a negociação:
     * o próximo passo é o criador formalizar e confirmar o contrato (ContratoService), que é quando
     * o autor vira sócio e o valor entra no arrecadado.
     */
    @Transactional
    public PropostaResponseDTO aceitarProposta(Long idProposta, Usuario usuarioLogado) {
        Proposta proposta = propostaRepository.findByIdParaAtualizar(idProposta)
                .orElseThrow(() -> new EntityNotFoundException("Sem proposta com o ID informado!"));

        Projeto projeto = proposta.getProjeto();
        if (projeto == null) {
            throw new BusinessException("Proposta não está vinculada a nenhum projeto.", "PROPOSTA_SEM_PROJETO");
        }

        // Somente o proprietário do projeto pode aceitar a proposta
        if (!ehCriadorDoProjeto(projeto, usuarioLogado)) {
            throw new BusinessException("Apenas o proprietário do projeto pode aceitar esta proposta.", "NAO_E_PROPRIETARIO_PROJETO");
        }

        if (Proposta.ACORDADA.equals(proposta.getStatusProposta())) {
            throw new BusinessException("Os termos desta proposta já foram acordados. Formalize o contrato para concluir.", "PROPOSTA_JA_ACORDADA");
        }
        if (!Proposta.PENDENTE.equals(proposta.getStatusProposta())) {
            throw new BusinessException("Esta proposta já foi processada!", "PROPOSTA_JA_DECIDIDA");
        }

        if (contraPropostaRepository.existsByProposta_IdPropostaAndStatus(idProposta, ContraProposta.StatusContraProposta.PENDENTE)) {
            throw new BusinessException("Há uma contraproposta aguardando resposta. Aguarde a decisão do autor antes de aceitar.", "CONTRAPROPOSTA_PENDENTE");
        }

        proposta.setStatusProposta(Proposta.ACORDADA);
        Proposta salvo = propostaRepository.save(proposta);

        notificador.notificar(proposta.getUsuario(), "Proposta aceita",
                "O criador do projeto \"" + projeto.getNomeProjeto() + "\" aceitou sua proposta #" + proposta.getIdProposta()
                        + ". Os termos estão acordados e o contrato será formalizado.",
                "PROPOSTA_ACEITA", proposta.getIdProposta());

        return propostaMapper.toDTO(salvo);
    }

    /**
     * Conclusão da negociação, chamada na confirmação do contrato pelo criador: a proposta vira
     * ACEITA, o autor é vinculado como SÓCIO e o valor do contrato (o acordado) entra no arrecadado.
     * Se a proposta já estava ACEITA (dados do fluxo antigo), nada é somado de novo.
     */
    @Transactional
    public void concluirNegociacao(Proposta proposta, Double valorAcordado) {
        if (Proposta.ACEITA.equals(proposta.getStatusProposta())) return;
        if (!Proposta.ACORDADA.equals(proposta.getStatusProposta())) {
            throw new BusinessException("A proposta precisa estar com os termos acordados para concluir o contrato.", "PROPOSTA_NAO_ACORDADA");
        }
        Projeto projeto = proposta.getProjeto();
        proposta.setStatusProposta(Proposta.ACEITA);

        Optional<TipoVinculo> tipoSocio = tipoVinculoRepository.findByNomeTipoVinculo("SOCIO");
        if (tipoSocio.isPresent()) {
            boolean jaVinculado = projetoUsuarioRepository.existsByUsuario_IdUsuarioAndProjeto_IdProjeto(
                    proposta.getUsuario().getIdUsuario(), projeto.getIdProjeto());
            if (!jaVinculado) {
                ProjetoUsuario projetoUsuario = new ProjetoUsuario();
                projetoUsuario.setProjeto(projeto);
                projetoUsuario.setUsuario(proposta.getUsuario());
                projetoUsuario.setTipoVinculo(tipoSocio.get());
                projetoUsuario.setAceitouTermos(true);
                projetoUsuario.setDataAceite(LocalDateTime.now());
                projetoUsuarioRepository.save(projetoUsuario);
            }
        }

        Double valorAtual = projeto.getValorArrecadado() != null ? projeto.getValorArrecadado() : 0.0;
        projeto.setValorArrecadado(valorAtual + (valorAcordado != null ? valorAcordado : 0.0));
        projetoRepository.save(projeto);
        propostaRepository.save(proposta);
    }

    private boolean ehCriadorDoProjeto(Projeto projeto, Usuario usuario) {
        return projeto != null && projeto.getUsuarioCriador() != null && usuario != null
                && projeto.getUsuarioCriador().getIdUsuario().equals(usuario.getIdUsuario());
    }

    /**
     * Recusa pelo criador: enquanto a proposta está em negociação (PENDENTE) ou, já acordada,
     * antes de existir contrato. Contrapropostas em aberto são encerradas junto.
     */
    @Transactional
    public PropostaResponseDTO recusarProposta(Long idProposta, Usuario usuarioLogado) {
        Proposta proposta = propostaRepository.findByIdParaAtualizar(idProposta)
                .orElseThrow(() -> new EntityNotFoundException("Sem proposta com o ID informado!"));

        // Somente o proprietário do projeto pode recusar
        Projeto projeto = proposta.getProjeto();
        if (!ehCriadorDoProjeto(projeto, usuarioLogado)) {
            throw new BusinessException("Apenas o proprietário do projeto pode recusar esta proposta.", "NAO_E_PROPRIETARIO_PROJETO");
        }

        String status = proposta.getStatusProposta();
        if (Proposta.ACORDADA.equals(status)) {
            if (contratoRepository.existsByPropostaId(idProposta)) {
                throw new BusinessException("Esta proposta já tem contrato formalizado. Exclua o contrato pendente antes de recusar.", "PROPOSTA_COM_CONTRATO");
            }
        } else if (!Proposta.PENDENTE.equals(status)) {
            throw new BusinessException("Esta proposta já foi processada!", "PROPOSTA_JA_DECIDIDA");
        }

        for (ContraProposta cp : contraPropostaRepository.findByProposta_IdPropostaAndStatus(idProposta, ContraProposta.StatusContraProposta.PENDENTE)) {
            cp.setStatus(ContraProposta.StatusContraProposta.REJEITADA);
            cp.setDataDecisao(LocalDateTime.now());
            cp.setJustificativaDecisao("Encerrada: a proposta foi recusada pelo criador do projeto.");
            contraPropostaRepository.save(cp);
        }

        proposta.setStatusProposta(Proposta.RECUSADA);
        Proposta salvo = propostaRepository.save(proposta);

        notificador.notificar(proposta.getUsuario(), "Proposta recusada",
                "Sua proposta #" + proposta.getIdProposta() + " no projeto \"" + projeto.getNomeProjeto() + "\" foi recusada.",
                "PROPOSTA_RECUSADA", proposta.getIdProposta());

        return propostaMapper.toDTO(salvo);
    }

    @Transactional
    public PropostaResponseDTO atualizarProposta(Long idProposta, PropostaRequestDTO propostaRequestDTO, Usuario usuarioLogado) {
        Proposta proposta = propostaRepository.findById(idProposta)
                .orElseThrow(() -> new EntityNotFoundException("Sem proposta com o ID informado!"));

        // Somente o dono da proposta pode atualizar
        if (!proposta.getUsuario().getIdUsuario().equals(usuarioLogado.getIdUsuario())) {
            throw new BusinessException("Apenas o dono da proposta pode atualizá-la.", "NAO_E_DONO_PROPOSTA");
        }

        // Bloquear se houver contraproposta pendente
        if (contraPropostaRepository.existsByProposta_IdPropostaAndStatus(
                idProposta, com.pitcherx.model.ContraProposta.StatusContraProposta.PENDENTE)) {
            throw new BusinessException("Não é possível editar a proposta pois há uma contraproposta pendente.", "CONTRAPROPOSTA_PENDENTE");
        }

        if (!Proposta.PENDENTE.equals(proposta.getStatusProposta())) {
            throw new BusinessException("Uma proposta já decidida não pode ser editada.", "PROPOSTA_JA_DECIDIDA");
        }
        if (propostaRequestDTO.valorProposta() != null && propostaRequestDTO.valorProposta() < 0) {
            throw new BusinessException("O valor da proposta não pode ser negativo.", "VALOR_INVALIDO");
        }
        if (proposta.getProjeto() != null && !proposta.getProjeto().getIdProjeto().equals(propostaRequestDTO.projetoId())) {
            throw new BusinessException("A proposta não pode ser movida para outro projeto.", "PROPOSTA_PROJETO_IMUTAVEL");
        }

        propostaMapper.toUpdate(propostaRequestDTO, proposta);

        Proposta salvo = propostaRepository.save(proposta);
        return propostaMapper.toDTO(salvo);
    }

    @Transactional
    public void deletarProposta(Long idProposta, Usuario usuarioLogado) {
        Proposta proposta = propostaRepository.findById(idProposta)
                .orElseThrow(() -> new EntityNotFoundException("Sem proposta com o ID informado!"));

        // Somente o dono da proposta pode deletar
        if (!proposta.getUsuario().getIdUsuario().equals(usuarioLogado.getIdUsuario())) {
            throw new BusinessException("Apenas o dono da proposta pode deletá-la.", "NAO_E_DONO_PROPOSTA");
        }
        if (Proposta.ACEITA.equals(proposta.getStatusProposta())) {
            throw new BusinessException("Uma proposta aceita não pode ser cancelada.", "PROPOSTA_ACEITA");
        }
        if (Proposta.ACORDADA.equals(proposta.getStatusProposta())) {
            throw new BusinessException("Os termos desta proposta já foram acordados e o contrato está em formalização; ela não pode mais ser cancelada.", "PROPOSTA_ACORDADA");
        }
        if (contratoRepository.existsByPropostaId(idProposta)) {
            throw new BusinessException("Esta proposta está vinculada a um contrato e não pode ser cancelada.", "PROPOSTA_COM_CONTRATO");
        }

        // Bloquear se houver contraproposta pendente
        if (contraPropostaRepository.existsByProposta_IdPropostaAndStatus(
                idProposta, com.pitcherx.model.ContraProposta.StatusContraProposta.PENDENTE)) {
            throw new BusinessException("Não é possível deletar a proposta pois há uma contraproposta pendente.", "CONTRAPROPOSTA_PENDENTE");
        }

        try {
            // O histórico de contrapropostas (já decididas) sai junto com a proposta cancelada.
            contraPropostaRepository.deleteAll(contraPropostaRepository.findByProposta_IdProposta(idProposta));
            propostaRepository.delete(proposta);
            propostaRepository.flush();
        } catch (DataIntegrityViolationException e) {
            throw new IllegalArgumentException("Não é possível deletar esta proposta, pois ela está associada a outras entidades.");
        }
    }

}
