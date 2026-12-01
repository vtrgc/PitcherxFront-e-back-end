"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, BellOff, CheckCheck, ChevronRight, Loader2 } from "lucide-react";

import { useNotificacoes } from "../context/NotificacoesContext";
import { mensagemErro } from "../lib/api";
import { tempoRelativo } from "../lib/date";
import {
  listarNotificacoes,
  marcarNotificacaoComoLida,
  marcarTodasNotificacoesComoLidas,
} from "../services/conexao.service";
import { Notificacao } from "../types/Conexao";
import { destinoNotificacao } from "./NotificacaoCard";
import { textoContador } from "./navegacao";

const QUANTIDADE = 8;

/**
 * Sino de notificações no topo do menu lateral: mostra o contador de não lidas e, ao clicar,
 * abre um painel com as notificações mais recentes (marcar como lida, ir ao destino e
 * "Ver todas" → /notificacoes).
 */
export default function SinoNotificacoes() {
  const router = useRouter();
  const { naoLidas, atualizarNaoLidas, definirNaoLidas } = useNotificacoes();
  const contador = textoContador(naoLidas);

  const [aberto, setAberto] = useState(false);
  const [itens, setItens] = useState<Notificacao[]>([]);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  const [marcandoTodas, setMarcandoTodas] = useState(false);
  const [posicao, setPosicao] = useState<{ top: number; left: number } | null>(null);

  const botaoRef = useRef<HTMLButtonElement>(null);
  const painelRef = useRef<HTMLDivElement>(null);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErro("");
    try {
      const resultado = await listarNotificacoes(0, QUANTIDADE);
      setItens(resultado.itens);
      atualizarNaoLidas();
    } catch (error) {
      setErro(mensagemErro(error, "Não foi possível carregar as notificações."));
    } finally {
      setCarregando(false);
    }
  }, [atualizarNaoLidas]);

  // O painel abre ao lado do sino (fora da largura do menu), em posição fixa na tela.
  useLayoutEffect(() => {
    if (!aberto) return;
    function posicionar() {
      const r = botaoRef.current?.getBoundingClientRect();
      if (!r) return;
      const largura = Math.min(360, window.innerWidth - 24);
      setPosicao({ top: r.top, left: Math.min(r.right + 10, window.innerWidth - largura - 12) });
    }
    posicionar();
    window.addEventListener("resize", posicionar);
    return () => window.removeEventListener("resize", posicionar);
  }, [aberto]);

  useEffect(() => {
    if (!aberto) return;
    function aoClicarFora(e: MouseEvent) {
      const alvo = e.target as Node;
      if (!painelRef.current?.contains(alvo) && !botaoRef.current?.contains(alvo)) setAberto(false);
    }
    function aoTeclar(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setAberto(false);
        botaoRef.current?.focus();
      }
    }
    document.addEventListener("mousedown", aoClicarFora);
    document.addEventListener("keydown", aoTeclar);
    return () => {
      document.removeEventListener("mousedown", aoClicarFora);
      document.removeEventListener("keydown", aoTeclar);
    };
  }, [aberto]);

  async function abrirNotificacao(n: Notificacao) {
    setAberto(false);
    if (!n.lida) {
      setItens((lista) => lista.map((i) => (i.idNotificacao === n.idNotificacao ? { ...i, lida: true } : i)));
      definirNaoLidas((atual) => atual - 1);
      marcarNotificacaoComoLida(n.idNotificacao).catch(() => atualizarNaoLidas());
    }
    router.push(destinoNotificacao(n.tipo, n.referenciaId)?.href ?? "/notificacoes");
  }

  async function marcarTodas() {
    setMarcandoTodas(true);
    try {
      await marcarTodasNotificacoesComoLidas();
      setItens((lista) => lista.map((i) => ({ ...i, lida: true })));
      definirNaoLidas(0);
    } catch (error) {
      setErro(mensagemErro(error, "Não foi possível marcar as notificações como lidas."));
    } finally {
      setMarcandoTodas(false);
    }
  }

  const temNaoLidas = itens.some((i) => !i.lida) || (naoLidas ?? 0) > 0;

  return (
    <>
      <button
        ref={botaoRef}
        type="button"
        onClick={() => {
          if (!aberto) carregar();
          setAberto(!aberto);
        }}
        aria-haspopup="dialog"
        aria-expanded={aberto}
        aria-controls="painel-notificacoes"
        title="Notificações"
        className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${
          aberto ? "bg-brand-50 text-brand-700" : "text-ink-500 hover:bg-ink-50 hover:text-ink-900"
        }`}
      >
        <Bell size={19} strokeWidth={1.9} aria-hidden="true" />
        <span className="sr-only">Notificações{contador ? ` (${contador} não lidas)` : ""}</span>
        {contador && (
          <span
            aria-hidden="true"
            className="absolute -right-1 -top-1 min-w-[1.15rem] rounded-full border-2 border-white bg-accent-500 px-1 py-[1px] text-center text-[10px] font-bold leading-none text-white"
          >
            {contador}
          </span>
        )}
      </button>

      {aberto && posicao && (
        <div
          ref={painelRef}
          id="painel-notificacoes"
          role="dialog"
          aria-label="Notificações recentes"
          style={{ top: posicao.top, left: posicao.left }}
          className="fixed z-[70] flex max-h-[min(32rem,calc(100vh-2rem))] w-[min(360px,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-[0_24px_60px_-24px_rgba(21,15,40,0.45)]"
        >
          <div className="flex items-center justify-between gap-2 border-b border-ink-100 px-4 py-3">
            <p className="flex items-center gap-2 whitespace-nowrap font-display text-[14.5px] font-bold text-ink-900">
              Notificações
              {contador && (
                <span className="rounded-full bg-accent-500/10 px-2 py-0.5 text-[11px] font-bold text-accent-600">
                  {contador} {naoLidas === 1 ? "nova" : "novas"}
                </span>
              )}
            </p>
            {temNaoLidas && (
              <button
                type="button"
                onClick={marcarTodas}
                disabled={marcandoTodas}
                title="Marcar todas como lidas"
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-1 text-[12px] font-semibold text-brand-700 transition-colors hover:bg-brand-50 disabled:opacity-60"
              >
                {marcandoTodas ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <CheckCheck size={13} aria-hidden="true" />}
                Marcar como lidas
              </button>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {carregando && itens.length === 0 ? (
              <div className="flex items-center justify-center py-10" role="status">
                <Loader2 size={20} className="animate-spin text-brand-500" aria-hidden="true" />
                <span className="sr-only">Carregando…</span>
              </div>
            ) : erro ? (
              <p className="px-4 py-6 text-center text-[13px] text-red-600">{erro}</p>
            ) : itens.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-[13px] text-ink-500">
                <BellOff size={22} className="text-ink-300" aria-hidden="true" />
                Você não tem notificações.
              </div>
            ) : (
              <ul>
                {itens.map((n) => (
                  <li key={n.idNotificacao}>
                    <button
                      type="button"
                      onClick={() => abrirNotificacao(n)}
                      className={`flex w-full items-start gap-3 border-b border-ink-50 px-4 py-3 text-left transition-colors last:border-b-0 hover:bg-ink-50 ${
                        n.lida ? "" : "bg-brand-50/50"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.lida ? "bg-transparent" : "bg-accent-500"}`}
                      />
                      <span className="min-w-0 flex-1">
                        <span className={`block truncate text-[13px] ${n.lida ? "font-medium text-ink-700" : "font-semibold text-ink-900"}`}>
                          {n.titulo}
                        </span>
                        <span className="mt-0.5 line-clamp-2 block text-[12.5px] leading-snug text-ink-500">{n.mensagem}</span>
                        {n.dataCriacao && <span className="mt-1 block text-[11px] text-ink-400">{tempoRelativo(n.dataCriacao)}</span>}
                      </span>
                      {!n.lida && <span className="sr-only">(não lida)</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <Link
            href="/notificacoes"
            onClick={() => setAberto(false)}
            className="flex items-center justify-center gap-1 border-t border-ink-100 px-4 py-2.5 text-[13px] font-semibold text-brand-700 transition-colors hover:bg-brand-50"
          >
            Ver todas as notificações <ChevronRight size={14} aria-hidden="true" />
          </Link>
        </div>
      )}
    </>
  );
}
