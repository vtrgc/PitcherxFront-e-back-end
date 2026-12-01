"use client";

import { useState } from "react";
import { Send, Loader2 } from "lucide-react";
import { criarComentario } from "../services/comentario.service";
import { mensagemErro } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import Avatar from "./ui/Avatar";
import { cls } from "./ui/estilos";
import { useFeedback } from "./ui/FeedbackProvider";

interface Props {
  postagemId: number;
  usuarioId: number;
  atualizarComentarios: () => void;
}

const LIMITE_COMENTARIO = 1000;

export default function CriarComentario({ postagemId, usuarioId, atualizarComentarios }: Props) {
  const { usuario } = useAuth();
  const { notificar } = useFeedback();
  const [textoComentario, setTextoComentario] = useState("");
  const [loading, setLoading] = useState(false);
  const campoId = `novo-comentario-${postagemId}`;
  const quaseNoLimite = textoComentario.length > LIMITE_COMENTARIO * 0.9;

  async function publicar() {
    if (!textoComentario.trim() || loading) return;

    setLoading(true);
    try {
      await criarComentario({
        textoComentario: textoComentario.trim(),
        postagemId,
        usuarioId,
      });
      setTextoComentario("");
      atualizarComentarios();
    } catch (error) {
      notificar(mensagemErro(error, "Não foi possível publicar o comentário."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      className="flex items-start gap-3 rounded-2xl border border-ink-100 bg-white p-3 sm:p-4"
      onSubmit={(e) => {
        e.preventDefault();
        publicar();
      }}
    >
      <Avatar url={usuario?.urlImagemUsuario} nome={usuario?.nomeUsuario} tamanho={36} className="mt-1 shrink-0 rounded-full object-cover" />

      <div className="min-w-0 flex-1">
        <div className="relative">
          <label htmlFor={campoId} className="sr-only">
            Escreva um comentário
          </label>
          <textarea
            id={campoId}
            value={textoComentario}
            maxLength={LIMITE_COMENTARIO}
            onChange={(e) => setTextoComentario(e.target.value)}
            placeholder="Escreva um comentário..."
            rows={2}
            disabled={loading}
            className={`${cls.campo} min-h-[76px] resize-y py-2.5 pb-7 text-[0.9375rem] leading-relaxed`}
          />
          <span
            className={`pointer-events-none absolute bottom-2.5 right-3.5 text-[11px] tabular-nums ${quaseNoLimite ? "font-semibold text-amber-600" : "text-ink-400"}`}
            aria-live="polite"
          >
            {textoComentario.length}/{LIMITE_COMENTARIO}
          </span>
        </div>

        <div className="mt-2.5 flex justify-end">
          <button
            type="submit"
            disabled={loading || !textoComentario.trim()}
            className={`${cls.btnPrimario} !px-4 !py-[0.55rem] !text-[13px]`}
          >
            {loading ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Send size={15} aria-hidden="true" />}
            {loading ? "Publicando..." : "Comentar"}
          </button>
        </div>
      </div>
    </form>
  );
}
