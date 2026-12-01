package com.pitcherx.service;

import java.util.List;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.pitcherx.dto.contrato.ContratoRequestDTO;
import com.pitcherx.dto.contrato.ContratoResponseDTO;
import com.pitcherx.mapper.ContratoMapper;
import com.pitcherx.model.Contrato;
import com.pitcherx.model.Projeto;
import com.pitcherx.model.Proposta;
import com.pitcherx.repository.ContratoRepository;
import com.pitcherx.repository.ProjetoRepository;
import com.pitcherx.repository.PropostaRepository;

import jakarta.persistence.EntityNotFoundException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.access.AccessDeniedException;
import com.pitcherx.exceptions.BusinessException;
import com.pitcherx.repository.ProjetoUsuarioRepository;
import com.pitcherx.security.Permissoes;
import com.pitcherx.repository.ContraPropostaRepository;
import com.pitcherx.model.ContraProposta;

@Service
public class ContratoService {

    private final ContratoRepository contratoRepository;
    private final ContratoMapper contratoMapper;
    private final ProjetoRepository projetoRepository;
    private final PropostaRepository propostaRepository;

    public ContratoService(ContratoRepository contratoRepository, ContratoMapper contratoMapper,
            ProjetoRepository projetoRepository, PropostaRepository propostaRepository) {
        this.contratoRepository = contratoRepository;
        this.contratoMapper = contratoMapper;
        this.projetoRepository = projetoRepository;
        this.propostaRepository = propostaRepository;
    }

    @Autowired
    private Permissoes permissoes;

    @Autowired
    private ProjetoUsuarioRepository projetoUsuarioRepository;

    @Autowired
    private ContraPropostaRepository contraPropostaRepository;

    @Autowired
    private PropostaService propostaService;

    @Autowired
    private NotificadorNegociacao notificador;

    private boolean ehCriador(Projeto projeto, Long idUsuario) {
        if (projeto.getUsuarioCriador() != null) return idUsuario.equals(projeto.getUsuarioCriador().getIdUsuario());
        return projetoUsuarioRepository.existsByUsuario_IdUsuarioAndProjeto_IdProjeto(idUsuario, projeto.getIdProjeto())
                && projeto.getUsuarios() != null && projeto.getUsuarios().stream().anyMatch(pu -> pu.getUsuario() != null
                        && idUsuario.equals(pu.getUsuario().getIdUsuario()) && pu.getTipoVinculo() != null
                        && "CRIADOR".equals(pu.getTipoVinculo().getNomeTipoVinculo()));
    }

    /** Partes do contrato: administrador, membros do projeto (criador/sócio/investidor) e o autor da proposta. */
    private boolean podeVer(Contrato contrato) {
        if (permissoes.isAdmin()) return true;
        Long eu = permissoes.idUsuarioAtual();
        if (contrato.getProposta() != null && contrato.getProposta().getUsuario() != null
                && eu.equals(contrato.getProposta().getUsuario().getIdUsuario())) return true;
        return contrato.getProjeto() != null && contrato.getProjeto().getUsuarios() != null
                && contrato.getProjeto().getUsuarios().stream().anyMatch(pu -> pu.getUsuario() != null
                        && eu.equals(pu.getUsuario().getIdUsuario()) && pu.getTipoVinculo() != null
                        && List.of("CRIADOR", "SOCIO", "INVESTIDOR").contains(pu.getTipoVinculo().getNomeTipoVinculo()));
    }

    private void exigirCriadorOuAdmin(Projeto projeto, String mensagem) {
        if (permissoes.isAdmin()) return;
        if (!ehCriador(projeto, permissoes.idUsuarioAtual())) throw new AccessDeniedException(mensagem);
    }

    @Transactional(readOnly = true)
    public List<ContratoResponseDTO> listarContratos(){
        return contratoRepository.findAll().stream()
                .filter(this::podeVer)
                .map(contratoMapper::toDTO)
                .toList();
    }

    @Transactional(readOnly = true)
    public ContratoResponseDTO buscarContratoPorId(Long idContrato) {
        Contrato contrato = contratoRepository.findById(idContrato)
                .orElseThrow(() -> new EntityNotFoundException("Sem contrato com o ID informado!"));
        if (!podeVer(contrato)) throw new AccessDeniedException("Este contrato é visível apenas para as partes envolvidas.");
        return contratoMapper.toDTO(contrato);
    }

    /**
     * Proposta que o contrato formaliza: precisa ser do mesmo projeto e estar com os termos
     * acordados (ACORDADA), sem contraproposta aguardando resposta.
     */
    private Proposta propostaParaFormalizar(Long propostaId, Projeto projeto) {
        Proposta proposta = propostaRepository.findByIdParaAtualizar(propostaId)
                .orElseThrow(() -> new EntityNotFoundException("Sem proposta com o ID informado!"));
        if (proposta.getProjeto() == null || !proposta.getProjeto().getIdProjeto().equals(projeto.getIdProjeto())) {
            throw new BusinessException("A proposta informada não pertence a este projeto.", "PROPOSTA_DE_OUTRO_PROJETO");
        }
        String status = proposta.getStatusProposta();
        if (Proposta.RECUSADA.equals(status)) {
            throw new BusinessException("Não é possível formalizar uma proposta recusada.", "PROPOSTA_RECUSADA");
        }
        if (Proposta.ACEITA.equals(status)) {
            throw new BusinessException("Esta negociação já foi concluída.", "PROPOSTA_JA_CONCLUIDA");
        }
        if (!Proposta.ACORDADA.equals(status)) {
            throw new BusinessException("A proposta ainda está em negociação: aceite a proposta ou aguarde o aceite da contraproposta antes de formalizar o contrato.", "PROPOSTA_NAO_ACORDADA");
        }
        if (contraPropostaRepository.existsByProposta_IdPropostaAndStatus(propostaId, ContraProposta.StatusContraProposta.PENDENTE)) {
            throw new BusinessException("Há uma contraproposta aguardando resposta para esta proposta.", "CONTRAPROPOSTA_PENDENTE");
        }
        return proposta;
    }

    private void validarDatas(ContratoRequestDTO dto) {
        if (!dto.dataFimContrato().isAfter(dto.dataInicioContrato())) {
            throw new BusinessException("A data de término deve ser posterior à data de início.", "DATAS_INVALIDAS");
        }
    }

    /**
     * Formalização pelo criador do projeto (ou admin): um único contrato por proposta, só para
     * proposta ACORDADA. O valor do contrato é o acordado na negociação (copiado da proposta, que
     * já recebeu o valor da contraproposta aceita) e não vem do cliente.
     */
    @Transactional
    public ContratoResponseDTO criarContrato(ContratoRequestDTO contratoRequestDTO) {
        Projeto projeto = projetoRepository.findById(contratoRequestDTO.projetoId())
                .orElseThrow(() -> new EntityNotFoundException("Sem projeto com o ID informado!"));
        exigirCriadorOuAdmin(projeto, "Apenas o criador do projeto pode formalizar contratos.");
        validarDatas(contratoRequestDTO);
        Proposta proposta = propostaParaFormalizar(contratoRequestDTO.propostaId(), projeto);
        if (contratoRepository.existsByPropostaId(proposta.getIdProposta())) {
            throw new BusinessException("Esta proposta já tem um contrato formalizado.", "CONTRATO_DUPLICADO");
        }

        Contrato contrato = contratoMapper.toEntity(contratoRequestDTO);
        contrato.setProjeto(projeto);
        contrato.setProposta(proposta);
        contrato.setValorContrato(proposta.getValorProposta());
        contrato.setStatusContrato(Contrato.PENDENTE);
        contrato.setActive(true);

        Contrato salvo = contratoRepository.save(contrato);

        notificador.notificar(proposta.getUsuario(), "Contrato em formalização",
                "O criador do projeto \"" + projeto.getNomeProjeto() + "\" formalizou o contrato \""
                        + salvo.getTituloContrato() + "\" da sua proposta #" + proposta.getIdProposta() + ".",
                "CONTRATO_PENDENTE", salvo.getIdContrato());

        return contratoMapper.toDTO(salvo);
    }

    @Transactional
    public ContratoResponseDTO atualizarContrato(Long idContrato, ContratoRequestDTO contratoRequestDTO) {
        Contrato contrato = contratoRepository.findById(idContrato)
                .orElseThrow(() -> new EntityNotFoundException("Sem contrato com o ID informado!"));
        exigirCriadorOuAdmin(contrato.getProjeto(), "Apenas o criador do projeto pode editar este contrato.");
        if (!contrato.getProjeto().getIdProjeto().equals(contratoRequestDTO.projetoId())) {
            throw new BusinessException("O contrato não pode ser movido para outro projeto.", "CONTRATO_PROJETO_IMUTAVEL");
        }
        if (Contrato.ACEITE.equals(contrato.getStatusContrato())) {
            throw new BusinessException("Um contrato já aceito não pode ser alterado.", "CONTRATO_ACEITO");
        }
        // O contrato formaliza uma proposta específica; trocá-la abriria espaço para contratos
        // duplicados ou para formalizar uma negociação não acordada.
        Long propostaAtual = contrato.getProposta() != null ? contrato.getProposta().getIdProposta() : null;
        if (propostaAtual != null && !propostaAtual.equals(contratoRequestDTO.propostaId())) {
            throw new BusinessException("A proposta formalizada pelo contrato não pode ser trocada.", "CONTRATO_PROPOSTA_IMUTAVEL");
        }
        validarDatas(contratoRequestDTO);
        if (propostaAtual == null) {
            Proposta proposta = propostaParaFormalizar(contratoRequestDTO.propostaId(), contrato.getProjeto());
            if (contratoRepository.existsByPropostaId(proposta.getIdProposta())) {
                throw new BusinessException("Esta proposta já tem um contrato formalizado.", "CONTRATO_DUPLICADO");
            }
            contrato.setProposta(proposta);
            contrato.setValorContrato(proposta.getValorProposta());
        }

        contratoMapper.toUpdate(contratoRequestDTO, contrato);

        Contrato salvo = contratoRepository.save(contrato);
        return contratoMapper.toDTO(salvo);
    }

    @Transactional
    public void deletarContrato(Long idContrato) {
        Contrato contrato = contratoRepository.findById(idContrato)
                .orElseThrow(() -> new EntityNotFoundException("Sem contrato com o ID informado!"));
        exigirCriadorOuAdmin(contrato.getProjeto(), "Apenas o criador do projeto ou um administrador pode excluir este contrato.");
        // Contrato confirmado é o registro final da negociação (sócio vinculado e valor somado):
        // só a administração pode removê-lo.
        if (Contrato.ACEITE.equals(contrato.getStatusContrato()) && !permissoes.isAdmin()) {
            throw new BusinessException("Um contrato confirmado não pode ser excluído. Fale com a administração.", "CONTRATO_ACEITO");
        }
        try {
            contratoRepository.delete(contrato);
            contratoRepository.flush();
        } catch (DataIntegrityViolationException e) {
            throw new IllegalArgumentException("Não é possível excluir este contrato: remova antes os termos vinculados a ele.");
        }
    }

    /**
     * Confirmação do contrato principal pelo criador do projeto (ou admin). É o passo que conclui a
     * negociação: contrato PENDENTE -> ACEITE e proposta ACORDADA -> ACEITA, com o autor vinculado
     * como sócio e o valor do contrato (o acordado) somado ao arrecadado — uma única vez.
     */
    @Transactional
    public ContratoResponseDTO aceitarContrato(Long idContrato) {
        Contrato contrato = contratoRepository.findByIdParaAtualizar(idContrato)
                .orElseThrow(() -> new EntityNotFoundException("Sem contrato com o ID informado!"));

        exigirCriadorOuAdmin(contrato.getProjeto(), "Apenas o criador do projeto pode confirmar este contrato.");
        if (!Contrato.PENDENTE.equals(contrato.getStatusContrato())) {
            throw new BusinessException("Este contrato já foi processado!", "CONTRATO_JA_PROCESSADO");
        }
        Proposta proposta = contrato.getProposta();
        if (proposta == null) {
            throw new BusinessException("Este contrato não está vinculado a uma proposta.", "CONTRATO_SEM_PROPOSTA");
        }
        proposta = propostaRepository.findByIdParaAtualizar(proposta.getIdProposta())
                .orElseThrow(() -> new EntityNotFoundException("Sem proposta com o ID informado!"));
        if (contraPropostaRepository.existsByProposta_IdPropostaAndStatus(proposta.getIdProposta(), ContraProposta.StatusContraProposta.PENDENTE)) {
            throw new BusinessException("Há uma contraproposta aguardando resposta para esta proposta.", "CONTRAPROPOSTA_PENDENTE");
        }
        if (contrato.getValorContrato() == null) {
            contrato.setValorContrato(proposta.getValorProposta());
        }

        propostaService.concluirNegociacao(proposta, contrato.getValorContrato());

        contrato.setStatusContrato(Contrato.ACEITE);
        Contrato salvo = contratoRepository.save(contrato);

        notificador.notificar(proposta.getUsuario(), "Contrato confirmado",
                "O contrato \"" + salvo.getTituloContrato() + "\" foi confirmado. Você agora é sócio do projeto \""
                        + contrato.getProjeto().getNomeProjeto() + "\".",
                "CONTRATO_CONFIRMADO", salvo.getIdContrato());

        return contratoMapper.toDTO(salvo);
    }

}
