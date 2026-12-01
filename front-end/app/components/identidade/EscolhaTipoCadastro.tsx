"use client";

import { useRef } from "react";
import { Building2, Check, FileText, UserRound } from "lucide-react";
import { TIPOS_CADASTRO, TipoCadastro } from "../../lib/documentosIdentidade";

const OPCOES: Record<TipoCadastro, { titulo: string; descricao: string; documentos: string; icone: typeof UserRound }> = {
  PESSOA_FISICA: {
    titulo: "Pessoa física",
    descricao: "Para quem empreende, investe ou colabora em nome próprio.",
    documentos: "RG ou CNH",
    icone: UserRound,
  },
  EMPRESA: {
    titulo: "Empresa",
    descricao: "Para pessoas jurídicas: startups, empresas e fundos.",
    documentos: "Cartão CNPJ e contrato social",
    icone: Building2,
  },
};

/**
 * Primeira pergunta da verificação de identidade (antes de qualquer arquivo): o cadastro é de
 * pessoa física ou de empresa? Grupo de opções acessível (setas trocam a opção).
 */
export default function EscolhaTipoCadastro({
  valor,
  onChange,
  desabilitado = false,
}: {
  valor: TipoCadastro | null;
  onChange: (tipo: TipoCadastro) => void;
  desabilitado?: boolean;
}) {
  const botoes = useRef<(HTMLButtonElement | null)[]>([]);

  function mover(atual: number, passo: number) {
    const proximo = (atual + passo + TIPOS_CADASTRO.length) % TIPOS_CADASTRO.length;
    onChange(TIPOS_CADASTRO[proximo]);
    botoes.current[proximo]?.focus();
  }

  return (
    <div role="radiogroup" aria-label="Tipo de cadastro" className="grid gap-3 sm:grid-cols-2">
      {TIPOS_CADASTRO.map((tipo, i) => {
        const { titulo, descricao, documentos, icone: Icone } = OPCOES[tipo];
        const selecionado = valor === tipo;
        return (
          <button
            key={tipo}
            ref={(el) => {
              botoes.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={selecionado}
            tabIndex={selecionado || (!valor && i === 0) ? 0 : -1}
            disabled={desabilitado}
            onClick={() => onChange(tipo)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight" || e.key === "ArrowDown") {
                e.preventDefault();
                mover(i, 1);
              } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
                e.preventDefault();
                mover(i, -1);
              }
            }}
            className={`relative flex flex-col items-start gap-2 rounded-2xl border-2 p-4 text-left transition-[border-color,background-color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-200 disabled:cursor-not-allowed disabled:opacity-60 ${
              selecionado
                ? "border-brand-600 bg-brand-50/70 shadow-[0_8px_24px_-14px_rgba(107,33,224,0.55)]"
                : "border-ink-100 bg-white hover:border-brand-300 hover:bg-brand-50/30"
            }`}
          >
            <span
              className={`flex h-10 w-10 items-center justify-center rounded-xl transition-colors ${
                selecionado ? "bg-brand-600 text-white" : "bg-brand-50 text-brand-700"
              }`}
              aria-hidden="true"
            >
              <Icone size={20} />
            </span>
            <span className="font-display text-[15px] font-bold text-ink-900">{titulo}</span>
            <span className="text-[12.5px] leading-[1.45] text-ink-500">{descricao}</span>
            <span className="mt-auto inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11.5px] font-semibold text-ink-600 ring-1 ring-ink-100">
              <FileText size={12} aria-hidden="true" /> {documentos}
            </span>
            <span
              className={`absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full border-2 transition-colors ${
                selecionado ? "border-brand-600 bg-brand-600 text-white" : "border-ink-200 bg-white"
              }`}
              aria-hidden="true"
            >
              {selecionado && <Check size={12} strokeWidth={3} />}
            </span>
          </button>
        );
      })}
    </div>
  );
}
