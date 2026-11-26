"use client";

import { Fragment } from "react";
import { AlertCircle, Check, CheckCheck, Clock3 } from "lucide-react";
import Avatar from "../ui/Avatar";
import { partesComLinks } from "../../lib/mensagens";
import { StatusEntrega } from "../../types/Mensagem";

/** Azul dos tiques de "lida" (o mesmo tom que as pessoas já reconhecem dos apps de conversa). */
export const AZUL_LIDA = "#3B9EEB";

const ROTULO_STATUS: Record<StatusEntrega, string> = {
  enviando: "Enviando",
  falhou: "Não enviada",
  enviada: "Enviada",
  entregue: "Entregue",
  lida: "Lida",
};

/** ✓ enviada · ✓✓ entregue · ✓✓ azul lida · relógio enviando · alerta falhou. */
export function Tiques({ status, tamanho = 16, claro = false }: { status: StatusEntrega; tamanho?: number; claro?: boolean }) {
  const cinza = claro ? "rgba(255,255,255,0.9)" : "#8f7fae";
  const props = { size: tamanho, "aria-hidden": true as const, strokeWidth: 2.2 };
  let icone;
  if (status === "enviando") icone = <Clock3 {...props} size={tamanho - 3} color={cinza} />;
  else if (status === "falhou") icone = <AlertCircle {...props} size={tamanho - 2} color="#dc2626" />;
  else if (status === "enviada") icone = <Check {...props} color={cinza} />;
  else icone = <CheckCheck {...props} color={status === "lida" ? AZUL_LIDA : cinza} />;
  return (
    <span className="inline-flex shrink-0 items-center" title={ROTULO_STATUS[status]}>
      {icone}
      <span className="sr-only">{ROTULO_STATUS[status]}</span>
    </span>
  );
}

/** Foto com a bolinha verde de "online". */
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
  const bolinha = Math.max(10, Math.round(tamanho * 0.26));
  return (
    <span className="relative inline-flex shrink-0">
      <Avatar url={url} nome={nome} tamanho={tamanho} />
      {online && (
        <span
          className="absolute bottom-0 right-0 rounded-full border-2 border-white bg-[#22C55E]"
          style={{ width: bolinha, height: bolinha }}
          title="Online"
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
    <span className="inline-flex items-center gap-1.5 font-medium text-brand-600">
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
      <mark key={achou} className="rounded-[3px] bg-amber-200 px-0.5 text-inherit">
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
export function TextoMensagem({ texto, termo }: { texto: string; termo?: string }) {
  return (
    <>
      {partesComLinks(texto).map((p, i) =>
        p.tipo === "link" ? (
          <a
            key={i}
            href={p.href}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="break-all font-medium text-[#0B6BCB] underline decoration-[#0B6BCB]/40 underline-offset-2 hover:decoration-current"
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
