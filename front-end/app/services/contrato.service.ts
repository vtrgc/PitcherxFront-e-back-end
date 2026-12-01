import { api } from "../lib/api";
import { Contrato, ContratoRequest } from "../types/Contrato";

export function listarContratos() {
  return api<Contrato[]>("/contrato");
}

export function buscarContrato(id: number) {
  return api<Contrato>(`/contrato/${id}`);
}

/**
 * POST /contrato — só o criador do projeto (ou admin), só para proposta ACORDADA e um por proposta.
 * O contrato nasce PENDENTE com o valor acordado na negociação.
 */
export function criarContrato(data: ContratoRequest) {
  return api<Contrato>("/contrato", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function atualizarContrato(id: number, data: ContratoRequest) {
  return api<Contrato>(`/contrato/${id}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

/**
 * PUT /contrato/{id}/aceitar — confirmação do contrato pelo CRIADOR do projeto (ou ADMIN):
 * contrato ACEITE, proposta ACEITA, autor vinculado como sócio e valor acordado somado ao arrecadado.
 */
export function aceitarContrato(id: number) {
  return api<Contrato>(`/contrato/${id}/aceitar`, { method: "PUT" });
}

export function excluirContrato(id: number) {
  return api<void>(`/contrato/${id}`, {
    method: "DELETE",
  });
}

/** Status legível do contrato. */
export function rotuloStatusContrato(status: string | null | undefined): string {
  if (status === "ACEITE") return "Confirmado";
  if (status === "PENDENTE") return "Aguardando confirmação do criador";
  return "Sem proposta vinculada";
}
