"use client";

import { useState } from "react";
import Link from "next/link";
import { Send, Loader2, ImagePlus, Film } from "lucide-react";
import { criarPostagem, substituirImagensPostagem, substituirVideosPostagem } from "../services/postagem.service";
import SeletorVideos from "./SeletorVideos";
import { useAuth } from "../context/AuthContext";
import { ApiError, mensagemErro } from "../lib/api";
import { dataPostagemHoje } from "../lib/date";
import { LIMITES } from "../lib/limites";
import Avatar from "./ui/Avatar";
import Alerta from "./ui/Alerta";
import { cls } from "./ui/estilos";
import SeletorImagens from "./SeletorImagens";
import { useFeedback } from "./ui/FeedbackProvider";
import ModalTermosPostagem from "./ModalTermosPostagem";
import { situacaoAceiteTermosPostagem } from "../services/termoPostagem.service";

interface Props {
  atualizarFeed: () => void;
}

// titulo_postagem é VARCHAR(80) no banco: acima disso o servidor responde 500.
const LIMITE_TITULO = LIMITES.tituloPostagem;
const LIMITE_TEXTO = 2000;

/**
 * Criação de postagem: POST /postagem (JSON) e, se houver mídia, PUT /postagem/{id}/imagens e
 * PUT /postagem/{id}/videos (multipart) logo em seguida — o backend recebe a mídia em endpoints separados.
 */
export default function CriarPost({ atualizarFeed }: Props) {
  const { usuario } = useAuth();
  const { notificar } = useFeedback();

  const [titulo, setTitulo] = useState("");
  const [texto, setTexto] = useState("");
  const [imagens, setImagens] = useState<File[]>([]);
  const [mostrarImagens, setMostrarImagens] = useState(false);
  const [videos, setVideos] = useState<File[]>([]);
  const [mostrarVideos, setMostrarVideos] = useState(false);
  const [erro, setErro] = useState("");
  const [loading, setLoading] = useState(false);
  // Termos de postagem do ADM: aceitos uma vez, antes da primeira publicação.
  const [termosAceitos, setTermosAceitos] = useState(false);
  const [mostrarTermos, setMostrarTermos] = useState(false);

  async function publicar() {
    if (!titulo.trim() || !texto.trim()) {
      setErro("Preencha o título e o texto da publicação.");
      return;
    }
    if (!usuario) return;

    setErro("");
    setLoading(true);

    if (!termosAceitos) {
      try {
        const situacao = await situacaoAceiteTermosPostagem();
        if (situacao?.aceiteNecessario) {
          setLoading(false);
          setMostrarTermos(true);
          return;
        }
        setTermosAceitos(true);
      } catch {
        /* sem a situação, segue: o servidor recusa a publicação se faltar o aceite */
      }
    }

    try {
      const criada = await criarPostagem({
        tituloPostagem: titulo.trim(),
        textoPostagem: texto.trim(),
        dataPostagem: dataPostagemHoje(),
        usuarioId: usuario.idUsuario,
      });

      let falhaImagens = "";
      if (imagens.length > 0 && criada?.idPostagem) {
        try {
          await substituirImagensPostagem(criada.idPostagem, imagens);
        } catch (error) {
          falhaImagens = mensagemErro(error, "Não foi possível enviar as imagens.");
        }
      }

      let falhaVideos = "";
      if (videos.length > 0 && criada?.idPostagem) {
        try {
          await substituirVideosPostagem(criada.idPostagem, videos);
        } catch (error) {
          falhaVideos = mensagemErro(error, "Não foi possível enviar os vídeos.");
        }
      }

      setTitulo("");
      setTexto("");
      setImagens([]);
      setMostrarImagens(false);
      setVideos([]);
      setMostrarVideos(false);
      if (falhaImagens) notificar(`Publicação criada, mas as imagens não foram salvas: ${falhaImagens} Você pode adicioná-las editando a publicação.`, "erro");
      else if (falhaVideos) notificar(`Publicação criada, mas os vídeos não foram salvos: ${falhaVideos} Você pode adicioná-los editando a publicação.`, "erro");
      else notificar("Publicação criada.", "sucesso");
      atualizarFeed();
    } catch (error) {
      if (error instanceof ApiError && error.status === 403 && /termos de postagem/i.test(error.message)) {
        setTermosAceitos(false);
        setMostrarTermos(true);
      } else {
        setErro(mensagemErro(error, "Não foi possível publicar."));
      }
    } finally {
      setLoading(false);
    }
  }


  const campo = cls.campo;
  const pilula = (ativa: boolean) =>
    `inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[13px] font-semibold transition-colors disabled:opacity-55 ${
      ativa ? "border-brand-200 bg-brand-50 text-brand-700" : "border-ink-100 bg-white text-ink-600 hover:border-brand-200 hover:bg-brand-50 hover:text-brand-700"
    }`;
  const quaseNoLimite = texto.length > LIMITE_TEXTO * 0.9;

  return (
    <section
      id="criar-post"
      aria-labelledby="criar-post-titulo"
      className="scroll-mt-6 overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-[0_10px_30px_-24px_rgba(86,19,190,0.45)]"
    >
      <div className="flex items-center gap-3 border-b border-ink-100 bg-gradient-to-r from-brand-50/80 via-white to-white px-5 py-4">
        <Avatar url={usuario?.urlImagemUsuario} nome={usuario?.nomeUsuario} tamanho={44} />
        <div className="min-w-0">
          <h2 id="criar-post-titulo" className="font-display truncate text-[15px] font-bold text-ink-900">
            {usuario?.nomeUsuario || "Compartilhe uma ideia"}
          </h2>
          <p className="text-[0.8125rem] text-ink-500">O que você está construindo hoje?</p>
        </div>
      </div>

      <form
        noValidate
        className="space-y-3 px-5 pb-4 pt-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!loading) publicar();
        }}
      >
        {erro && <Alerta>{erro}</Alerta>}

        <div>
          <label htmlFor="post-titulo" className="sr-only">
            Título da publicação
          </label>
          <input
            id="post-titulo"
            value={titulo}
            maxLength={LIMITE_TITULO}
            onChange={(e) => setTitulo(e.target.value)}
            placeholder="Título da publicação"
            disabled={loading}
            className={`${campo} py-3 text-[16px] font-bold placeholder:font-semibold`}
          />
        </div>

        <div className="relative">
          <label htmlFor="post-texto" className="sr-only">
            Texto da publicação
          </label>
          <textarea
            id="post-texto"
            value={texto}
            maxLength={LIMITE_TEXTO}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Sobre o que você quer falar?"
            rows={4}
            disabled={loading}
            className={`${campo} min-h-[120px] resize-y py-3 pb-8 text-[0.9375rem] leading-relaxed`}
          />
          <span
            className={`pointer-events-none absolute bottom-3 right-4 text-[11.5px] tabular-nums ${quaseNoLimite ? "font-semibold text-amber-600" : "text-ink-400"}`}
            aria-live="polite"
          >
            {texto.length}/{LIMITE_TEXTO}
          </span>
        </div>

        {mostrarImagens && (
          <div className="rounded-xl border border-dashed border-brand-200 bg-brand-50/40 p-3">
            <SeletorImagens arquivos={imagens} onChange={setImagens} desabilitado={loading} />
          </div>
        )}
        {mostrarVideos && (
          <div className="rounded-xl border border-dashed border-brand-200 bg-brand-50/40 p-3">
            <SeletorVideos arquivos={videos} onChange={setVideos} desabilitado={loading} />
          </div>
        )}

        <div className="-mx-5 flex flex-wrap items-center justify-between gap-3 border-t border-ink-100 px-5 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMostrarImagens((v) => !v)}
              aria-expanded={mostrarImagens}
              disabled={loading}
              className={pilula(mostrarImagens || imagens.length > 0)}
            >
              <ImagePlus size={15} aria-hidden="true" />
              Imagens{imagens.length > 0 ? ` (${imagens.length})` : ""}
            </button>
            <button
              type="button"
              onClick={() => setMostrarVideos((v) => !v)}
              aria-expanded={mostrarVideos}
              disabled={loading}
              className={pilula(mostrarVideos || videos.length > 0)}
            >
              <Film size={15} aria-hidden="true" />
              Vídeos{videos.length > 0 ? ` (${videos.length})` : ""}
            </button>
            <Link href="/termos" className="hidden px-1 text-[12px] text-ink-400 underline-offset-2 hover:text-brand-700 hover:underline sm:inline">
              Termos de publicação
            </Link>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex min-w-[140px] cursor-pointer items-center justify-center gap-[0.45rem] whitespace-nowrap rounded-[0.625rem] bg-brand-600 px-[1.15rem] py-[0.65rem] text-[13px] font-semibold leading-none text-white transition-all hover:bg-brand-700 hover:shadow-[0_4px_12px_-2px_rgba(107,33,224,0.45)] active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-55"
          >
            {loading ? (
              <>
                <Loader2 size={15} className="animate-spin" aria-hidden="true" />
                Publicando...
              </>
            ) : (
              <>
                <Send size={15} aria-hidden="true" />
                Publicar
              </>
            )}
          </button>
        </div>
      </form>

      {mostrarTermos && (
      <ModalTermosPostagem
        onCancelar={() => setMostrarTermos(false)}
        onAceito={() => {
          setTermosAceitos(true);
          setMostrarTermos(false);
          notificar("Termos de postagem aceitos.", "sucesso");
          publicar();
        }}
      />
      )}
    </section>
  );
}
