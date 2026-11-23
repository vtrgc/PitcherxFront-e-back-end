"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarDays, ChevronDown, ExternalLink, FileText, ImageOff, Images, MessageSquare, RefreshCw, ThumbsUp, Trash2 } from "lucide-react";
import GaleriaImagens from "../../components/GaleriaImagens";
import { imagensDaGaleria } from "../../lib/galeria";

import EmptyState from "../../components/EmptyState";
import Paginacao from "../../components/ui/Paginacao";
import { usePaginacao } from "../../hook/usePaginacao";
import { useRequireAdmin } from "../../hook/useRequireAdmin";
import { mensagemErro } from "../../lib/api";
import Avatar from "../../components/ui/Avatar";
import Alerta from "../../components/ui/Alerta";
import CabecalhoPagina, { estiloCabecalho } from "../../components/ui/CabecalhoPagina";
import CampoBusca from "../../components/ui/CampoBusca";
import { cls } from "../../components/ui/estilos";
import { formatarData } from "../../lib/date";
import { resolverUrlImagem } from "../../lib/image";
import { useFeedback } from "../../components/ui/FeedbackProvider";
import { buscarContagemCurtidas, TIPO_CONTEUDO } from "../../services/curtida.service";
import { Post } from "../../types/Post";
import { Usuario } from "../../types/Usuario";
import { Comentario } from "../../types/Comentario";
import { listarPostagens, excluirPostagemComComentarios, removerImagensPostagem } from "../../services/postagem.service";
import { listarUsuarios } from "../../services/usuario.service";
import { listarComentarios, excluirComentarioComRespostas } from "../../services/comentario.service";

/** Capa da postagem; se não houver imagem (ou o arquivo não carregar), mostra o ícone de postagem. */
function Miniatura({ url }: { url: string | null }) {
  const [falhou, setFalhou] = useState(false);
  if (!url || falhou) {
    return (
      <span className="flex h-full w-full items-center justify-center text-brand-400">
        <FileText size={26} aria-hidden="true" />
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt="" className="h-full w-full object-cover" onError={() => setFalhou(true)} />;
}

export default function AdminPostagensPage() {
  const { pronto } = useRequireAdmin();

  const [postagens, setPostagens] = useState<Post[]>([]);
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [comentarios, setComentarios] = useState<Comentario[]>([]);
  const [loading, setLoading] = useState(true);
  const [erroCarregamento, setErroCarregamento] = useState("");

  const [busca, setBusca] = useState("");
  const [processandoId, setProcessandoId] = useState<number | null>(null);
  const [expandidoId, setExpandidoId] = useState<number | null>(null);
  const [curtidas, setCurtidas] = useState<Record<number, number | "carregando" | "erro">>({});
  const { notificar, confirmar } = useFeedback();

  async function carregar() {
    setLoading(true);
    setErroCarregamento("");
    try {
      const [listaPostagens, listaUsuarios, listaComentarios] = await Promise.all([
        listarPostagens(),
        listarUsuarios().catch(() => []),
        listarComentarios().catch(() => []),
      ]);
      setPostagens(listaPostagens);
      setUsuarios(listaUsuarios);
      setComentarios(listaComentarios);
    } catch (error) {
      setErroCarregamento(mensagemErro(error, "Não foi possível carregar as postagens."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (pronto) carregar();

  }, [pronto]);

  const mapaUsuarios = useMemo(() => new Map(usuarios.map((u) => [u.idUsuario, u])), [usuarios]);

  const comentariosPorPostagem = useMemo(() => {
    const mapa = new Map<number, Comentario[]>();
    comentarios.forEach((c) => {
      const lista = mapa.get(c.postagemId) ?? [];
      lista.push(c);
      mapa.set(c.postagemId, lista);
    });
    return mapa;
  }, [comentarios]);

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return postagens
      .filter((p) => {
        if (!termo) return true;
        const autor = mapaUsuarios.get(p.usuarioId)?.nomeUsuario ?? "";
        return (
          p.tituloPostagem.toLowerCase().includes(termo) ||
          p.textoPostagem.toLowerCase().includes(termo) ||
          autor.toLowerCase().includes(termo)
        );
      })
      .sort((a, b) => b.idPostagem - a.idPostagem);
  }, [postagens, busca, mapaUsuarios]);
  const paginacao = usePaginacao(filtrados, { chaveReinicio: busca });

  async function excluir(id: number, titulo: string) {
    if (!(await confirmar(`Excluir permanentemente a postagem "${titulo}"? Os comentários dela também serão removidos.`, { titulo: "Excluir postagem", perigo: true }))) return;
    setProcessandoId(id);
    try {
      await excluirPostagemComComentarios(id);
      setPostagens((atual) => atual.filter((p) => p.idPostagem !== id));
    } catch (error) {
      notificar(mensagemErro(error, "Não foi possível excluir esta postagem."));
    } finally {
      setProcessandoId(null);
    }
  }

  /** DELETE /postagem/{id}/imagens — permitido a ADMIN (moderação de imagens). */
  async function removerImagens(post: Post) {
    if (!(await confirmar(`Remover as imagens da postagem "${post.tituloPostagem}"?`, { titulo: "Remover imagens", confirmarLabel: "Remover", perigo: true }))) return;
    setProcessandoId(post.idPostagem);
    try {
      await removerImagensPostagem(post.idPostagem);
      setPostagens((atual) => atual.map((p) => (p.idPostagem === post.idPostagem ? { ...p, imagens: [], urlImagemPostagem: null } : p)));
      notificar("Imagens removidas.", "sucesso");
    } catch (error) {
      notificar(mensagemErro(error, "Não foi possível remover as imagens."));
    } finally {
      setProcessandoId(null);
    }
  }

  async function excluirComentarioModeracao(idComentario: number) {
    if (!(await confirmar("Excluir este comentário e as respostas dele?", { titulo: "Excluir comentário", perigo: true }))) return;
    try {
      await excluirComentarioComRespostas(idComentario);
      setComentarios((atual) => atual.filter((c) => c.idComentario !== idComentario));
    } catch (error) {
      notificar(mensagemErro(error, "Não foi possível excluir este comentário."));
    }
  }

  async function alternarExpandido(idPostagem: number) {
    const abrindo = expandidoId !== idPostagem;
    setExpandidoId(abrindo ? idPostagem : null);
    if (!abrindo || typeof curtidas[idPostagem] === "number") return;
    setCurtidas((c) => ({ ...c, [idPostagem]: "carregando" }));
    try {
      const total = await buscarContagemCurtidas(TIPO_CONTEUDO.POSTAGEM, idPostagem);
      setCurtidas((c) => ({ ...c, [idPostagem]: total }));
    } catch {
      setCurtidas((c) => ({ ...c, [idPostagem]: "erro" }));
    }
  }


  if (!pronto) {
    return <div className={`${cls.skeleton} h-24 w-full rounded-2xl`} />;
  }

  return (
    <>
      <CabecalhoPagina
        icone={FileText}
        rotulo="Administração"
        titulo="Postagens"
        descricao="Visualização e moderação. A criação continua sendo feita pelos próprios usuários no Feed."
        selos={
          <>
            <span className={estiloCabecalho.selo}>
              <FileText size={13} aria-hidden="true" />
              {postagens.length} postage{postagens.length === 1 ? "m" : "ns"}
            </span>
            <span className={estiloCabecalho.selo}>
              <MessageSquare size={13} aria-hidden="true" />
              {comentarios.length} comentário{comentarios.length === 1 ? "" : "s"}
            </span>
          </>
        }
        acoes={
          <button type="button" onClick={carregar} disabled={loading} className={estiloCabecalho.botaoContorno}>
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} aria-hidden="true" /> Atualizar
          </button>
        }
      />

      <CampoBusca valor={busca} onChange={setBusca} placeholder="Buscar por título, texto ou autor" />

      {erroCarregamento && !loading && (
        <Alerta titulo="Erro ao carregar as postagens" onTentarNovamente={carregar}>
          {erroCarregamento}
        </Alerta>
      )}

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className={`${cls.skeleton} h-28 w-full rounded-2xl`} />
          ))}
        </div>
      ) : erroCarregamento ? null : filtrados.length === 0 ? (
        <div className={cls.card}>
          <EmptyState icon={FileText} title="Nenhuma postagem encontrada" description="Ajuste a busca ou aguarde novas postagens serem publicadas." />
        </div>
      ) : (
        <>
          <ul className="space-y-3">
            {paginacao.itens.map((p) => {
              const autor = mapaUsuarios.get(p.usuarioId);
              const comentariosPost = comentariosPorPostagem.get(p.idPostagem) ?? [];
              const curtidasPost = curtidas[p.idPostagem];
              const imagensPost = imagensDaGaleria(p.imagens, p.urlImagemPostagem);
              const capa = resolverUrlImagem(imagensPost[0]);
              const aberto = expandidoId === p.idPostagem;
              const ocupado = processandoId === p.idPostagem;

              return (
                <li
                  key={p.idPostagem}
                  className={`${cls.card} overflow-hidden ${aberto ? "border-brand-200 shadow-[0_10px_24px_-16px_rgba(107,33,224,0.55)]" : "hover:border-brand-100"}`}
                >
                  <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
                    {/* Miniatura */}
                    <div className="relative h-36 w-full shrink-0 overflow-hidden rounded-xl bg-brand-gradient-soft sm:h-24 sm:w-32">
                      <Miniatura url={capa} />
                      {imagensPost.length > 1 && (
                        <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[10.5px] font-semibold text-white">
                          <Images size={11} aria-hidden="true" /> {imagensPost.length}
                        </span>
                      )}
                    </div>

                    {/* Conteúdo */}
                    <div className="min-w-0 flex-1">
                      <h2 className="font-display truncate text-[15.5px] font-bold text-ink-900">{p.tituloPostagem}</h2>
                      <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-ink-600">{p.textoPostagem}</p>
                      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12px] text-ink-500">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-ink-700">
                          <Avatar url={autor?.urlImagemUsuario} nome={autor?.nomeUsuario ?? "Usuário"} tamanho={22} />
                          {autor?.nomeUsuario ?? `Usuário #${p.usuarioId}`}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <CalendarDays size={13} aria-hidden="true" /> {formatarData(p.dataPostagem)}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2 py-0.5 font-semibold text-brand-700">
                          <MessageSquare size={12} aria-hidden="true" /> {comentariosPost.length}
                        </span>
                        {imagensPost.length > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-ink-50 px-2 py-0.5 font-semibold text-ink-600">
                            <Images size={12} aria-hidden="true" /> {imagensPost.length}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Ações */}
                    <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-stretch lg:flex-row lg:items-center">
                      <Link
                        href={`/publicacao/${p.idPostagem}`}
                        className={`${cls.btnContorno} !px-3 !py-2 !text-[13px]`}
                        aria-label={`Abrir a postagem ${p.tituloPostagem}`}
                      >
                        <ExternalLink size={14} aria-hidden="true" /> Abrir
                      </Link>
                      <button
                        type="button"
                        onClick={() => alternarExpandido(p.idPostagem)}
                        aria-expanded={aberto}
                        className={`${cls.btnContorno} !px-3 !py-2 !text-[13px] ${aberto ? "!border-brand-200 !bg-brand-50 !text-brand-700" : ""}`}
                      >
                        <ChevronDown size={14} className={`transition-transform ${aberto ? "rotate-180" : ""}`} aria-hidden="true" />
                        {aberto ? "Fechar" : "Moderar"}
                      </button>
                      <button
                        type="button"
                        onClick={() => excluir(p.idPostagem, p.tituloPostagem)}
                        disabled={ocupado}
                        className={`${cls.btnPerigo} !px-3 !py-2 !text-[13px]`}
                        aria-label={`Excluir postagem ${p.tituloPostagem}`}
                      >
                        <Trash2 size={14} aria-hidden="true" /> Excluir
                      </button>
                    </div>
                  </div>

                  {aberto && (
                    <div className="grid gap-5 border-t border-ink-100 bg-ink-25 p-4 sm:p-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                      {/* Imagens */}
                      <section aria-label="Imagens da postagem">
                        <div className="mb-2.5 flex items-center justify-between gap-2">
                          <p className="flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-wide text-ink-500">
                            <Images size={13} aria-hidden="true" /> Imagens ({imagensPost.length})
                          </p>
                          {imagensPost.length > 0 && (
                            <button
                              type="button"
                              onClick={() => removerImagens(p)}
                              disabled={ocupado}
                              className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60"
                            >
                              <ImageOff size={13} aria-hidden="true" /> Remover imagens
                            </button>
                          )}
                        </div>
                        {imagensPost.length > 0 ? (
                          <GaleriaImagens imagens={imagensPost} titulo={p.tituloPostagem} />
                        ) : (
                          <p className="rounded-xl border border-dashed border-ink-200 bg-white px-3 py-6 text-center text-[12.5px] text-ink-400">
                            Esta postagem não tem imagens.
                          </p>
                        )}
                      </section>

                      {/* Comentários */}
                      <section aria-label="Comentários da postagem">
                        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                          <p className="flex items-center gap-1.5 text-[11.5px] font-bold uppercase tracking-wide text-ink-500">
                            <MessageSquare size={13} aria-hidden="true" /> Comentários ({comentariosPost.length})
                          </p>
                          <p className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[11.5px] font-semibold text-ink-500 ring-1 ring-ink-100">
                            <ThumbsUp size={12} aria-hidden="true" />
                            {curtidasPost === "carregando" || curtidasPost === undefined
                              ? "…"
                              : curtidasPost === "erro"
                                ? "Curtidas indisponíveis"
                                : `${curtidasPost} curtida${curtidasPost === 1 ? "" : "s"}`}
                          </p>
                        </div>

                        {comentariosPost.length === 0 ? (
                          <p className="rounded-xl border border-dashed border-ink-200 bg-white px-3 py-6 text-center text-[12.5px] text-ink-400">
                            Nenhum comentário nesta postagem.
                          </p>
                        ) : (
                          <ul className="space-y-2">
                            {comentariosPost.map((c) => {
                              const autorComentario = mapaUsuarios.get(c.usuarioId);
                              return (
                                <li key={c.idComentario} className="flex items-start justify-between gap-3 rounded-xl border border-ink-100 bg-white px-3.5 py-2.5">
                                  <div className="flex min-w-0 items-start gap-2.5">
                                    <Avatar url={autorComentario?.urlImagemUsuario} nome={autorComentario?.nomeUsuario ?? "Usuário"} tamanho={26} />
                                    <div className="min-w-0">
                                      <p className="text-[12px] font-semibold text-ink-800">
                                        {autorComentario?.nomeUsuario ?? `Usuário #${c.usuarioId}`}
                                      </p>
                                      <p className="mt-0.5 break-words text-[13px] text-ink-600">{c.textoComentario}</p>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => excluirComentarioModeracao(c.idComentario)}
                                    className={cls.btnIconePerigo}
                                    title="Excluir comentário"
                                    aria-label="Excluir comentário"
                                  >
                                    <Trash2 size={14} aria-hidden="true" />
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </section>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <div className={cls.card}>
            <Paginacao
              pagina={paginacao.pagina}
              totalPaginas={paginacao.totalPaginas}
              total={paginacao.total}
              inicio={paginacao.inicio}
              fim={paginacao.fim}
              tamanho={paginacao.tamanho}
              onPagina={paginacao.irPara}
              onTamanho={paginacao.setTamanho}
              rotulo="postagens"
            />
          </div>
        </>
      )}
    </>
  );
}
