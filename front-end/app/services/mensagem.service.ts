import { api } from "../lib/api";
import { lerQuantidade } from "../lib/pagina";
import { ContatoMensagem, Conversa, HistoricoMensagens, Mensagem, PermissaoMensagem } from "../types/Mensagem";

/**
 * Integração com o MensagemController (`/mensagem`). O remetente é sempre o usuário do token;
 * a regra "só com conexão aceita" é aplicada pelo backend em todo envio.
 */

/** GET /mensagem/conversas — da atividade mais recente para a mais antiga (também confirma a entrega). */
export async function listarConversas(): Promise<Conversa[]> {
  return (await api<Conversa[]>("/mensagem/conversas")) ?? [];
}

/** GET /mensagem/conversas/{id} — 403 se o usuário não participa. */
export function buscarConversa(conversaId: number) {
  return api<Conversa>(`/mensagem/conversas/${conversaId}`);
}

/** GET /mensagem/contatos — seguidores e pessoas seguidas com conexão aceita (com presença). */
export async function listarContatos(): Promise<ContatoMensagem[]> {
  return (await api<ContatoMensagem[]>("/mensagem/contatos")) ?? [];
}

/**
 * GET /mensagem/conversas/{id}/mensagens
 *  - sem opções: as últimas mensagens;
 *  - antesDe: as anteriores a uma mensagem;
 *  - desde: o que mudou desde o cursor da consulta anterior (atualização automática).
 * Junto vem a presença da outra pessoa (online, visto por último, digitando).
 */
export async function buscarMensagens(
  conversaId: number,
  opcoes: { antesDe?: number; desde?: string; limite?: number; signal?: AbortSignal } = {}
): Promise<HistoricoMensagens> {
  const params = new URLSearchParams();
  if (opcoes.antesDe) params.set("antesDe", String(opcoes.antesDe));
  if (opcoes.desde) params.set("desde", opcoes.desde);
  if (opcoes.limite) params.set("limite", String(opcoes.limite));
  const query = params.toString();
  const r = await api<HistoricoMensagens>(`/mensagem/conversas/${conversaId}/mensagens${query ? `?${query}` : ""}`, {
    signal: opcoes.signal,
  });
  return {
    mensagens: r?.mensagens ?? [],
    temMais: !!r?.temMais,
    cursor: r?.cursor ?? "",
    participante: r?.participante ?? null,
    digitando: !!r?.digitando,
  };
}

/**
 * POST /mensagem. `chaveCliente` identifica o envio: repetir a mesma chave (depois de uma
 * falha de rede, por exemplo) devolve a mensagem já gravada em vez de duplicá-la.
 */
export function enviarMensagem(destinatarioId: number, conteudo: string, chaveCliente: string, respostaAId?: number | null) {
  return api<Mensagem>("/mensagem", {
    method: "POST",
    body: JSON.stringify({ destinatarioId, conteudo, chaveCliente, respostaAId: respostaAId ?? undefined }),
  });
}

/** POST /mensagem/imagem (multipart) — foto com legenda opcional, mesma idempotência do texto. */
export function enviarImagemMensagem(
  destinatarioId: number,
  arquivo: File,
  legenda: string,
  chaveCliente: string,
  respostaAId?: number | null
) {
  const dados = new FormData();
  dados.append("destinatarioId", String(destinatarioId));
  dados.append("arquivo", arquivo);
  if (legenda.trim()) dados.append("legenda", legenda.trim());
  dados.append("chaveCliente", chaveCliente);
  if (respostaAId) dados.append("respostaAId", String(respostaAId));
  return api<Mensagem>("/mensagem/imagem", { method: "POST", body: dados, timeoutMs: 120000 });
}

/** PUT /mensagem/{id}/reacao — outro emoji troca; o mesmo emoji de novo remove. */
export function reagirMensagem(mensagemId: number, emoji: string) {
  return api<Mensagem>(`/mensagem/${mensagemId}/reacao`, { method: "PUT", body: JSON.stringify({ emoji }) });
}

/** DELETE /mensagem/{id}/reacao. */
export function removerReacaoMensagem(mensagemId: number) {
  return api<Mensagem>(`/mensagem/${mensagemId}/reacao`, { method: "DELETE" });
}

/** POST /mensagem/conversas/{id}/digitando — o aviso vale alguns segundos. */
export async function avisarDigitando(conversaId: number) {
  await api<void>(`/mensagem/conversas/${conversaId}/digitando`, { method: "POST", timeoutMs: 5000 });
}

/** PUT /mensagem/conversas/{id}/lida — devolve quantas mensagens foram marcadas. */
export async function marcarConversaComoLida(conversaId: number): Promise<number> {
  return lerQuantidade(await api<unknown>(`/mensagem/conversas/${conversaId}/lida`, { method: "PUT" }));
}

/** GET /mensagem/nao-lidas — total de mensagens recebidas e não lidas (também confirma a entrega). */
export async function contarMensagensNaoLidas(): Promise<number> {
  return lerQuantidade(await api<unknown>("/mensagem/nao-lidas"));
}

/** GET /mensagem/permissao/{usuarioId} — se dá para conversar com a pessoa e, se não, por quê. */
export function buscarPermissaoMensagem(usuarioId: number) {
  return api<PermissaoMensagem>(`/mensagem/permissao/${usuarioId}`);
}

/** PUT /mensagem/{id} — só quem enviou, até 15 minutos depois e com a conexão aceita. */
export function editarMensagem(mensagemId: number, conteudo: string) {
  return api<Mensagem>(`/mensagem/${mensagemId}`, { method: "PUT", body: JSON.stringify({ conteudo }) });
}

/** DELETE /mensagem/{id} — só quem enviou; o texto (e a foto) somem para os dois. */
export async function apagarMensagem(mensagemId: number) {
  await api<void>(`/mensagem/${mensagemId}`, { method: "DELETE" });
}
