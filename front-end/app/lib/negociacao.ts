/**
 * Situação de uma negociação (proposta + contrapropostas), sempre derivada dos status reais
 * devolvidos pela API. O rótulo muda conforme o papel de quem está vendo.
 *
 * Etapas (as mesmas do backend; proposta, contraproposta e contrato ficam sincronizados):
 *  1. PENDENTE  — em negociação: o CRIADOR do projeto aceita, recusa ou contrapropõe; o AUTOR da
 *                 proposta aceita ou rejeita (com justificativa) cada contraproposta;
 *  2. ACORDADA  — termos fechados (aceite do criador ou contraproposta aceita pelo autor; o valor
 *                 da proposta passa a ser o acordado). O CRIADOR formaliza o contrato;
 *  3. contrato PENDENTE — o CRIADOR confirma o contrato principal;
 *  4. ACEITA    — contrato confirmado (ACEITE): o autor é sócio e o valor entrou no arrecadado.
 *  RECUSADA encerra a negociação. O autor não edita nem cancela a proposta fora da etapa 1, nem
 *  com contraproposta pendente; só há uma contraproposta pendente e um contrato por proposta.
 */
import type { ContraProposta } from "../types/ContraProposta";
import type { Contrato } from "../types/Contrato";
import type { Proposta } from "../types/Proposta";

export type PapelNegociacao = "dono" | "autor" | "outro";

export type CodigoSituacao =
  | "aguardando_dono" // proposta pendente, sem contraproposta em aberto
  | "contra_pendente" // há contraproposta aguardando o autor
  | "contra_rejeitada" // a última contraproposta foi rejeitada; o dono pode responder de novo
  | "acordada" // termos acordados; o criador precisa formalizar o contrato
  | "contrato_pendente" // contrato formalizado; o criador precisa confirmá-lo
  | "aceita"
  | "recusada";

export type TomSituacao = "pendente" | "acao" | "positivo" | "negativo";

export interface SituacaoNegociacao {
  codigo: CodigoSituacao;
  rotulo: string;
  /** Texto curto explicando o próximo passo para quem está vendo. */
  dica: string;
  tom: TomSituacao;
  /** O papel de quem vê precisa agir agora. */
  minhaVez: boolean;
}

export function statusContra(c: Pick<ContraProposta, "status">): string {
  return c.status || "PENDENTE";
}

/** Contrapropostas da proposta em ordem cronológica. */
export function contrapropostasDa(propostaId: number, todas: ContraProposta[]): ContraProposta[] {
  return todas
    .filter((c) => c.propostaId === propostaId)
    .sort((a, b) => (a.dataCriacao ?? "").localeCompare(b.dataCriacao ?? "") || a.idContraProposta - b.idContraProposta);
}

export function temContraPendente(contras: ContraProposta[]): boolean {
  return contras.some((c) => statusContra(c) === "PENDENTE");
}

/** Etapa em que a proposta permite formalizar um contrato (termos acordados). */
export function propostaAcordada(proposta: Pick<Proposta, "statusProposta"> | null | undefined): boolean {
  return proposta?.statusProposta === "ACORDADA";
}

/** Contrato que formaliza a proposta (no máximo um; o mais recente, por segurança). */
export function contratoDaProposta(propostaId: number, contratos: Contrato[]): Contrato | null {
  return contratos.filter((c) => c.propostaId === propostaId).sort((a, b) => b.idContrato - a.idContrato)[0] ?? null;
}

/**
 * `contrato`: o contrato da proposta (null = ainda não existe; undefined = não carregado).
 */
export function situacaoNegociacao(
  proposta: Proposta,
  contras: ContraProposta[],
  papel: PapelNegociacao,
  contrato?: Contrato | null
): SituacaoNegociacao {
  const status = proposta.statusProposta || "PENDENTE";
  if (status === "ACEITA") {
    return {
      codigo: "aceita",
      rotulo: "Negociação concluída",
      dica: papel === "autor" ? "Contrato confirmado: você agora é sócio do projeto." : "Contrato confirmado: o autor passou a ser sócio do projeto.",
      tom: "positivo",
      minhaVez: false,
    };
  }
  if (status === "RECUSADA") {
    return { codigo: "recusada", rotulo: "Proposta recusada", dica: "A negociação foi encerrada.", tom: "negativo", minhaVez: false };
  }
  if (status === "ACORDADA") {
    if (contrato && contrato.statusContrato === "PENDENTE") {
      return {
        codigo: "contrato_pendente",
        rotulo: papel === "dono" ? "Confirme o contrato" : "Contrato em formalização",
        dica:
          papel === "dono"
            ? "O contrato foi formalizado. Revise e confirme o contrato para concluir a negociação."
            : "O contrato foi formalizado e aguarda a confirmação do criador do projeto.",
        tom: papel === "dono" ? "acao" : "pendente",
        minhaVez: papel === "dono",
      };
    }
    return {
      codigo: "acordada",
      rotulo: papel === "dono" ? "Formalize o contrato" : "Termos acordados",
      dica:
        papel === "dono"
          ? "Os termos foram acordados. Formalize e confirme o contrato para concluir a negociação."
          : "Os termos foram acordados. Aguardando o criador do projeto formalizar o contrato.",
      tom: papel === "dono" ? "acao" : "positivo",
      minhaVez: papel === "dono",
    };
  }
  const ultima = contras[contras.length - 1];
  if (temContraPendente(contras)) {
    return {
      codigo: "contra_pendente",
      rotulo: papel === "autor" ? "Contraproposta recebida" : papel === "dono" ? "Contraproposta enviada" : "Contraproposta em análise",
      dica:
        papel === "autor"
          ? "Aceite ou rejeite a contraproposta do criador do projeto."
          : "Aguardando a resposta do autor da proposta.",
      tom: papel === "autor" ? "acao" : "pendente",
      minhaVez: papel === "autor",
    };
  }
  if (ultima && statusContra(ultima) === "REJEITADA") {
    return {
      codigo: "contra_rejeitada",
      rotulo: "Contraproposta rejeitada",
      dica: papel === "dono" ? "Envie uma nova contraproposta, aceite ou recuse a proposta." : "Aguardando o criador do projeto.",
      tom: papel === "dono" ? "acao" : "pendente",
      minhaVez: papel === "dono",
    };
  }
  return {
    codigo: "aguardando_dono",
    rotulo: papel === "dono" ? "Proposta recebida" : papel === "autor" ? "Proposta enviada" : "Aguardando análise",
    dica: papel === "dono" ? "Aceite, recuse ou envie uma contraproposta." : "Aguardando a análise do criador do projeto.",
    tom: papel === "dono" ? "acao" : "pendente",
    minhaVez: papel === "dono",
  };
}

/**
 * Valor que está na mesa. Ao aceitar uma contraproposta o backend grava o valor dela na proposta,
 * então o da proposta já é o acordado; a contraproposta aceita só é usada como reserva.
 */
export function valorAcordado(proposta: Proposta, contras: ContraProposta[]): number | null {
  if (proposta.valorProposta != null) return proposta.valorProposta;
  const aceita = [...contras].reverse().find((c) => statusContra(c) === "ACEITA");
  return aceita?.valorContraProposta ?? null;
}
