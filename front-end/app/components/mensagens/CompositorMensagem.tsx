"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, ImagePlus, Loader2, PenLine, SendHorizontal, Smile, X } from "lucide-react";
import SeletorEmoji from "./SeletorEmoji";
import { TAMANHO_MAXIMO_MENSAGEM } from "../../lib/mensagens";
import { ACCEPT_FOTO } from "../../lib/imagemPerfil";
import { MensagemNaTela } from "../../types/Mensagem";

interface Props {
  nome: string;
  /** Chave do rascunho (cada conversa guarda o que ficou digitado neste navegador). */
  chaveRascunho: string;
  respostaA: MensagemNaTela | null;
  nomeAutorResposta: string;
  editando: MensagemNaTela | null;
  onEnviar: (texto: string) => void;
  onSalvarEdicao: (texto: string) => Promise<boolean>;
  onCancelarResposta: () => void;
  onCancelarEdicao: () => void;
  onEscolherFoto: (arquivo: File) => void;
  onDigitando: () => void;
  /** Seta para cima com o campo vazio: editar a última mensagem minha. */
  onEditarUltima: () => void;
}

function lerRascunho(chave: string): string {
  try {
    return window.localStorage.getItem(chave) ?? "";
  } catch {
    return "";
  }
}

function gravarRascunho(chave: string, texto: string) {
  try {
    if (texto.trim()) window.localStorage.setItem(chave, texto);
    else window.localStorage.removeItem(chave);
  } catch {
    /* sem armazenamento: o rascunho só não é lembrado */
  }
}

export default function CompositorMensagem({
  nome,
  chaveRascunho,
  respostaA,
  nomeAutorResposta,
  editando,
  onEnviar,
  onSalvarEdicao,
  onCancelarResposta,
  onCancelarEdicao,
  onEscolherFoto,
  onDigitando,
  onEditarUltima,
}: Props) {
  const [texto, setTexto] = useState(() => (typeof window === "undefined" ? "" : lerRascunho(chaveRascunho)));
  const [emojiAberto, setEmojiAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const arquivoRef = useRef<HTMLInputElement>(null);
  const restante = TAMANHO_MAXIMO_MENSAGEM - texto.length;
  const vazio = texto.trim().length === 0;

  // Altura automática do campo (até ~6 linhas).
  useLayoutEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 150)}px`;
  }, [texto]);

  // Guarda o rascunho (exceto durante uma edição, que não é rascunho).
  useEffect(() => {
    if (!editando) gravarRascunho(chaveRascunho, texto);
  }, [texto, chaveRascunho, editando]);

  // Começou a editar: o texto da mensagem vai para o campo; ao terminar, o rascunho volta.
  // (Ajuste de estado durante a renderização quando a prop muda, sem efeito em cascata.)
  const editandoId = editando?.idMensagem ?? null;
  const [edicaoAtual, setEdicaoAtual] = useState<number | null>(null);
  const [rascunhoGuardado, setRascunhoGuardado] = useState("");
  if (editandoId !== edicaoAtual) {
    setEdicaoAtual(editandoId);
    if (editandoId !== null) {
      if (edicaoAtual === null) setRascunhoGuardado(texto);
      setTexto(editando?.conteudo ?? "");
    } else {
      setTexto(rascunhoGuardado);
    }
  }
  useEffect(() => {
    if (editandoId === null) return;
    window.requestAnimationFrame(() => {
      const el = areaRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });
  }, [editandoId]);

  // Responder: o foco vai para o campo.
  const respostaId = respostaA?.idMensagem ?? null;
  useEffect(() => {
    if (respostaId !== null) areaRef.current?.focus();
  }, [respostaId]);

  async function enviar() {
    if (editando) {
      const novo = texto.trim();
      if ((!novo && !editando.urlImagem) || salvando) return;
      if (novo === (editando.conteudo ?? "").trim()) {
        onCancelarEdicao();
        return;
      }
      setSalvando(true);
      const ok = await onSalvarEdicao(novo);
      setSalvando(false);
      if (ok) onCancelarEdicao();
      return;
    }
    if (vazio) return;
    onEnviar(texto);
    setTexto("");
    gravarRascunho(chaveRascunho, "");
    areaRef.current?.focus();
  }

  function inserirEmoji(emoji: string) {
    const el = areaRef.current;
    const inicio = el?.selectionStart ?? texto.length;
    const fim = el?.selectionEnd ?? texto.length;
    const novo = (texto.slice(0, inicio) + emoji + texto.slice(fim)).slice(0, TAMANHO_MAXIMO_MENSAGEM);
    setTexto(novo);
    window.requestAnimationFrame(() => {
      el?.focus();
      const pos = inicio + emoji.length;
      el?.setSelectionRange(pos, pos);
    });
  }

  const barra = editando ? (
    <div className="mb-2 flex items-center gap-3 rounded-2xl border border-brand-100 bg-brand-50 px-3 py-2">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-white">
        <PenLine size={15} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[12.5px] font-bold text-brand-700">Editando mensagem</p>
        <p className="truncate text-[12.5px] text-ink-500">{editando.conteudo || "Foto"}</p>
      </div>
      <button type="button" onClick={onCancelarEdicao} className="rounded-lg p-1.5 text-ink-500 hover:bg-white" aria-label="Cancelar edição">
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  ) : respostaA ? (
    <div className="mb-2 flex items-center gap-3 rounded-2xl border border-ink-100 bg-ink-25 px-3 py-2">
      <span className={`h-9 w-1 shrink-0 rounded-full ${respostaA.minha ? "bg-brand-500" : "bg-accent-500"}`} aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className={`text-[12.5px] font-bold ${respostaA.minha ? "text-brand-700" : "text-accent-600"}`}>
          Respondendo a {respostaA.minha ? "você" : nomeAutorResposta}
        </p>
        <p className="truncate text-[12.5px] text-ink-500">
          {respostaA.urlImagem || respostaA.previaLocal ? "📷 " : ""}
          {respostaA.conteudo || (respostaA.urlImagem || respostaA.previaLocal ? "Foto" : "")}
        </p>
      </div>
      <button type="button" onClick={onCancelarResposta} className="rounded-lg p-1.5 text-ink-500 hover:bg-white" aria-label="Cancelar resposta">
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  ) : null;

  return (
    <form
      className="relative border-t border-ink-100 bg-white px-2.5 py-2.5 sm:px-4 sm:py-3"
      onSubmit={(e) => {
        e.preventDefault();
        enviar();
      }}
    >
      {emojiAberto && (
        <SeletorEmoji aberto onEscolher={inserirEmoji} onFechar={() => setEmojiAberto(false)} className="absolute bottom-full left-2 mb-2 sm:left-4" />
      )}
      <input
        ref={arquivoRef}
        type="file"
        accept={ACCEPT_FOTO}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onEscolherFoto(f);
          e.target.value = "";
        }}
      />

      {barra}
      <div className="flex items-end gap-1.5">
        <div className="flex min-w-0 flex-1 items-end gap-0.5 rounded-2xl border border-ink-100 bg-ink-25 px-1.5 py-1 transition-[border-color,box-shadow,background-color] focus-within:border-brand-300 focus-within:bg-white focus-within:shadow-[0_0_0_4px_rgba(124,60,245,0.1)]">
          <button
            type="button"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={() => setEmojiAberto((v) => !v)}
            className="mb-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-ink-500 transition-colors hover:bg-brand-50 hover:text-brand-700"
            aria-label="Emojis"
            aria-expanded={emojiAberto}
          >
            <Smile size={21} aria-hidden="true" />
          </button>
          {!editando && (
            <button
              type="button"
              onClick={() => arquivoRef.current?.click()}
              className="mb-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-ink-500 transition-colors hover:bg-brand-50 hover:text-brand-700"
              aria-label="Enviar foto"
              title="Enviar foto"
            >
              <ImagePlus size={20} aria-hidden="true" />
            </button>
          )}
          <label htmlFor="campo-mensagem" className="sr-only">
            {editando ? "Editar mensagem" : `Mensagem para ${nome}`}
          </label>
          <textarea
            ref={areaRef}
            id="campo-mensagem"
            value={texto}
            onChange={(e) => {
              setTexto(e.target.value.slice(0, TAMANHO_MAXIMO_MENSAGEM));
              if (!editando && e.target.value.trim()) onDigitando();
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                enviar();
              } else if (e.key === "Escape") {
                if (editando) onCancelarEdicao();
                else if (respostaA) onCancelarResposta();
              } else if (e.key === "ArrowUp" && !texto && !editando) {
                e.preventDefault();
                onEditarUltima();
              }
            }}
            onPaste={(e) => {
              // Colar uma imagem (print da tela, por exemplo) abre a prévia de envio.
              const arquivo = [...e.clipboardData.files].find((f) => f.type.startsWith("image/"));
              if (arquivo && !editando) {
                e.preventDefault();
                onEscolherFoto(arquivo);
              }
            }}
            rows={1}
            placeholder={editando ? "Edite a mensagem" : `Escreva para ${nome.split(" ")[0]}…`}
            className="mx-rolagem max-h-[150px] min-h-[2.5rem] flex-1 resize-none bg-transparent px-1.5 py-2 text-[15px] leading-6 text-ink-900 outline-none placeholder:text-ink-400"
          />
        </div>
        <button
          type="submit"
          disabled={(vazio && !editando) || salvando}
          className="mb-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-gradient text-white shadow-glow-lg transition-all hover:-translate-y-px active:scale-95 disabled:translate-y-0 disabled:bg-none disabled:bg-ink-200 disabled:text-ink-400 disabled:shadow-none"
          aria-label={editando ? "Salvar edição" : "Enviar mensagem"}
        >
          {salvando ? (
            <Loader2 size={19} className="animate-spin" aria-hidden="true" />
          ) : editando ? (
            <Check size={20} aria-hidden="true" />
          ) : (
            <SendHorizontal size={19} aria-hidden="true" />
          )}
        </button>
      </div>
      {restante < 200 && (
        <p className={`mt-1 px-3 text-right text-[11px] ${restante < 50 ? "text-red-600" : "text-ink-400"}`}>{restante} caracteres restantes</p>
      )}
    </form>
  );
}
