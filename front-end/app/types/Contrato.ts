/** ContratoRequestDTO (datas LocalDateTime ISO). `propostaId` é obrigatório. */
export interface ContratoRequest {
  tituloContrato: string;
  descricaoContrato: string;
  dataInicioContrato: string;
  dataFimContrato: string;
  projetoId: number;
  propostaId: number;
}

/** "PENDENTE" (formalizado pelo criador) | "ACEITE" (confirmado pelo criador: PUT /contrato/{id}/aceitar). */
export type StatusContrato = "PENDENTE" | "ACEITE";

/** ContratoResponseDTO. */
export interface Contrato {
  idContrato: number;
  tituloContrato: string;
  descricaoContrato: string;
  dataInicioContrato: string;
  dataFimContrato: string;
  active: boolean;
  projetoId: number;
  /** O mapeamento do backend pode devolvê-lo nulo. */
  propostaId?: number | null;
  statusContrato?: StatusContrato | string | null;
  /** Valor acordado na negociação (gravado pelo servidor a partir da proposta). */
  valorContrato?: number | null;
  /** Status da proposta formalizada (ACORDADA enquanto o contrato não é confirmado; ACEITA depois). */
  statusProposta?: string | null;
  autorPropostaId?: number | null;
  autorPropostaNome?: string | null;
  /** Criador do projeto: quem formaliza e confirma o contrato. */
  criadorProjetoId?: number | null;
}
