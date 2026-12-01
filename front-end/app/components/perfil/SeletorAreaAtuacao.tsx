"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, PenLine, Search } from "lucide-react";
import { ehAreaOutros, filtrarAreas, normalizarBusca } from "../../lib/perfil";
import { Especialidade } from "../../types/PerfilUsuario";
import { cls } from "../ui/estilos";

/**
 * Área de atuação com busca (combobox acessível): a pessoa digita para filtrar a lista de
 * especialidades e escolhe uma. "Outros" aparece sempre por último, para quem não encontra a
 * própria área — quem chama mostra então o campo para escrevê-la.
 */
export default function SeletorAreaAtuacao({
  id,
  areas,
  carregando,
  idSelecionado,
  onSelecionar,
  desabilitado = false,
  invalido = false,
  describedBy,
}: {
  /** id do campo de busca (o <label htmlFor> aponta para ele). */
  id: string;
  areas: readonly Especialidade[];
  carregando: boolean;
  idSelecionado: number | "";
  /** `termo`: o que estava digitado (ao escolher "Outros", serve de sugestão para a área). */
  onSelecionar: (area: Especialidade, termo: string) => void;
  desabilitado?: boolean;
  invalido?: boolean;
  describedBy?: string;
}) {
  const listaId = useId();
  const [aberto, setAberto] = useState(false);
  const [termo, setTermo] = useState("");
  const [ativo, setAtivo] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listaRef = useRef<HTMLUListElement>(null);

  const selecionada = areas.find((a) => a.idEspecialidade === idSelecionado) ?? null;
  const outros = areas.find((a) => ehAreaOutros(a.nomeEspecialidade)) ?? null;
  const encontradas = useMemo(() => filtrarAreas(areas, termo), [areas, termo]);
  const opcoes = useMemo(() => (outros ? [...encontradas, outros] : encontradas), [encontradas, outros]);

  // Mantém a opção ativa visível ao navegar com as setas.
  useEffect(() => {
    if (!aberto) return;
    listaRef.current?.querySelector<HTMLElement>(`[data-indice="${ativo}"]`)?.scrollIntoView({ block: "nearest" });
  }, [ativo, aberto]);

  function abrir() {
    if (desabilitado || carregando) return;
    setAberto(true);
    const i = opcoes.findIndex((o) => o.idEspecialidade === idSelecionado);
    setAtivo(i >= 0 ? i : 0);
  }

  function fechar() {
    setAberto(false);
    setTermo("");
  }

  function escolher(area: Especialidade) {
    onSelecionar(area, termo.trim());
    fechar();
  }

  function aoTeclar(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!aberto) return abrir();
      if (opcoes.length === 0) return;
      setAtivo((i) => (e.key === "ArrowDown" ? (i + 1) % opcoes.length : (i - 1 + opcoes.length) % opcoes.length));
    } else if (e.key === "Enter") {
      if (!aberto) return;
      e.preventDefault();
      const opcao = opcoes[ativo];
      if (opcao) escolher(opcao);
    } else if (e.key === "Escape") {
      if (aberto) {
        e.preventDefault();
        fechar();
      }
    } else if (e.key === "Tab") {
      fechar();
    }
  }

  const placeholder = carregando
    ? "Carregando áreas…"
    : areas.length === 0
    ? "Nenhuma área cadastrada pela administração"
    : selecionada
    ? selecionada.nomeEspecialidade
    : "Pesquise sua área (ex.: marketing, saúde, tecnologia)";
  const termoLimpo = termo.trim();

  return (
    <div className="relative">
      <div className="relative">
        <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400" />
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={aberto}
          aria-controls={listaId}
          aria-activedescendant={aberto && opcoes[ativo] ? `${listaId}-${opcoes[ativo].idEspecialidade}` : undefined}
          aria-invalid={invalido}
          aria-describedby={describedBy}
          autoComplete="off"
          spellCheck={false}
          disabled={desabilitado || carregando}
          // Fechado, mostra a área escolhida; aberto, o que a pessoa está digitando.
          value={aberto ? termo : selecionada?.nomeEspecialidade ?? ""}
          placeholder={placeholder}
          onChange={(e) => {
            setTermo(e.target.value);
            setAtivo(0);
            if (!aberto) setAberto(true);
          }}
          onFocus={abrir}
          onClick={() => !aberto && abrir()}
          onBlur={fechar}
          onKeyDown={aoTeclar}
          className={`${cls.input} !bg-white !pl-10 !pr-10`}
        />
        <ChevronDown
          size={17}
          aria-hidden="true"
          className={`pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-ink-400 transition-transform ${aberto ? "rotate-180" : ""}`}
        />
      </div>

      {aberto && (
        <ul
          ref={listaRef}
          id={listaId}
          role="listbox"
          aria-label="Áreas de atuação"
          // mousedown antes do blur do campo: sem isso o clique fecharia a lista antes de escolher.
          onMouseDown={(e) => e.preventDefault()}
          className="absolute z-30 mt-1.5 max-h-72 w-full overflow-y-auto rounded-xl border border-ink-100 bg-white p-1.5 shadow-[0_12px_32px_-12px_rgba(40,20,90,0.28)]"
        >
          {encontradas.length === 0 && (
            <li role="presentation" className="px-3 py-2.5 text-[13px] text-ink-500">
              {termoLimpo ? (
                <>
                  Nenhuma área encontrada para <strong className="font-semibold text-ink-700">“{termoLimpo}”</strong>.
                </>
              ) : (
                "Nenhuma área cadastrada."
              )}
            </li>
          )}
          {opcoes.map((area, i) => {
            const ehOutros = area === outros;
            const marcada = area.idEspecialidade === idSelecionado;
            return (
              <li
                key={area.idEspecialidade}
                id={`${listaId}-${area.idEspecialidade}`}
                data-indice={i}
                role="option"
                aria-selected={marcada}
                onClick={() => escolher(area)}
                onMouseMove={() => ativo !== i && setAtivo(i)}
                className={`flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2.5 text-[14px] ${
                  ehOutros ? "mt-1 border-t border-ink-100 pt-3" : ""
                } ${i === ativo ? "bg-brand-50 text-brand-800" : "text-ink-800"}`}
              >
                {ehOutros ? (
                  <PenLine size={15} aria-hidden="true" className="shrink-0 text-brand-600" />
                ) : (
                  <span className="w-[15px] shrink-0" aria-hidden="true" />
                )}
                <span className="min-w-0 flex-1">
                  {ehOutros ? (
                    <>
                      <span className="font-semibold">Outros</span>
                      <span className="block text-[12.5px] text-ink-500">
                        {termoLimpo && encontradas.length === 0
                          ? `Não encontrou? Escreva “${termoLimpo}” como sua área`
                          : "Minha área não está na lista"}
                      </span>
                    </>
                  ) : (
                    <Destaque texto={area.nomeEspecialidade} termo={termoLimpo} />
                  )}
                </span>
                {marcada && <Check size={16} aria-hidden="true" className="shrink-0 text-brand-600" />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Realça o trecho que combina com a busca (sem diferenciar acentos nem maiúsculas). */
function Destaque({ texto, termo }: { texto: string; termo: string }) {
  const t = normalizarBusca(termo);
  // A normalização remove só marcas combinantes: cada letra continua na mesma posição.
  const inicio = t ? normalizarBusca(texto).indexOf(t) : -1;
  if (inicio < 0 || normalizarBusca(texto).length !== texto.length) return <>{texto}</>;
  return (
    <>
      {texto.slice(0, inicio)}
      <mark className="rounded-sm bg-brand-100/70 px-0.5 font-semibold text-inherit">{texto.slice(inicio, inicio + t.length)}</mark>
      {texto.slice(inicio + t.length)}
    </>
  );
}
