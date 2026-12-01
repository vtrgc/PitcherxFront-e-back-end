"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CheckCircle2, Circle, FileText, Loader2, Lock, Plus, RefreshCw, Send, Trash2 } from "lucide-react";
import Alerta from "../ui/Alerta";
import { cls } from "../ui/estilos";
import { mensagemErro } from "../../lib/api";
import {
  ACCEPT_IMAGEM,
  ACCEPT_IMAGEM_OU_PDF,
  ESPACOS_POR_TIPO,
  EspacoDocumento,
  ItemDocumento,
  MAXIMO_ARQUIVOS,
  ORIENTACAO_POR_TIPO,
  TipoCadastro,
  ehPdf,
  formatarTamanho,
  validarArquivoDocumento,
  validarEnvioDocumentos,
} from "../../lib/documentosIdentidade";

interface ItemNaTela extends ItemDocumento {
  id: number;
  /** URL local da miniatura (fotos); null para PDF. */
  previa: string | null;
}

/** O que falta para o envio valer, mostrado como lista de conferência. */
function requisitos(tipo: TipoCadastro, itens: readonly ItemDocumento[]) {
  if (tipo === "EMPRESA") {
    return [{ texto: "Ao menos um documento da empresa", ok: itens.length > 0 }];
  }
  const tem = (c: string) => itens.some((i) => i.categoria === c);
  return [
    { texto: "Frente do documento ou documento completo", ok: tem("FRENTE") || tem("DOCUMENTO_COMPLETO") },
    { texto: "Verso (se o documento for RG)", ok: tem("VERSO") || tem("DOCUMENTO_COMPLETO"), opcional: true },
  ];
}

/**
 * Envio dos documentos de verificação de identidade: um espaço por categoria (frente, verso,
 * documento completo... ou cartão CNPJ, contrato social...), várias fotos e PDFs no mesmo envio.
 * Quem chama decide para onde enviar (`onEnviar`): sem login no cadastro, ou logado.
 */
export default function EnvioDocumentos({
  tipo,
  onEnviar,
  onEnviado,
  onErro,
  rotuloEnviar = "Enviar documentos",
}: {
  tipo: TipoCadastro;
  onEnviar: (itens: ItemDocumento[]) => Promise<unknown>;
  onEnviado?: () => void;
  onErro?: (erro: unknown) => void;
  rotuloEnviar?: string;
}) {
  const baseId = useId();
  const [itens, setItens] = useState<ItemNaTela[]>([]);
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [arrastandoEm, setArrastandoEm] = useState<string | null>(null);
  const proximoId = useRef(1);

  // Libera as miniaturas ao sair da tela.
  const itensRef = useRef(itens);
  useEffect(() => {
    itensRef.current = itens;
  }, [itens]);
  useEffect(
    () => () =>
      itensRef.current.forEach((i) => {
        if (i.previa) URL.revokeObjectURL(i.previa);
      }),
    []
  );

  const espacos = ESPACOS_POR_TIPO[tipo];

  function adicionar(espaco: EspacoDocumento, arquivos: FileList | File[] | null) {
    const lista = Array.from(arquivos ?? []);
    if (lista.length === 0 || enviando) return;
    setErro("");
    const substitui = !espaco.multiplo;
    const escolhidos = substitui ? lista.slice(0, 1) : lista;
    const doEspaco = itens.filter((i) => i.categoria === espaco.categoria);
    const livres = MAXIMO_ARQUIVOS - (itens.length - (substitui ? doEspaco.length : 0));
    if (escolhidos.length > livres) {
      setErro(`Você pode enviar até ${MAXIMO_ARQUIVOS} arquivos no total. Remova algum para adicionar outro.`);
      return;
    }
    for (const arquivo of escolhidos) {
      const invalido = validarArquivoDocumento(arquivo, espaco.aceitaPdf);
      if (invalido) {
        setErro(invalido);
        return;
      }
    }
    const novos: ItemNaTela[] = escolhidos.map((arquivo) => ({
      id: proximoId.current++,
      categoria: espaco.categoria,
      arquivo,
      previa: ehPdf(arquivo) ? null : URL.createObjectURL(arquivo),
    }));
    if (substitui) doEspaco.forEach((i) => i.previa && URL.revokeObjectURL(i.previa));
    setItens((atual) => [...(substitui ? atual.filter((i) => i.categoria !== espaco.categoria) : atual), ...novos]);
  }

  function remover(item: ItemNaTela) {
    if (item.previa) URL.revokeObjectURL(item.previa);
    setItens((atual) => atual.filter((i) => i.id !== item.id));
    setErro("");
  }

  async function enviar() {
    const invalido = validarEnvioDocumentos(tipo, itens);
    if (invalido) {
      setErro(invalido);
      return;
    }
    setErro("");
    setEnviando(true);
    try {
      await onEnviar(itens.map(({ categoria, arquivo }) => ({ categoria, arquivo })));
      onEnviado?.();
    } catch (e) {
      setErro(mensagemErro(e, "Não foi possível enviar os documentos. Tente novamente."));
      onErro?.(e);
    } finally {
      setEnviando(false);
    }
  }

  const lista = requisitos(tipo, itens);

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-2xl border border-brand-100 bg-brand-50/50 px-4 py-3">
        <p className="text-[13px] leading-5 text-ink-700">{ORIENTACAO_POR_TIPO[tipo]}</p>
        <ul className="mt-2 flex flex-col gap-1" aria-label="O que o envio precisa ter">
          {lista.map((r) => (
            <li key={r.texto} className={`flex items-center gap-1.5 text-[12.5px] font-semibold ${r.ok ? "text-emerald-700" : "text-ink-500"}`}>
              {r.ok ? <CheckCircle2 size={14} aria-hidden="true" /> : <Circle size={14} aria-hidden="true" />}
              {r.texto}
              <span className="sr-only">{r.ok ? " (atendido)" : " (pendente)"}</span>
            </li>
          ))}
        </ul>
      </div>

      {espacos.map((espaco) => {
        const doEspaco = itens.filter((i) => i.categoria === espaco.categoria);
        const inputId = `${baseId}-${espaco.categoria}`;
        const arrastando = arrastandoEm === espaco.categoria;
        const podeAdicionar = espaco.multiplo || doEspaco.length === 0;
        return (
          <section
            key={espaco.categoria}
            aria-labelledby={`${inputId}-titulo`}
            className={`rounded-2xl border bg-white p-3.5 transition-colors ${arrastando ? "border-brand-400 bg-brand-50/40" : "border-ink-100"}`}
            onDragOver={(e) => {
              e.preventDefault();
              if (!enviando) setArrastandoEm(espaco.categoria);
            }}
            onDragLeave={() => setArrastandoEm(null)}
            onDrop={(e) => {
              e.preventDefault();
              setArrastandoEm(null);
              adicionar(espaco, e.dataTransfer.files);
            }}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h3 id={`${inputId}-titulo`} className="text-[13.5px] font-bold text-ink-900">
                  {espaco.titulo}
                </h3>
                <p className="mt-0.5 text-[12px] leading-[1.45] text-ink-500">{espaco.descricao}</p>
              </div>
              <span className="shrink-0 rounded-full bg-ink-50 px-2 py-0.5 text-[11px] font-semibold text-ink-500">
                {espaco.aceitaPdf ? "Foto ou PDF" : "Foto"}
              </span>
            </div>

            {doEspaco.length > 0 && (
              <ul className="mt-3 flex flex-col gap-2">
                {doEspaco.map((item) => (
                  <li key={item.id} className="flex items-center gap-3 rounded-xl border border-ink-100 bg-ink-25 p-2 pr-2.5">
                    {item.previa ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={item.previa} alt="" className="h-11 w-11 shrink-0 rounded-lg border border-ink-100 bg-white object-cover" />
                    ) : (
                      <span className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-lg bg-red-50 text-red-600" aria-hidden="true">
                        <FileText size={18} />
                        <span className="text-[8.5px] font-extrabold leading-none tracking-wide">PDF</span>
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-ink-900" title={item.arquivo.name}>
                        {item.arquivo.name}
                      </span>
                      <span className="block text-[11.5px] text-ink-500">
                        {ehPdf(item.arquivo) ? "PDF" : "Imagem"} · {formatarTamanho(item.arquivo.size)}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => remover(item)}
                      disabled={enviando}
                      className={cls.btnIconePerigo}
                      aria-label={`Remover ${item.arquivo.name}`}
                    >
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <input
              id={inputId}
              type="file"
              className="peer sr-only"
              multiple={espaco.multiplo}
              accept={espaco.aceitaPdf ? ACCEPT_IMAGEM_OU_PDF : ACCEPT_IMAGEM}
              disabled={enviando}
              onChange={(e) => {
                adicionar(espaco, e.target.files);
                e.target.value = "";
              }}
            />
            <label
              htmlFor={inputId}
              className={`mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-xl border-[1.5px] border-dashed px-3 py-2.5 text-[13px] font-semibold transition-colors peer-focus-visible:ring-4 peer-focus-visible:ring-brand-200 peer-disabled:cursor-not-allowed peer-disabled:opacity-60 ${
                arrastando ? "border-brand-500 bg-white text-brand-700" : "border-ink-200 text-brand-700 hover:border-brand-400 hover:bg-brand-50/50"
              }`}
            >
              {podeAdicionar ? <Plus size={15} aria-hidden="true" /> : <RefreshCw size={14} aria-hidden="true" />}
              {podeAdicionar
                ? doEspaco.length > 0
                  ? "Adicionar mais arquivos"
                  : espaco.aceitaPdf
                  ? "Escolher foto ou PDF"
                  : "Escolher foto"
                : "Trocar foto"}{" "}
              <span className="hidden font-normal text-ink-400 sm:inline">ou arraste aqui</span>
            </label>
          </section>
        );
      })}

      <p className="flex items-center gap-1.5 text-[12px] text-ink-500">
        <Lock size={12} aria-hidden="true" />
        {itens.length} de {MAXIMO_ARQUIVOS} arquivos · JPG, PNG, WEBP ou PDF, até 10 MB cada. Só a equipe de análise vê os documentos.
      </p>

      {erro && <Alerta>{erro}</Alerta>}

      <button type="button" onClick={enviar} disabled={enviando} className={`${cls.btnPrimario} h-12 w-full !text-[15px]`}>
        {enviando ? <Loader2 size={17} className="animate-spin" aria-hidden="true" /> : <Send size={16} aria-hidden="true" />}
        {enviando ? "Enviando documentos..." : rotuloEnviar}
      </button>
    </div>
  );
}
