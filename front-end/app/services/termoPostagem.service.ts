import { api } from "../lib/api";
import { AceiteTermosPostagem, TermoPostagem, TermoPostagemRequest } from "../types/TermoPostagem";

export function listarTermosPostagem() {
  return api<TermoPostagem[]>("/termo-postagem");
}

export function buscarTermoPostagem(id: number) {
  return api<TermoPostagem>(`/termo-postagem/${id}`);
}

export function criarTermoPostagem(data: TermoPostagemRequest) {
  return api<TermoPostagem>("/termo-postagem", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function atualizarTermoPostagem(id: number, data: TermoPostagemRequest) {
  return api<TermoPostagem>(`/termo-postagem/${id}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export function excluirTermoPostagem(id: number) {
  return api<void>(`/termo-postagem/${id}`, {
    method: "DELETE",
  });
}

/** GET /termo-postagem/aceite — o usuário logado precisa aceitar os termos antes de publicar? */
export function situacaoAceiteTermosPostagem() {
  return api<AceiteTermosPostagem>("/termo-postagem/aceite");
}

/**
 * POST /termo-postagem/aceitar — registra o aceite dos termos de postagem (exigido antes da
 * primeira publicação). A lista precisa ter todos os termos vigentes.
 */
export function aceitarTermosPostagem(termoIds: number[]) {
  return api<AceiteTermosPostagem>("/termo-postagem/aceitar", {
    method: "POST",
    body: JSON.stringify({ termoIds }),
  });
}
