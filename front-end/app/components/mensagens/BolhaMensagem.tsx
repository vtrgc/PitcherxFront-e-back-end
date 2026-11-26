"use client";

import { memo, useEffect, useRef, useState } from "react";
import { Ban, ChevronDown, Copy, Info, PenLine, Plus, Reply, RotateCw, SmilePlus, Trash2 } from "lucide-react";
import { useFeedback } from "../ui/FeedbackProvider";
import { Tiques, TextoMensagem } from "./Pecas";
import SeletorEmoji, { REACOES_RAPIDAS } from "./SeletorEmoji";
import { mensagemErro } from "../../lib/api";
import { resolverUrlImagem } from "../../lib/image";
import { agruparReacoes, ehSomenteEmoji, horaMensagem, podeEditar, primeiroNome, statusEntrega } from "../../lib/mensagens";
import { MensagemNaTela, ParticipanteConversa, RespostaMensagem } from "../../types/Mensagem";

/** Arrastar o balão para a direita (toque) além disso = responder. */
const LIMIAR_ARRASTO = 56;

export interface AcoesBolha {
  onResponder: (m: MensagemNaTela) => void;
  onReagir: (mensagemId: number, emoji: string) => Promise<void>;
  onEditar: (m: MensagemNaTela) => void;
  onApagar: (mensagemId: number) => Promise<void>;
  onReenviar: (chave: string) => Promise<boolean>;
  onDescartar: (chave: string) => void;
  onVerImagem: (url: string) => void;
  onInfo: (m: MensagemNaTela) => void;
  onIrPara: (mensagemId: number) => void;
}

interface Props extends AcoesBolha {
  mensagem: MensagemNaTela;
  participante: ParticipanteConversa;
  /** Primeira de uma sequência do mesmo autor: ganha mais espaço acima. */
  inicioGrupo: boolean;
  /** Última de uma sequência do mesmo autor: o canto do lado do autor "assenta". */
  fimGrupo?: boolean;
  podeInteragir: boolean;
  termoBusca?: string;
  /** O menu abre para cima (mensagens no fim da tela). */
  menuParaCima: boolean;
}

function BolhaMensagem({
  mensagem: m,
  participante,
  inicioGrupo,
  fimGrupo = true,
  podeInteragir,
  termoBusca,
  menuParaCima,
  onResponder,
  onReagir,
  onEditar,
  onApagar,
  onReenviar,
  onDescartar,
  onVerImagem,
  onInfo,
  onIrPara,
}: Props) {
  const { notificar, confirmar } = useFeedback();
  const [menu, setMenu] = useState(false);
  const [barraReacoes, setBarraReacoes] = useState(false);
  const [seletorAberto, setSeletorAberto] = useState(false);
  const [arrasto, setArrasto] = useState(0);
  const inicioArrasto = useRef<{ x: number; y: number } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const minha = m.minha;
  const confirmada = !m.estadoEnvio;
  const status = statusEntrega(m);
  const texto = m.excluida ? "" : m.conteudo ?? "";
  const imagem = m.excluida ? null : m.previaLocal ?? resolverUrlImagem(m.urlImagem);
  const soEmoji = !imagem && !m.resposta && ehSomenteEmoji(texto);
  const editada = !!m.dataEdicao && !m.excluida;
  const reacoes = agruparReacoes(m.reacoes);
  const podeAgir = confirmada && !m.excluida;
  const editavel = podeAgir && podeInteragir && podeEditar(m) && (!!texto || !!imagem);
  const apagavel = podeAgir && minha;

  useEffect(() => {
    if (!menu && !barraReacoes) return;
    function fechar(e: MouseEvent | KeyboardEvent) {
      if (e instanceof KeyboardEvent) {
        if (e.key === "Escape") {
          setMenu(false);
          setBarraReacoes(false);
        }
        return;
      }
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenu(false);
        setBarraReacoes(false);
      }
    }
    document.addEventListener("mousedown", fechar);
    document.addEventListener("keydown", fechar);
    return () => {
      document.removeEventListener("mousedown", fechar);
      document.removeEventListener("keydown", fechar);
    };
  }, [menu, barraReacoes]);

  async function reagir(emoji: string) {
    setBarraReacoes(false);
    setSeletorAberto(false);
    setMenu(false);
    try {
      await onReagir(m.idMensagem, emoji);
    } catch (e) {
      notificar(mensagemErro(e, "Não foi possível reagir à mensagem."));
    }
  }

  async function apagar() {
    setMenu(false);
    const ok = await confirmar("Apagar esta mensagem? Ela some para você e para a outra pessoa.", {
      titulo: "Apagar para todos",
      confirmarLabel: "Apagar",
      perigo: true,
    });
    if (!ok) return;
    try {
      await onApagar(m.idMensagem);
    } catch (e) {
      notificar(mensagemErro(e, "Não foi possível apagar a mensagem."));
    }
  }

  async function copiar() {
    setMenu(false);
    try {
      await navigator.clipboard.writeText(texto);
      notificar("Mensagem copiada.", "sucesso");
    } catch {
      notificar("Não foi possível copiar a mensagem.");
    }
  }

  // ---- toque: segurar abre o menu; arrastar para a direita responde (como nos apps de conversa)
  const toqueLongo = useRef<number | null>(null);
  const menuPeloToque = useRef(false);
  function cancelarToqueLongo() {
    if (toqueLongo.current !== null) window.clearTimeout(toqueLongo.current);
    toqueLongo.current = null;
  }
  function aoTocar(e: React.PointerEvent) {
    if (e.pointerType !== "touch" || !podeAgir) return;
    inicioArrasto.current = { x: e.clientX, y: e.clientY };
    menuPeloToque.current = false;
    cancelarToqueLongo();
    toqueLongo.current = window.setTimeout(() => {
      menuPeloToque.current = true;
      inicioArrasto.current = null;
      setArrasto(0);
      setBarraReacoes(false);
      setMenu(true);
      navigator.vibrate?.(12);
    }, 480);
  }
  function aoArrastar(e: React.PointerEvent) {
    const inicio = inicioArrasto.current;
    if (!inicio) return;
    const dx = e.clientX - inicio.x;
    const dy = e.clientY - inicio.y;
    if (Math.abs(dx) > 10 || Math.abs(dy) > 10) cancelarToqueLongo();
    if (Math.abs(dy) > 30 || !podeInteragir) {
      inicioArrasto.current = null;
      setArrasto(0);
      return;
    }
    setArrasto(Math.max(0, Math.min(dx, 80)));
  }
  function aoSoltar() {
    cancelarToqueLongo();
    if (inicioArrasto.current && arrasto >= LIMIAR_ARRASTO) onResponder(m);
    inicioArrasto.current = null;
    setArrasto(0);
  }
  useEffect(() => cancelarToqueLongo, []);

  // Balão roxo (minhas) ou branco (da outra pessoa); apagadas ficam tracejadas.
  const claro = minha && !m.excluida;
  const estiloBalao = m.excluida ? "mx-balao--apagada" : minha ? "mx-balao--minha" : "mx-balao--dele";
  const fimBalao = fimGrupo ? (minha ? "mx-balao--fim-minha" : "mx-balao--fim-dele") : "";
  const larguraEspaco = minha ? (editada ? "w-[6.6rem]" : "w-[4.3rem]") : editada ? "w-[5.2rem]" : "w-[3rem]";

  const meta = (claro: boolean) => (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap text-[11px] leading-none ${claro ? "text-white/75" : "text-ink-400"}`}>
      {editada && <span className="italic">editada</span>}
      <time dateTime={m.dataEnvio}>{horaMensagem(m.dataEnvio)}</time>
      {status && <Tiques status={status} tamanho={16} claro={claro} />}
    </span>
  );

  return (
    <div
      className={`group/linha relative flex items-end gap-1.5 ${minha ? "justify-end" : "justify-start"} ${inicioGrupo ? "mt-3.5" : "mt-1"} ${
        reacoes.length ? "mb-4" : ""
      } ${m.estadoEnvio === "enviando" && m.idMensagem < 0 ? "mx-entrada" : ""}`}
      style={{ touchAction: "pan-y", WebkitTouchCallout: "none" }}
      onPointerDown={aoTocar}
      onPointerMove={aoArrastar}
      onPointerUp={aoSoltar}
      onPointerCancel={aoSoltar}
      onContextMenu={(e) => {
        // O toque longo já abriu o nosso menu: não mostra também o do navegador.
        if (menuPeloToque.current) e.preventDefault();
      }}
    >
      {arrasto > 8 && (
        <span
          className="absolute left-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-xl bg-brand-600 text-white shadow-glow"
          style={{ opacity: Math.min(1, arrasto / LIMIAR_ARRASTO) }}
          aria-hidden="true"
        >
          <Reply size={16} />
        </span>
      )}

      {/* Reagir (aparece ao passar o mouse) — do lado de fora do balão, como nos apps de conversa */}
      {podeAgir && podeInteragir && minha && (
        <BotaoReagir aberto={barraReacoes} onAbrir={() => setBarraReacoes((v) => !v)} />
      )}

      <div
        ref={menuRef}
        className={`relative max-w-[min(78%,34rem)] transition-transform ${minha ? "items-end" : "items-start"}`}
        style={arrasto ? { transform: `translateX(${arrasto}px)` } : undefined}
      >
        {/* Barra de reações rápidas */}
        {barraReacoes && (
          <div
            className={`mx-surgir absolute bottom-full z-20 mb-1.5 flex items-center gap-0.5 rounded-2xl border border-brand-100 bg-white px-1.5 py-1 shadow-popover ${
              minha ? "right-0" : "left-0"
            }`}
            role="menu"
            aria-label="Reagir"
          >
            {REACOES_RAPIDAS.map((emoji) => {
              const escolhida = m.reacoes?.some((r) => r.minha && r.emoji === emoji);
              return (
                <button
                  key={emoji}
                  type="button"
                  role="menuitem"
                  onClick={() => reagir(emoji)}
                  className={`flex h-9 w-9 items-center justify-center rounded-full text-[21px] leading-none transition-transform hover:scale-125 ${
                    escolhida ? "bg-brand-100" : ""
                  }`}
                  aria-label={`Reagir com ${emoji}`}
                >
                  {emoji}
                </button>
              );
            })}
            <button
              type="button"
              role="menuitem"
              onClick={() => setSeletorAberto(true)}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-ink-50 text-ink-500 hover:bg-ink-100"
              aria-label="Mais emojis"
            >
              <Plus size={16} aria-hidden="true" />
            </button>
          </div>
        )}
        {seletorAberto && (
          <SeletorEmoji
            aberto
            onEscolher={reagir}
            onFechar={() => setSeletorAberto(false)}
            className={`absolute bottom-full mb-14 ${minha ? "right-0" : "left-0"}`}
          />
        )}

        <div
          className={
            soEmoji
              ? "relative px-1"
              : `mx-balao ${estiloBalao} ${fimBalao} ${imagem ? "p-1.5" : "px-3.5 pb-2 pt-2"} ${
                  m.estadoEnvio === "falhou" ? "ring-2 ring-accent-300" : ""
                } ${m.estadoEnvio === "enviando" ? "opacity-80" : ""}`
          }
        >
          {/* Menu da mensagem (seta no canto, aparece ao passar o mouse) */}
          {podeAgir && (
            <button
              type="button"
              onClick={() => {
                setMenu((v) => !v);
                setBarraReacoes(false);
              }}
              aria-haspopup="menu"
              aria-expanded={menu}
              aria-label="Opções da mensagem"
              className={`absolute right-1.5 top-1.5 z-10 hidden h-6 w-6 items-center justify-center rounded-lg opacity-0 transition-opacity focus-visible:opacity-100 group-hover/linha:opacity-100 md:flex ${
                imagem && !texto ? "bg-black/35 text-white" : claro ? "bg-white/20 text-white hover:bg-white/30" : "bg-ink-50 text-ink-500 hover:bg-ink-100"
              } ${menu ? "opacity-100" : ""}`}
            >
              <ChevronDown size={16} aria-hidden="true" />
            </button>
          )}
          {menu && (
            <MenuMensagem
              paraCima={menuParaCima}
              minha={minha}
              podeResponder={podeInteragir}
              podeReagir={podeInteragir}
              podeCopiar={!!texto}
              podeEditar={editavel}
              podeApagar={apagavel}
              onResponder={() => {
                setMenu(false);
                onResponder(m);
              }}
              onReagir={() => {
                setMenu(false);
                setBarraReacoes(true);
              }}
              onCopiar={copiar}
              onInfo={() => {
                setMenu(false);
                onInfo(m);
              }}
              onEditar={() => {
                setMenu(false);
                onEditar(m);
              }}
              onApagar={apagar}
            />
          )}

          {m.excluida ? (
            <p className="flex items-center gap-1.5 pr-1 text-[13.5px] italic text-ink-400">
              <Ban size={14} aria-hidden="true" /> {minha ? "Você apagou esta mensagem" : "Esta mensagem foi apagada"}
              <span className="ml-2 not-italic">{meta(false)}</span>
            </p>
          ) : (
            <>
              {m.resposta && (
                <Citacao resposta={m.resposta} nomeOutro={participante.nomeUsuario} noBalaoMeu={minha} onIrPara={onIrPara} />
              )}

              {imagem && (
                <button
                  type="button"
                  onClick={() => onVerImagem(imagem)}
                  className="relative block overflow-hidden rounded-[15px]"
                  aria-label="Ver foto em tamanho maior"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={imagem} alt={texto ? `Foto: ${texto}` : "Foto enviada na conversa"} className="max-h-80 w-full min-w-[12rem] max-w-[20rem] object-cover" />
                  {m.estadoEnvio === "enviando" && (
                    <span className="absolute inset-0 flex items-center justify-center bg-black/25">
                      <span className="h-9 w-9 animate-spin rounded-full border-[3px] border-white/40 border-t-white" />
                    </span>
                  )}
                  {!texto && (
                    <span className="absolute bottom-0 right-0 rounded-tl-lg bg-gradient-to-t from-black/55 to-black/0 px-2 pb-1 pt-3">{meta(true)}</span>
                  )}
                </button>
              )}

              {texto &&
                (soEmoji ? (
                  <p className="text-[44px] leading-[1.15]" aria-label={texto}>
                    {texto}
                  </p>
                ) : (
                  <p
                    className={`whitespace-pre-wrap break-words text-[14.5px] leading-[1.45] ${claro ? "text-white" : "text-ink-900"} ${
                      imagem ? "px-2 pb-0.5 pt-1.5" : "pr-5"
                    }`}
                  >
                    <TextoMensagem texto={texto} termo={termoBusca} claro={claro} />
                    {/* Espaço para a hora e os tiques, que ficam no canto do balão */}
                    <span className={`inline-block ${larguraEspaco}`} aria-hidden="true" />
                  </p>
                ))}

              {(texto || !imagem) && (
                <span
                  className={
                    soEmoji
                      ? `mt-0.5 flex ${minha ? "justify-end" : "justify-start"}`
                      : `absolute bottom-2 ${imagem ? "right-3" : "right-3"}`
                  }
                >
                  {soEmoji ? <span className="rounded-full bg-white/85 px-1.5 py-0.5 shadow-sm">{meta(false)}</span> : meta(claro)}
                </span>
              )}
            </>
          )}

          {reacoes.length > 0 && (
            <div className={`absolute -bottom-4 z-[5] flex ${minha ? "right-2" : "left-2"}`}>
              <button
                type="button"
                onClick={() => {
                  const minhaReacao = m.reacoes?.find((r) => r.minha);
                  if (minhaReacao && podeInteragir) reagir(minhaReacao.emoji);
                }}
                title={
                  reacoes
                    .map((r) => `${r.emoji} ${r.minha ? (r.quantidade > 1 ? "você e mais 1" : "você") : primeiroNome(participante.nomeUsuario)}`)
                    .join(" · ") + (m.reacoes?.some((r) => r.minha) ? ". Clique para remover a sua" : "")
                }
                className="flex items-center gap-0.5 rounded-full border border-brand-100 bg-white px-1.5 py-0.5 text-[14px] leading-none shadow-[0_4px_10px_-6px_rgba(86,19,190,0.5)] transition-transform hover:scale-105"
              >
                {reacoes.map((r) => (
                  <span key={r.emoji}>{r.emoji}</span>
                ))}
                {(m.reacoes?.length ?? 0) > 1 && <span className="ml-0.5 text-[11.5px] font-semibold text-ink-500">{m.reacoes!.length}</span>}
                <span className="sr-only"> reações</span>
              </button>
            </div>
          )}
        </div>

        {m.estadoEnvio === "falhou" && m.chaveCliente && (
          <div className="mt-1.5 flex flex-wrap items-center justify-end gap-2 rounded-xl border border-accent-100 bg-white px-2.5 py-1.5 text-[12px] shadow-sm" role="alert">
            <span className="text-accent-700">Não enviada: {m.erroEnvio}</span>
            <button
              type="button"
              onClick={() => onReenviar(m.chaveCliente!)}
              className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline"
            >
              <RotateCw size={12} aria-hidden="true" /> Tentar de novo
            </button>
            <button type="button" onClick={() => onDescartar(m.chaveCliente!)} className="font-semibold text-ink-500 hover:underline">
              Descartar
            </button>
          </div>
        )}
      </div>

      {podeAgir && podeInteragir && !minha && (
        <BotaoReagir aberto={barraReacoes} onAbrir={() => setBarraReacoes((v) => !v)} />
      )}
    </div>
  );
}

export default memo(BolhaMensagem);

function BotaoReagir({ aberto, onAbrir }: { aberto: boolean; onAbrir: () => void }) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.stopPropagation()}
      onClick={onAbrir}
      aria-label="Reagir à mensagem"
      aria-expanded={aberto}
      className={`mb-1 hidden h-8 w-8 shrink-0 items-center justify-center self-center rounded-xl border border-ink-100 bg-white text-ink-500 shadow-sm transition-opacity hover:border-brand-200 hover:text-brand-700 md:flex ${
        aberto ? "opacity-100" : "opacity-0 focus-visible:opacity-100 group-hover/linha:opacity-100"
      }`}
    >
      <SmilePlus size={16} aria-hidden="true" />
    </button>
  );
}

function Citacao({
  resposta: r,
  nomeOutro,
  noBalaoMeu,
  onIrPara,
}: {
  resposta: RespostaMensagem;
  nomeOutro: string;
  noBalaoMeu: boolean;
  onIrPara: (id: number) => void;
}) {
  // Dentro do meu balão (roxo) a citação fica em vidro claro; no balão branco, em lilás.
  const cor = noBalaoMeu ? (r.minha ? "bg-white" : "bg-spark") : r.minha ? "bg-brand-500" : "bg-accent-500";
  const corNome = noBalaoMeu ? "text-white" : r.minha ? "text-brand-700" : "text-accent-600";
  const corTexto = r.excluida ? (noBalaoMeu ? "italic text-white/60" : "italic text-ink-400") : noBalaoMeu ? "text-white/80" : "text-ink-600";
  const resumo = r.excluida
    ? "Mensagem apagada"
    : r.temImagem && !r.conteudo
      ? "📷 Foto"
      : `${r.temImagem ? "📷 " : ""}${r.conteudo ?? ""}`;
  return (
    <button
      type="button"
      onClick={() => onIrPara(r.idMensagem)}
      className={`mb-1.5 flex w-full min-w-[10rem] overflow-hidden rounded-xl text-left transition-colors ${
        noBalaoMeu ? "bg-white/15 hover:bg-white/25" : "bg-brand-50 hover:bg-brand-100"
      }`}
      aria-label={`Ir para a mensagem respondida: ${resumo}`}
    >
      <span className={`w-1 shrink-0 ${cor}`} aria-hidden="true" />
      <span className="min-w-0 px-2 py-1.5">
        <span className={`block text-[12.5px] font-bold ${corNome}`}>{r.minha ? "Você" : nomeOutro}</span>
        <span className={`line-clamp-2 text-[12.5px] leading-snug ${corTexto}`}>{resumo}</span>
      </span>
    </button>
  );
}

function MenuMensagem({
  paraCima,
  minha,
  podeResponder,
  podeReagir,
  podeCopiar,
  podeEditar: editar,
  podeApagar,
  onResponder,
  onReagir,
  onCopiar,
  onInfo,
  onEditar,
  onApagar,
}: {
  paraCima: boolean;
  minha: boolean;
  podeResponder: boolean;
  podeReagir: boolean;
  podeCopiar: boolean;
  podeEditar: boolean;
  podeApagar: boolean;
  onResponder: () => void;
  onReagir: () => void;
  onCopiar: () => void;
  onInfo: () => void;
  onEditar: () => void;
  onApagar: () => void;
}) {
  const item = "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13.5px] font-medium text-ink-700 hover:bg-brand-50 hover:text-brand-800";
  return (
    <div
      role="menu"
      className={`mx-surgir absolute z-30 min-w-[11.5rem] overflow-hidden rounded-2xl border border-ink-100 bg-white p-1.5 shadow-popover ${
        paraCima ? "bottom-8" : "top-8"
      } ${minha ? "right-0" : "left-0"}`}
    >
      {podeResponder && (
        <button type="button" role="menuitem" onClick={onResponder} className={item}>
          <Reply size={15} aria-hidden="true" /> Responder
        </button>
      )}
      {podeReagir && (
        <button type="button" role="menuitem" onClick={onReagir} className={item}>
          <SmilePlus size={15} aria-hidden="true" /> Reagir
        </button>
      )}
      {podeCopiar && (
        <button type="button" role="menuitem" onClick={onCopiar} className={item}>
          <Copy size={15} aria-hidden="true" /> Copiar
        </button>
      )}
      {minha && (
        <button type="button" role="menuitem" onClick={onInfo} className={item}>
          <Info size={15} aria-hidden="true" /> Dados da mensagem
        </button>
      )}
      {editar && (
        <button type="button" role="menuitem" onClick={onEditar} className={item}>
          <PenLine size={15} aria-hidden="true" /> Editar
        </button>
      )}
      {podeApagar && (
        <button type="button" role="menuitem" onClick={onApagar} className={`${item} !text-red-600 hover:!bg-red-50`}>
          <Trash2 size={15} aria-hidden="true" /> Apagar para todos
        </button>
      )}
    </div>
  );
}
