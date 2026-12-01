"use client";

import Link from "next/link";
import {
  Award,
  Bell,
  Check,
  CheckCheck,
  Circle,
  ChevronRight,
  FileCheck2,
  FileX2,
  Flag,
  HandCoins,
  Loader2,
  Scale,
  UserCheck,
  UserPlus,
  UserX,
  X,
} from "lucide-react";
import { formatarDataHora, tempoRelativo } from "../lib/date";
import { ROTULO_CATEGORIA, TomNotificacao, categoriaNotificacao, tomNotificacao } from "../lib/notificacoes";
import { Notificacao, TIPO_NOTIFICACAO } from "../types/Conexao";
import { cls } from "./ui/estilos";

/** Ícone de cada tipo (o tom de cor vem de lib/notificacoes). */
const ICONES: Record<string, typeof Bell> = {
  [TIPO_NOTIFICACAO.CONEXAO_SOLICITADA]: UserPlus,
  [TIPO_NOTIFICACAO.CONEXAO_ACEITA]: UserCheck,
  [TIPO_NOTIFICACAO.CONEXAO_RECUSADA]: UserX,
  [TIPO_NOTIFICACAO.CONTRAPROPOSTA_RECEBIDA]: HandCoins,
  [TIPO_NOTIFICACAO.CONTRAPROPOSTA_ACEITA]: HandCoins,
  [TIPO_NOTIFICACAO.CONTRAPROPOSTA_REJEITADA]: HandCoins,
  [TIPO_NOTIFICACAO.PROPOSTA_ACEITA]: HandCoins,
  [TIPO_NOTIFICACAO.PROPOSTA_RECUSADA]: HandCoins,
  [TIPO_NOTIFICACAO.CONTRATO_PENDENTE]: FileCheck2,
  [TIPO_NOTIFICACAO.CONTRATO_CONFIRMADO]: FileCheck2,
  [TIPO_NOTIFICACAO.DENUNCIA_NOVA]: Flag,
  [TIPO_NOTIFICACAO.DENUNCIA_APELACAO]: Scale,
  [TIPO_NOTIFICACAO.DENUNCIA_RESULTADO]: Flag,
  [TIPO_NOTIFICACAO.COMPROVANTE_IDENTIDADE_NOVO]: FileCheck2,
  [TIPO_NOTIFICACAO.IDENTIDADE_APROVADA]: FileCheck2,
  [TIPO_NOTIFICACAO.IDENTIDADE_REPROVADA]: FileX2,
  [TIPO_NOTIFICACAO.NIVEL_CONTA_ALTERADO]: Award,
  [TIPO_NOTIFICACAO.NIVEL_CONTA_EVOLUICAO]: Award,
};

/** Cores do selo do ícone por tom: vivo quando não lida, suave quando já lida. */
const TONS: Record<TomNotificacao, { vivo: string; suave: string; barra: string }> = {
  neutro: { vivo: "bg-brand-gradient text-white shadow-glow", suave: "bg-brand-50 text-brand-600", barra: "bg-brand-gradient" },
  positivo: {
    vivo: "bg-gradient-to-br from-emerald-400 to-emerald-600 text-white shadow-[0_3px_10px_-3px_rgba(16,185,129,0.45)]",
    suave: "bg-emerald-50 text-emerald-600",
    barra: "bg-gradient-to-b from-emerald-400 to-emerald-600",
  },
  negativo: {
    vivo: "bg-gradient-to-br from-accent-400 to-accent-600 text-white shadow-glow-flare",
    suave: "bg-accent-50 text-accent-600",
    barra: "bg-flare-gradient",
  },
  atencao: {
    vivo: "bg-gradient-to-br from-amber-300 to-amber-500 text-white shadow-[0_3px_10px_-3px_rgba(245,158,11,0.45)]",
    suave: "bg-amber-50 text-amber-700",
    barra: "bg-gradient-to-b from-amber-300 to-amber-500",
  },
};


/** Para onde cada tipo de notificação leva (a tela que resolve o assunto). */
export function destinoNotificacao(tipo: string, referenciaId?: number | null): { href: string; rotulo: string } | null {
  const ref = typeof referenciaId === "number" ? referenciaId : null;
  switch (tipo) {
    case TIPO_NOTIFICACAO.PROPOSTA_ACEITA:
    case TIPO_NOTIFICACAO.PROPOSTA_RECUSADA:
      return { href: ref != null ? `/propostas/${ref}` : "/propostas?aba=enviadas", rotulo: "Ver negociação" };
    case TIPO_NOTIFICACAO.CONTRATO_PENDENTE:
    case TIPO_NOTIFICACAO.CONTRATO_CONFIRMADO:
      return { href: ref != null ? `/contratos/${ref}` : "/contratos", rotulo: "Ver contrato" };
    case TIPO_NOTIFICACAO.CONTRAPROPOSTA_RECEBIDA:
      return { href: "/propostas?aba=contras-recebidas", rotulo: "Responder contraproposta" };
    case TIPO_NOTIFICACAO.CONTRAPROPOSTA_ACEITA:
    case TIPO_NOTIFICACAO.CONTRAPROPOSTA_REJEITADA:
      return { href: "/propostas?aba=contras-enviadas", rotulo: "Ver contrapropostas" };
    case TIPO_NOTIFICACAO.DENUNCIA_RESULTADO:
      return { href: "/denuncias", rotulo: "Ver minhas denúncias" };
    case TIPO_NOTIFICACAO.DENUNCIA_NOVA:
    case TIPO_NOTIFICACAO.DENUNCIA_APELACAO:
      return { href: "/admin/denuncias", rotulo: "Moderar" };
    case TIPO_NOTIFICACAO.COMPROVANTE_IDENTIDADE_NOVO:
      return { href: "/admin/identidades", rotulo: "Analisar identidade" };
    case TIPO_NOTIFICACAO.IDENTIDADE_APROVADA:
    case TIPO_NOTIFICACAO.IDENTIDADE_REPROVADA:
    case TIPO_NOTIFICACAO.NIVEL_CONTA_ALTERADO:
    case TIPO_NOTIFICACAO.NIVEL_CONTA_EVOLUICAO:
      return { href: "/configuracoes#verificacao", rotulo: "Ver minha conta" };
    default:
      return null;
  }
}

export type RespostaSolicitacao = "aceita" | "recusada" | "processada";

interface Props {
  notificacao: Notificacao;
  /** Resultado de uma resposta já dada nesta tela (apenas CONEXAO_SOLICITADA). */
  resposta?: RespostaSolicitacao;
  ocupado?: boolean;
  marcando?: boolean;
  onMarcarLida: () => void;
  onAceitar?: () => void;
  onRecusar?: () => void;
}

/**
 * Uma notificação (NotificacaoResponseDTO) em formato de cartão PitcherX: selo do assunto
 * com ícone, categoria, horário e as ações que o backend permite. Não lida = cartão em
 * destaque (faixa lateral, selo colorido, marcador "Nova"); lida = cartão neutro com "Lida".
 */
export default function NotificacaoCard({ notificacao, resposta, ocupado, marcando, onMarcarLida, onAceitar, onRecusar }: Props) {
  const Icone = ICONES[notificacao.tipo] ?? Bell;
  const tom = TONS[tomNotificacao(notificacao.tipo)];
  const categoria = ROTULO_CATEGORIA[categoriaNotificacao(notificacao.tipo)];
  const solicitacao =
    notificacao.tipo === TIPO_NOTIFICACAO.CONEXAO_SOLICITADA && typeof notificacao.referenciaId === "number" && !!onAceitar && !!onRecusar;
  const naoLida = !notificacao.lida;
  const destino = destinoNotificacao(notificacao.tipo, notificacao.referenciaId);

  return (
    <li
      className={`nt-cartao group relative overflow-hidden rounded-2xl border transition-[box-shadow,border-color,background-color] duration-200 ${
        naoLida
          ? "nt-cartao--nova border-brand-200 bg-white shadow-[0_10px_28px_-20px_rgba(86,19,190,0.55)] hover:shadow-[0_14px_34px_-20px_rgba(86,19,190,0.6)]"
          : "border-ink-100 bg-white/70 hover:border-ink-200 hover:bg-white"
      }`}
    >
      {naoLida && <span className={`absolute inset-y-0 left-0 w-1 ${tom.barra}`} aria-hidden="true" />}

      <div className="flex gap-3.5 p-4 sm:gap-4 sm:p-5">
        <span
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[0.9rem] transition-colors sm:h-12 sm:w-12 ${naoLida ? tom.vivo : tom.suave}`}
        >
          <Icone size={20} aria-hidden="true" />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-ink-400">{categoria}</span>
            <span className="h-1 w-1 rounded-full bg-ink-200" aria-hidden="true" />
            <time className="text-[12px] text-ink-400" dateTime={notificacao.dataCriacao ?? undefined} title={formatarDataHora(notificacao.dataCriacao)}>
              {tempoRelativo(notificacao.dataCriacao)}
            </time>
            <span className="ml-auto">
              {naoLida ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-600 px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wide text-white">
                  <span className="nt-pulso h-1.5 w-1.5 rounded-full bg-white" aria-hidden="true" /> Nova
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-ink-400">
                  <CheckCheck size={13} aria-hidden="true" /> Lida
                </span>
              )}
            </span>
          </div>

          <p className={`mt-1.5 font-display text-[14.5px] leading-snug ${naoLida ? "font-bold text-ink-900" : "font-semibold text-ink-600"}`}>
            {notificacao.titulo}
            <span className="sr-only">{naoLida ? " (não lida)" : " (lida)"}</span>
          </p>
          <p className={`mt-1 break-words text-[13.5px] leading-relaxed ${naoLida ? "text-ink-600" : "text-ink-500"}`}>{notificacao.mensagem}</p>

          {(solicitacao || naoLida || destino) && (
            <div className="mt-3.5 flex flex-wrap items-center gap-2">
              {solicitacao &&
                (resposta ? (
                  <span className={resposta === "aceita" ? cls.chipAtivo : cls.chipInativo}>
                    {resposta === "aceita" ? "Solicitação aceita" : resposta === "recusada" ? "Solicitação recusada" : "Solicitação já respondida"}
                  </span>
                ) : (
                  <>
                    <button type="button" onClick={onAceitar} disabled={ocupado} className={`${cls.btnPrimario} !rounded-full !px-3.5 !py-[0.5rem] !text-[12.5px]`}>
                      {ocupado ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Check size={14} aria-hidden="true" />}
                      Aceitar
                    </button>
                    <button type="button" onClick={onRecusar} disabled={ocupado} className={`${cls.btnContorno} !rounded-full !px-3.5 !py-[0.5rem] !text-[12.5px]`}>
                      <X size={14} aria-hidden="true" /> Recusar
                    </button>
                  </>
                ))}
              {destino && (
                <Link
                  href={destino.href}
                  onClick={() => naoLida && onMarcarLida()}
                  className="inline-flex items-center gap-1 rounded-full border border-brand-100 bg-brand-50 px-3 py-1.5 text-[12.5px] font-semibold text-brand-700 transition-colors hover:border-brand-200 hover:bg-brand-100"
                >
                  {destino.rotulo} <ChevronRight size={13} aria-hidden="true" />
                </Link>
              )}
              {naoLida && (
                <button
                  type="button"
                  onClick={onMarcarLida}
                  disabled={marcando}
                  className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[12.5px] font-semibold text-ink-500 transition-colors hover:bg-ink-50 hover:text-brand-700 disabled:opacity-60 sm:ml-auto"
                >
                  {marcando ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <Circle size={13} aria-hidden="true" />}
                  Marcar como lida
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </li>
  );
}
