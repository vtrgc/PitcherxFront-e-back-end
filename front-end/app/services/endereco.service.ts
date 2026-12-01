import { api } from "../lib/api";
import { Endereco, EnderecoRequest } from "../types/Endereco";

export function listarEnderecos() {
  return api<Endereco[]>("/endereco");
}

export function buscarEndereco(id: number) {
  return api<Endereco>(`/endereco/${id}`);
}

/**
 * O backend não tem busca de endereço por usuário: filtramos a listagem geral. Se houver mais
 * de um, usa o mais recente. Retorna null quando o usuário ainda não informou a localização.
 */
export async function buscarEnderecoDoUsuario(idUsuario: number): Promise<Endereco | null> {
  const enderecos = await listarEnderecos();
  const doUsuario = (enderecos ?? []).filter((e) => e.usuarioId === idUsuario).sort((a, b) => b.idEndereco - a.idEndereco);
  return doUsuario[0] ?? null;
}

export function criarEndereco(data: EnderecoRequest) {
  return api<Endereco>("/endereco", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function atualizarEndereco(id: number, data: EnderecoRequest) {
  return api<Endereco>(`/endereco/${id}`, {
    method: "PUT",
    body: JSON.stringify(data),
  });
}

export function excluirEndereco(id: number) {
  return api<void>(`/endereco/${id}`, {
    method: "DELETE",
  });
}
