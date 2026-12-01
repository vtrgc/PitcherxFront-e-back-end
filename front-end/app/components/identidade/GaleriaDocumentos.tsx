"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ChevronLeft, ChevronRight, Download, ExternalLink, FileText, Loader2 } from "lucide-react";
import Modal from "../ui/Modal";
import { cls } from "../ui/estilos";
import { mensagemErro } from "../../lib/api";
import { ehPdf, formatarTamanho, ordenarDocumentos, rotuloCategoria } from "../../lib/documentosIdentidade";
import { formatarDataHora } from "../../lib/date";
import { baixarDocumentoIdentidade } from "../../services/usuario.service";
import { DocumentoIdentidade } from "../../types/Usuario";

/**
 * Documentos de identidade de uma conta, com visualizador. Os arquivos são privados: cada um é
 * baixado com o token (dono ou admin) e exibido por URL local — fotos em miniatura e ampliadas,
 * PDFs no leitor do navegador. Nada é gravado em cache compartilhado.
 */
export default function GaleriaDocumentos({
  idUsuario,
  documentos: recebidos,
  titular,
}: {
  idUsuario: number;
  documentos: DocumentoIdentidade[];
  /** Nome de quem enviou (texto alternativo e título do visualizador). */
  titular: string;
}) {
  const documentos = useMemo(() => ordenarDocumentos(recebidos), [recebidos]);
  const urlsRef = useRef(new Map<number, string>());
  const pedidos = useRef(new Set<number>());
  const [urls, setUrls] = useState<Record<number, string>>({});
  const [erros, setErros] = useState<Record<number, string>>({});
  const [aberto, setAberto] = useState<number | null>(null);

  const carregar = useCallback(
    async (doc: DocumentoIdentidade) => {
      if (pedidos.current.has(doc.idDocumento)) return;
      pedidos.current.add(doc.idDocumento);
      try {
        const blob = await baixarDocumentoIdentidade(idUsuario, doc.idDocumento);
        const tipado = blob.type ? blob : new Blob([blob], { type: doc.tipoConteudo });
        const url = URL.createObjectURL(tipado);
        urlsRef.current.set(doc.idDocumento, url);
        setUrls((u) => ({ ...u, [doc.idDocumento]: url }));
      } catch (e) {
        pedidos.current.delete(doc.idDocumento);
        setErros((er) => ({ ...er, [doc.idDocumento]: mensagemErro(e, "Não foi possível abrir este documento.") }));
      }
    },
    [idUsuario]
  );

  // Miniaturas das fotos; os PDFs só são baixados quando abertos.
  useEffect(() => {
    documentos.filter((d) => !ehPdf(d)).forEach((d) => void carregar(d));
  }, [documentos, carregar]);

  useEffect(() => {
    const mapa = urlsRef.current;
    return () => mapa.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  function abrir(indice: number) {
    setAberto(indice);
    const doc = documentos[indice];
    if (doc) void carregar(doc);
  }

  function tentarDeNovo(doc: DocumentoIdentidade) {
    setErros((atual) => {
      const resto = { ...atual };
      delete resto[doc.idDocumento];
      return resto;
    });
    void carregar(doc);
  }

  if (documentos.length === 0) return null;

  const atual = aberto === null ? null : documentos[aberto];
  const urlAtual = atual ? urls[atual.idDocumento] : undefined;
  const erroAtual = atual ? erros[atual.idDocumento] : undefined;

  return (
    <>
      <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        {documentos.map((doc, i) => {
          const pdf = ehPdf(doc);
          const url = urls[doc.idDocumento];
          return (
            <li key={doc.idDocumento}>
              <button
                type="button"
                onClick={() => abrir(i)}
                className="group flex w-full flex-col overflow-hidden rounded-xl border border-ink-100 bg-white text-left transition-[border-color,box-shadow] hover:border-brand-300 hover:shadow-[0_6px_18px_-12px_rgba(107,33,224,0.5)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-200"
                aria-label={`Abrir ${rotuloCategoria(doc.categoria)}: ${doc.nomeOriginal ?? "documento"}`}
              >
                <span className="relative flex h-24 items-center justify-center overflow-hidden bg-ink-25">
                  {pdf ? (
                    <span className="flex flex-col items-center gap-1 text-red-600" aria-hidden="true">
                      <FileText size={26} />
                      <span className="text-[10px] font-extrabold tracking-wider">PDF</span>
                    </span>
                  ) : url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={url} alt="" className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]" />
                  ) : erros[doc.idDocumento] ? (
                    <AlertTriangle size={20} className="text-amber-600" aria-hidden="true" />
                  ) : (
                    <Loader2 size={18} className="animate-spin text-ink-300" aria-hidden="true" />
                  )}
                </span>
                <span className="flex flex-col gap-0.5 border-t border-ink-100 px-2.5 py-2">
                  <span className="truncate text-[11.5px] font-bold text-brand-700">{rotuloCategoria(doc.categoria)}</span>
                  <span className="truncate text-[11.5px] text-ink-500" title={doc.nomeOriginal ?? undefined}>
                    {doc.nomeOriginal ?? "documento"} · {formatarTamanho(doc.tamanhoBytes)}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <Modal
        aberto={atual !== null}
        titulo={atual ? `${rotuloCategoria(atual.categoria)} · ${titular}` : ""}
        descricao={
          atual ? (
            <>
              {atual.nomeOriginal ?? "documento"} · {formatarTamanho(atual.tamanhoBytes)}
              {atual.dataEnvio ? ` · enviado em ${formatarDataHora(atual.dataEnvio)}` : ""} · {(aberto ?? 0) + 1} de {documentos.length}
            </>
          ) : undefined
        }
        onFechar={() => setAberto(null)}
        largura="max-w-4xl"
      >
        {atual && (
          <div className="flex flex-col gap-4">
            <div className="flex min-h-[50vh] items-center justify-center overflow-hidden rounded-xl border border-ink-100 bg-ink-25">
              {erroAtual ? (
                <div className="flex flex-col items-center gap-3 p-6 text-center">
                  <AlertTriangle size={24} className="text-amber-600" aria-hidden="true" />
                  <p className="text-[13.5px] text-ink-700">{erroAtual}</p>
                  <button type="button" onClick={() => tentarDeNovo(atual)} className={`${cls.btnContorno} !text-[13px]`}>
                    Tentar novamente
                  </button>
                </div>
              ) : !urlAtual ? (
                <Loader2 size={24} className="animate-spin text-brand-500" aria-label="Carregando documento" />
              ) : ehPdf(atual) ? (
                <iframe src={urlAtual} title={`${rotuloCategoria(atual.categoria)} de ${titular}`} className="h-[70vh] w-full bg-white" />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={urlAtual} alt={`${rotuloCategoria(atual.categoria)} de ${titular}`} className="max-h-[70vh] w-auto max-w-full object-contain" />
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => abrir((aberto! - 1 + documentos.length) % documentos.length)}
                  disabled={documentos.length < 2}
                  className={`${cls.btnContorno} !text-[13px]`}
                >
                  <ChevronLeft size={15} aria-hidden="true" /> Anterior
                </button>
                <button
                  type="button"
                  onClick={() => abrir((aberto! + 1) % documentos.length)}
                  disabled={documentos.length < 2}
                  className={`${cls.btnContorno} !text-[13px]`}
                >
                  Próximo <ChevronRight size={15} aria-hidden="true" />
                </button>
              </div>
              {urlAtual && (
                <div className="flex gap-2">
                  <a href={urlAtual} target="_blank" rel="noopener noreferrer" className={`${cls.btnContorno} !text-[13px]`}>
                    <ExternalLink size={15} aria-hidden="true" /> Abrir em nova aba
                  </a>
                  <a href={urlAtual} download={atual.nomeOriginal ?? "documento"} className={`${cls.btnSecundario} !text-[13px]`}>
                    <Download size={15} aria-hidden="true" /> Baixar
                  </a>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
