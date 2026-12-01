"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowLeft, MessageCircle, Search, UserPlus, Users } from "lucide-react";
import Alerta from "../ui/Alerta";
import { cls } from "../ui/estilos";
import { AvatarPresenca } from "./Pecas";
import { textoPresenca } from "../../lib/mensagens";
import { ContatoMensagem } from "../../types/Mensagem";

type Filtro = "todos" | "seguidores" | "seguindo";

export function linkConversa(c: Pick<ContatoMensagem, "conversaId" | "idUsuario">) {
  return c.conversaId ? `/mensagens?conversa=${c.conversaId}` : `/mensagens?com=${c.idUsuario}`;
}

/** "Segue você", "Você segue" ou "Conexão mútua". */
export function rotuloVinculo(c: ContatoMensagem): string {
  if (c.segueVoce && c.voceSegue) return "Conexão mútua";
  return c.segueVoce ? "Segue você" : "Você segue";
}

function normalizar(texto: string) {
  return texto
    .toLocaleLowerCase("pt-BR")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

/**
 * "Nova conversa": seguidores e pessoas seguidas com conexão aceita (só com elas o backend
 * libera mensagens). Agrupados por letra, com filtro, busca e presença.
 */
export default function PainelContatos({
  contatos,
  erro,
  onTentarNovamente,
  onVoltar,
  onEscolher,
}: {
  contatos: ContatoMensagem[] | null;
  erro: string;
  onTentarNovamente: () => void;
  onVoltar: () => void;
  onEscolher: () => void;
}) {
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todos");

  const lista = useMemo(() => contatos ?? [], [contatos]);
  const seguidores = lista.filter((c) => c.segueVoce).length;
  const seguindo = lista.filter((c) => c.voceSegue).length;
  const online = lista.filter((c) => c.online);

  const grupos = useMemo(() => {
    const termo = normalizar(busca.trim());
    const filtrados = lista.filter(
      (c) =>
        (filtro === "todos" || (filtro === "seguidores" ? c.segueVoce : c.voceSegue)) &&
        (!termo || normalizar(c.nomeUsuario).includes(termo))
    );
    const porLetra = new Map<string, ContatoMensagem[]>();
    for (const c of filtrados) {
      const letra = normalizar(c.nomeUsuario.trim().charAt(0) || "#").toUpperCase();
      const chave = /[A-Z]/.test(letra) ? letra : "#";
      porLetra.set(chave, [...(porLetra.get(chave) ?? []), c]);
    }
    return [...porLetra.entries()];
  }, [lista, busca, filtro]);

  const chips: { chave: Filtro; titulo: string; total: number }[] = [
    { chave: "todos", titulo: "Todos", total: lista.length },
    { chave: "seguidores", titulo: "Seguidores", total: seguidores },
    { chave: "seguindo", titulo: "Seguindo", total: seguindo },
  ];

  return (
    <div className="mx-deslizar flex h-full min-h-0 flex-col bg-white">
      {/* Mesmo cabeçalho da caixa de entrada (degradê da marca), com voltar e busca. */}
      <header className="relative overflow-hidden bg-brand-gradient px-4 pb-4 pt-5 text-white sm:px-5">
        <div aria-hidden="true" className="pointer-events-none absolute -right-12 -top-16 h-44 w-44 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex items-center gap-3">
          <button
            type="button"
            onClick={onVoltar}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25 backdrop-blur transition-colors hover:bg-white/25"
            aria-label="Voltar para as conversas"
          >
            <ArrowLeft size={20} aria-hidden="true" />
          </button>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-white/70">
              {contatos === null ? "Carregando…" : `${lista.length} ${lista.length === 1 ? "contato" : "contatos"}`}
              {online.length > 0 && ` · ${online.length} online`}
            </p>
            <h2 className="font-display text-[1.375rem] font-extrabold leading-tight tracking-[-0.02em]">Nova conversa</h2>
          </div>
        </div>
        <label className="relative mt-4 block">
          <span className="sr-only">Buscar contato pelo nome</span>
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 z-[1] -translate-y-1/2 text-white/80" aria-hidden="true" />
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar seguidor ou conexão"
            className="w-full rounded-xl border border-white/25 bg-white/15 py-2.5 pl-9 pr-3 text-[13.5px] text-white outline-none backdrop-blur transition-colors placeholder:text-white/70 focus:border-white/50 focus:bg-white/20"
            autoFocus
          />
        </label>
      </header>

      <div role="tablist" aria-label="Filtrar contatos" className="flex gap-1 overflow-x-auto border-b border-ink-100 px-3">
        {chips.map((c) => {
          const ativa = filtro === c.chave;
          return (
            <button
              key={c.chave}
              type="button"
              role="tab"
              aria-selected={ativa}
              onClick={() => setFiltro(c.chave)}
              className={`-mb-px inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-3 text-[13.5px] font-semibold transition-colors ${
                ativa ? "border-brand-600 text-brand-700" : "border-transparent text-ink-500 hover:text-ink-900"
              }`}
            >
              {c.titulo}
              {contatos !== null && (
                <span className={`rounded-full px-1.5 text-[11.5px] ${ativa ? "bg-brand-50 text-brand-700" : "bg-ink-50 text-ink-500"}`}>{c.total}</span>
              )}
            </button>
          );
        })}
      </div>

      <div className="mx-rolagem min-h-0 flex-1 overflow-y-auto px-2 pb-3 pt-2">
        {erro ? (
          <div className="p-4">
            <Alerta onTentarNovamente={onTentarNovamente}>{erro}</Alerta>
          </div>
        ) : contatos === null ? (
          <ul aria-label="Carregando contatos">
            {[0, 1, 2, 3, 4].map((i) => (
              <li key={i} className="flex items-center gap-3 px-4 py-3">
                <div className={`${cls.skeleton} h-11 w-11 shrink-0 rounded-full`} />
                <div className="flex-1 space-y-2">
                  <div className={`${cls.skeleton} h-3 w-1/2 rounded`} />
                  <div className={`${cls.skeleton} h-2.5 w-1/3 rounded`} />
                </div>
              </li>
            ))}
          </ul>
        ) : lista.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-gradient text-white shadow-glow" aria-hidden="true">
              <Users size={26} />
            </span>
            <p className="font-display text-[15px] font-bold text-ink-900">Nenhum contato ainda</p>
            <p className="mt-1.5 text-[13px] leading-5 text-ink-500">
              Você conversa com seus seguidores e com quem você segue, depois que a conexão é aceita.
            </p>
            <Link href="/explorar" onClick={onEscolher} className={`${cls.btnPrimario} mt-5 !text-[13px]`}>
              <UserPlus size={15} aria-hidden="true" /> Encontrar pessoas
            </Link>
          </div>
        ) : grupos.length === 0 ? (
          <p className="px-4 py-10 text-center text-[13px] text-ink-500">Nenhum contato com esse nome neste filtro.</p>
        ) : (
          <nav aria-label="Contatos">
            {grupos.map(([letra, pessoas]) => (
              <section key={letra} aria-label={`Letra ${letra}`}>
                <h3 className="sticky top-0 z-[1] flex items-center gap-2 bg-white/95 px-3 pb-1 pt-3 backdrop-blur">
                  <span className="flex h-6 w-6 items-center justify-center rounded-md bg-brand-50 text-[11.5px] font-bold text-brand-700">{letra}</span>
                  <span className="h-px flex-1 bg-ink-100" aria-hidden="true" />
                </h3>
                <ul>
                  {pessoas.map((c) => (
                    <li key={c.idUsuario}>
                      <Link
                        href={linkConversa(c)}
                        onClick={onEscolher}
                        className="group flex items-center gap-3 rounded-2xl px-3 py-2.5 transition-colors hover:bg-brand-50/60"
                      >
                        <AvatarPresenca url={c.urlImagemUsuario} nome={c.nomeUsuario} tamanho={42} online={c.online} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[14.5px] font-semibold text-ink-900">{c.nomeUsuario}</p>
                          <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[12px] text-ink-500">
                            <span
                              className={`shrink-0 rounded-full px-1.5 py-px text-[10.5px] font-bold ${
                                c.segueVoce && c.voceSegue ? "bg-brand-50 text-brand-700" : c.segueVoce ? "bg-[#ECFDF3] text-[#05603A]" : "bg-ink-50 text-ink-600"
                              }`}
                            >
                              {rotuloVinculo(c)}
                            </span>
                            <span className={`truncate ${c.online ? "font-semibold text-emerald-700" : ""}`}>{textoPresenca(c)}</span>
                          </p>
                        </div>
                        <MessageCircle
                          size={17}
                          className="shrink-0 rounded-lg text-ink-300 transition-colors group-hover:text-brand-600"
                          aria-label={c.conversaId ? "Abrir conversa" : "Começar conversa"}
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </nav>
        )}
      </div>
    </div>
  );
}
