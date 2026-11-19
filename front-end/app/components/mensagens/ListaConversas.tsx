"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Lock, MessageCirclePlus, MessageCircle, Search, WifiOff } from "lucide-react";
import Alerta from "../ui/Alerta";
import { cls } from "../ui/estilos";
import { AvatarPresenca, Digitando, Tiques } from "./Pecas";
import { horarioCurto, previaMensagem, statusEntrega } from "../../lib/mensagens";
import { Conversa } from "../../types/Mensagem";

interface Props {
  conversas: Conversa[];
  carregando: boolean;
  erro: string;
  semConexao: boolean;
  selecionada: number | null;
  onTentarNovamente: () => void;
  onNovaMensagem: () => void;
}

type Filtro = "todas" | "nao-lidas";

/** Coluna da esquerda: conversas da mais recente para a mais antiga, com busca e filtro. */
export default function ListaConversas({ conversas, carregando, erro, semConexao, selecionada, onTentarNovamente, onNovaMensagem }: Props) {
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const totalNaoLidas = conversas.filter((c) => c.naoLidas > 0).length;

  const filtradas = useMemo(() => {
    const termo = busca.trim().toLocaleLowerCase("pt-BR");
    return conversas.filter(
      (c) =>
        (filtro === "todas" || c.naoLidas > 0) &&
        (!termo ||
          c.participante.nomeUsuario.toLocaleLowerCase("pt-BR").includes(termo) ||
          (c.ultimaMensagem?.conteudo ?? "").toLocaleLowerCase("pt-BR").includes(termo))
    );
  }, [busca, filtro, conversas]);

  return (
    <div className="flex h-full min-h-0 flex-col bg-white">
      <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-4">
        <h1 className="font-display text-[1.375rem] font-extrabold tracking-[-0.01em] text-ink-900">Conversas</h1>
        <button type="button" onClick={onNovaMensagem} className={cls.btnIcone} aria-label="Nova conversa" title="Nova conversa">
          <MessageCirclePlus size={20} aria-hidden="true" />
        </button>
      </div>

      <div className="space-y-2.5 px-4 pb-3">
        <label className="relative block">
          <span className="sr-only">Buscar conversa pelo nome ou mensagem</span>
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" aria-hidden="true" />
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Pesquisar conversa"
            className="w-full rounded-full bg-ink-50 py-2 pl-9 pr-3 text-[13.5px] text-ink-900 outline-none transition-colors placeholder:text-ink-400 focus:bg-white focus:ring-2 focus:ring-brand-200"
          />
        </label>
        <div className="flex gap-1.5" role="group" aria-label="Filtrar conversas">
          {(
            [
              { chave: "todas", titulo: "Todas" },
              { chave: "nao-lidas", titulo: totalNaoLidas ? `Não lidas ${totalNaoLidas}` : "Não lidas" },
            ] as { chave: Filtro; titulo: string }[]
          ).map((f) => (
            <button
              key={f.chave}
              type="button"
              onClick={() => setFiltro(f.chave)}
              aria-pressed={filtro === f.chave}
              className={`rounded-full px-3 py-1 text-[12.5px] font-semibold transition-colors ${
                filtro === f.chave ? "bg-brand-100 text-brand-800" : "bg-ink-50 text-ink-600 hover:bg-ink-100"
              }`}
            >
              {f.titulo}
            </button>
          ))}
        </div>
      </div>

      {semConexao && !erro && (
        <p className="flex items-center gap-2 border-y border-amber-100 bg-amber-50 px-4 py-2 text-[12.5px] text-amber-800" role="status">
          <WifiOff size={14} aria-hidden="true" /> Sem conexão com o servidor. Tentando de novo…
        </p>
      )}

      <div className="mx-rolagem min-h-0 flex-1 overflow-y-auto border-t border-ink-100">
        {carregando ? (
          <ul aria-label="Carregando conversas">
            {[0, 1, 2, 3, 4].map((i) => (
              <li key={i} className="flex items-center gap-3 px-4 py-3.5">
                <div className={`${cls.skeleton} h-12 w-12 shrink-0 rounded-full`} />
                <div className="flex-1 space-y-2">
                  <div className={`${cls.skeleton} h-3 w-1/2 rounded`} />
                  <div className={`${cls.skeleton} h-3 w-3/4 rounded`} />
                </div>
              </li>
            ))}
          </ul>
        ) : erro ? (
          <div className="p-4">
            <Alerta onTentarNovamente={onTentarNovamente}>{erro}</Alerta>
          </div>
        ) : conversas.length === 0 ? (
          <div className="flex flex-col items-center px-6 py-14 text-center">
            <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600" aria-hidden="true">
              <MessageCircle size={26} />
            </span>
            <p className="font-display text-[15px] font-bold text-ink-900">Nenhuma conversa ainda</p>
            <p className="mt-1.5 text-[13px] leading-5 text-ink-500">Escolha um dos seus seguidores ou conexões para começar.</p>
            <button type="button" onClick={onNovaMensagem} className={`${cls.btnPrimario} mt-5 !text-[13px]`}>
              <MessageCirclePlus size={15} aria-hidden="true" /> Nova conversa
            </button>
          </div>
        ) : filtradas.length === 0 ? (
          <p className="px-4 py-10 text-center text-[13px] text-ink-500">
            {filtro === "nao-lidas" && !busca ? "Nenhuma conversa não lida. Tudo em dia! ✨" : "Nenhuma conversa encontrada."}
          </p>
        ) : (
          <nav aria-label="Conversas">
            <ul>
              {filtradas.map((c) => (
                <ItemConversa key={c.idConversa} conversa={c} ativa={c.idConversa === selecionada} />
              ))}
            </ul>
          </nav>
        )}
      </div>
    </div>
  );
}

function ItemConversa({ conversa: c, ativa }: { conversa: Conversa; ativa: boolean }) {
  const naoLida = c.naoLidas > 0;
  const ultima = c.ultimaMensagem;
  const status = ultima ? statusEntrega(ultima) : null;
  return (
    <li>
      <Link
        href={`/mensagens?conversa=${c.idConversa}`}
        aria-current={ativa ? "page" : undefined}
        className={`group relative flex items-center gap-3 px-3 py-0 transition-colors ${ativa ? "bg-brand-50" : "hover:bg-ink-25"}`}
      >
        <span className="py-2.5 pl-1">
          <AvatarPresenca url={c.participante.urlImagemUsuario} nome={c.participante.nomeUsuario} tamanho={48} online={!!c.participante.online} />
        </span>
        <div className="min-w-0 flex-1 border-b border-ink-50 py-3 pr-1 group-last:border-b-0">
          <div className="flex items-baseline justify-between gap-2">
            <p className={`truncate text-[15px] ${naoLida ? "font-bold text-ink-900" : "font-semibold text-ink-800"}`}>{c.participante.nomeUsuario}</p>
            <time
              dateTime={ultima?.dataEnvio ?? undefined}
              className={`shrink-0 text-[11.5px] ${naoLida ? "font-bold text-brand-600" : "text-ink-400"}`}
            >
              {horarioCurto(ultima?.dataEnvio ?? c.dataUltimaMensagem)}
            </time>
          </div>
          <div className="mt-0.5 flex items-center justify-between gap-2">
            <p className={`flex min-w-0 items-center gap-1 text-[13.5px] ${naoLida ? "font-semibold text-ink-800" : "text-ink-500"}`}>
              {c.digitando ? (
                <Digitando />
              ) : (
                <>
                  {status && <Tiques status={status} tamanho={15} />}
                  {!c.podeEnviar && <Lock size={12} className="shrink-0 text-ink-400" aria-label="Somente leitura" />}
                  <span className="truncate">{status ? previaMensagem(ultima).replace(/^Você: /, "") : previaMensagem(ultima)}</span>
                </>
              )}
            </p>
            {naoLida && (
              <span className="flex h-5 min-w-[1.25rem] shrink-0 items-center justify-center rounded-full bg-brand-600 px-1.5 text-[11px] font-bold leading-none text-white">
                {c.naoLidas > 99 ? "99+" : c.naoLidas}
                <span className="sr-only"> não lidas</span>
              </span>
            )}
          </div>
        </div>
      </Link>
    </li>
  );
}
