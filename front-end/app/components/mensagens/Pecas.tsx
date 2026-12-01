"use client";

import { Fragment } from "react";
import { AlertCircle, Check, CheckCheck, Clock3 } from "lucide-react";
import Avatar from "../ui/Avatar";
import { partesComLinks } from "../../lib/mensagens";
import { StatusEntrega } from "../../types/Mensagem";

/**
 * Cor dos tiques de "lida" no PitcherX: roxo da marca sobre fundo claro e dourado ("spark")
 * sobre os balões roxos das minhas mensagens.
 */
export const COR_LIDA = "#6B21E0";
export const COR_LIDA_CLARO = "#F4C95D";

const ROTULO_STATUS: Record<StatusEntrega, string> = {
  enviando: "Enviando",
  falhou: "Não enviada",
  enviada: "Enviada",
  entregue: "Entregue",
  lida: "Lida",
};

/** ✓ enviada · ✓✓ entregue · ✓✓ azul lida · relógio enviando · alerta falhou. */
export function Tiques({ status, tamanho = 16, claro = false }: { status: StatusEntrega; tamanho?: number; claro?: boolean }) {
  const cinza = claro ? "rgba(255,255,255,0.72)" : "#8f7fae";
  const props = { size: tamanho, "aria-hidden": true as const, strokeWidth: 2.2 };
  let icone;
  if (status === "enviando") icone = <Clock3 {...props} size={tamanho - 3} color={cinza} />;
  else if (status === "falhou") icone = <AlertCircle {...props} size={tamanho - 2} color={claro ? "#FFB3D9" : "#dc2626"} />;
  else if (status === "enviada") icone = <Check {...props} color={cinza} />;
  else icone = <CheckCheck {...props} color={status === "lida" ? (claro ? COR_LIDA_CLARO : COR_LIDA) : cinza} />;
  return (
    <span className="inline-flex shrink-0 items-center" title={ROTULO_STATUS[status]}>
      {icone}
      <span className="sr-only">{ROTULO_STATUS[status]}</span>
    </span>
  );
}

/** Foto dentro do anel de presença: lilás quando offline, verde e roxo com halo quando online. */
export function AvatarPresenca({
  url,
  nome,
  tamanho = 48,
  online = false,
}: {
  url?: string | null;
  nome?: string;
  tamanho?: number;
  online?: boolean;
}) {
  const selo = Math.max(9, Math.round(tamanho * 0.22));
  return (
    <span className={`mx-anel ${online ? "mx-anel--online" : ""}`} title={online ? "Online" : undefined}>
      <Avatar url={url} nome={nome} tamanho={tamanho} moldura={false} className="rounded-full border-2 border-white bg-white object-cover" />
      {online && (
        <span
          className="absolute -bottom-0.5 -right-0.5 rounded-full border-2 border-white bg-[#22C55E]"
          style={{ width: selo, height: selo }}
        >
          <span className="sr-only">Online</span>
        </span>
      )}
    </span>
  );
}

/** "digitando…" com três pontinhos animados. */
export function Digitando({ texto = "digitando" }: { texto?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 font-semibold text-accent-600">
      <span className="mx-pontos" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      {texto}…
    </span>
  );
}

/** Marca as ocorrências da busca dentro de um trecho de texto. */
function Marcado({ texto, termo }: { texto: string; termo?: string }) {
  const t = termo?.trim();
  if (!t) return <>{texto}</>;
  const baixo = texto.toLocaleLowerCase("pt-BR");
  const alvo = t.toLocaleLowerCase("pt-BR");
  const pedacos: React.ReactNode[] = [];
  let i = 0;
  let achou = baixo.indexOf(alvo);
  while (achou !== -1) {
    if (achou > i) pedacos.push(texto.slice(i, achou));
    pedacos.push(
      <mark key={achou} className="rounded-[3px] bg-spark px-0.5 text-ink-900">
        {texto.slice(achou, achou + t.length)}
      </mark>
    );
    i = achou + t.length;
    achou = baixo.indexOf(alvo, i);
  }
  if (i < texto.length) pedacos.push(texto.slice(i));
  return <>{pedacos}</>;
}

/** Texto da mensagem com links clicáveis (só http/https) e o destaque da busca. */
export function TextoMensagem({ texto, termo, claro = false }: { texto: string; termo?: string; claro?: boolean }) {
  return (
    <>
      {partesComLinks(texto).map((p, i) =>
        p.tipo === "link" ? (
          <a
            key={i}
            href={p.href}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className={`break-all font-semibold underline underline-offset-2 hover:decoration-current ${
              claro ? "text-white decoration-white/50" : "text-brand-700 decoration-brand-300"
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <Marcado texto={p.valor} termo={termo} />
          </a>
        ) : (
          <Fragment key={i}>
            <Marcado texto={p.valor} termo={termo} />
          </Fragment>
        )
      )}
    </>
  );
}
