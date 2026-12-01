/**
 * Organização das notificações na tela (somente apresentação: os dados vêm de
 * GET /conexao/notificacoes sem nenhuma alteração).
 *  - categoria: agrupa os tipos do backend em assuntos (conexões, negociações, conta, moderação);
 *  - período: separa a lista em "Hoje", "Ontem", "Últimos 7 dias" e "Anteriores".
 */
import { parseDataFlexivel } from "./date";
import { Notificacao, TIPO_NOTIFICACAO } from "../types/Conexao";

export type CategoriaNotificacao = "conexoes" | "negociacoes" | "conta" | "moderacao" | "outras";

export const ROTULO_CATEGORIA: Record<CategoriaNotificacao, string> = {
  conexoes: "Conexões",
  negociacoes: "Negociações",
  conta: "Sua conta",
  moderacao: "Moderação",
  outras: "Outras",
};

const POR_TIPO: Record<string, CategoriaNotificacao> = {
  [TIPO_NOTIFICACAO.CONEXAO_SOLICITADA]: "conexoes",
  [TIPO_NOTIFICACAO.CONEXAO_ACEITA]: "conexoes",
  [TIPO_NOTIFICACAO.CONEXAO_RECUSADA]: "conexoes",
  [TIPO_NOTIFICACAO.CONTRAPROPOSTA_RECEBIDA]: "negociacoes",
  [TIPO_NOTIFICACAO.CONTRAPROPOSTA_ACEITA]: "negociacoes",
  [TIPO_NOTIFICACAO.CONTRAPROPOSTA_REJEITADA]: "negociacoes",
  [TIPO_NOTIFICACAO.PROPOSTA_ACEITA]: "negociacoes",
  [TIPO_NOTIFICACAO.PROPOSTA_RECUSADA]: "negociacoes",
  [TIPO_NOTIFICACAO.CONTRATO_PENDENTE]: "negociacoes",
  [TIPO_NOTIFICACAO.CONTRATO_CONFIRMADO]: "negociacoes",
  [TIPO_NOTIFICACAO.IDENTIDADE_APROVADA]: "conta",
  [TIPO_NOTIFICACAO.IDENTIDADE_REPROVADA]: "conta",
  [TIPO_NOTIFICACAO.NIVEL_CONTA_ALTERADO]: "conta",
  [TIPO_NOTIFICACAO.NIVEL_CONTA_EVOLUICAO]: "conta",
  [TIPO_NOTIFICACAO.DENUNCIA_NOVA]: "moderacao",
  [TIPO_NOTIFICACAO.DENUNCIA_APELACAO]: "moderacao",
  [TIPO_NOTIFICACAO.DENUNCIA_RESULTADO]: "moderacao",
  [TIPO_NOTIFICACAO.COMPROVANTE_IDENTIDADE_NOVO]: "moderacao",
};

export function categoriaNotificacao(tipo: string): CategoriaNotificacao {
  return POR_TIPO[tipo] ?? "outras";
}

/** Tom visual de cada notificação: positivo, negativo, atenção ou neutro (roxo). */
export type TomNotificacao = "positivo" | "negativo" | "atencao" | "neutro";

export function tomNotificacao(tipo: string): TomNotificacao {
  switch (tipo) {
    case TIPO_NOTIFICACAO.CONEXAO_ACEITA:
    case TIPO_NOTIFICACAO.CONTRAPROPOSTA_ACEITA:
    case TIPO_NOTIFICACAO.PROPOSTA_ACEITA:
    case TIPO_NOTIFICACAO.CONTRATO_CONFIRMADO:
    case TIPO_NOTIFICACAO.IDENTIDADE_APROVADA:
    case TIPO_NOTIFICACAO.NIVEL_CONTA_EVOLUICAO:
      return "positivo";
    case TIPO_NOTIFICACAO.CONEXAO_RECUSADA:
    case TIPO_NOTIFICACAO.CONTRAPROPOSTA_REJEITADA:
    case TIPO_NOTIFICACAO.PROPOSTA_RECUSADA:
    case TIPO_NOTIFICACAO.IDENTIDADE_REPROVADA:
    case TIPO_NOTIFICACAO.DENUNCIA_NOVA:
      return "negativo";
    case TIPO_NOTIFICACAO.DENUNCIA_APELACAO:
    case TIPO_NOTIFICACAO.COMPROVANTE_IDENTIDADE_NOVO:
      return "atencao";
    default:
      return "neutro";
  }
}

export type PeriodoNotificacao = "hoje" | "ontem" | "semana" | "anteriores";

export const ROTULO_PERIODO: Record<PeriodoNotificacao, string> = {
  hoje: "Hoje",
  ontem: "Ontem",
  semana: "Últimos 7 dias",
  anteriores: "Anteriores",
};

function inicioDoDia(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export function periodoNotificacao(data: string | null | undefined, agora = new Date()): PeriodoNotificacao {
  const d = parseDataFlexivel(data);
  if (!d) return "anteriores";
  const dias = Math.round((inicioDoDia(agora) - inicioDoDia(d)) / 86_400_000);
  if (dias <= 0) return "hoje";
  if (dias === 1) return "ontem";
  if (dias < 7) return "semana";
  return "anteriores";
}

/** Agrupa mantendo a ordem recebida (o backend já devolve da mais recente para a mais antiga). */
export function agruparPorPeriodo(
  itens: Notificacao[],
  agora = new Date()
): { periodo: PeriodoNotificacao; itens: Notificacao[] }[] {
  const grupos = new Map<PeriodoNotificacao, Notificacao[]>();
  for (const n of itens) {
    const p = periodoNotificacao(n.dataCriacao, agora);
    grupos.set(p, [...(grupos.get(p) ?? []), n]);
  }
  return (["hoje", "ontem", "semana", "anteriores"] as PeriodoNotificacao[])
    .filter((p) => grupos.has(p))
    .map((p) => ({ periodo: p, itens: grupos.get(p)! }));
}

/** Quantas notificações carregadas existem em cada categoria (total e não lidas). */
export function contarPorCategoria(itens: Notificacao[]) {
  const contagem: Record<CategoriaNotificacao, { total: number; naoLidas: number }> = {
    conexoes: { total: 0, naoLidas: 0 },
    negociacoes: { total: 0, naoLidas: 0 },
    conta: { total: 0, naoLidas: 0 },
    moderacao: { total: 0, naoLidas: 0 },
    outras: { total: 0, naoLidas: 0 },
  };
  for (const n of itens) {
    const c = contagem[categoriaNotificacao(n.tipo)];
    c.total++;
    if (!n.lida) c.naoLidas++;
  }
  return contagem;
}
