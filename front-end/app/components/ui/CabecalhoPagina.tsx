import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

/**
 * Cabeçalho das telas (usuário e admin), no mesmo padrão da tela de Configurações:
 * faixa em degradê roxo com ícone (ou avatar), rótulo, título, descrição, selos e ações.
 * Para botões e selos sobre o degradê, use `estiloCabecalho`.
 */
export const estiloCabecalho = {
  botao:
    "inline-flex items-center justify-center gap-[0.45rem] rounded-[0.625rem] px-[1.05rem] py-[0.6rem] text-sm font-semibold leading-none whitespace-nowrap transition-all cursor-pointer active:scale-[0.97] disabled:opacity-55 disabled:cursor-not-allowed bg-white text-brand-700 shadow-sm hover:bg-brand-50",
  botaoContorno:
    "inline-flex items-center justify-center gap-[0.45rem] rounded-[0.625rem] px-[1.05rem] py-[0.6rem] text-sm font-semibold leading-none whitespace-nowrap transition-all cursor-pointer active:scale-[0.97] disabled:opacity-55 disabled:cursor-not-allowed border border-white/35 bg-white/10 text-white backdrop-blur hover:bg-white/20",
  selo: "inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-[12px] font-semibold text-white backdrop-blur",
  link: "font-semibold text-white underline decoration-white/50 underline-offset-2 hover:decoration-white",
};

export default function CabecalhoPagina({
  icone: Icone,
  visual,
  rotulo,
  titulo,
  descricao,
  selos,
  acoes,
  children,
  compacto = false,
  nivelTitulo = "h1",
}: {
  /** Ícone no quadrado à esquerda (ignorado quando há `visual`). */
  icone?: LucideIcon;
  /** Substitui o ícone (ex.: avatar). */
  visual?: ReactNode;
  /** Texto pequeno acima do título. */
  rotulo?: ReactNode;
  titulo: ReactNode;
  descricao?: ReactNode;
  /** Selos (use estiloCabecalho.selo). */
  selos?: ReactNode;
  /** Botões à direita (use estiloCabecalho.botao / botaoContorno). */
  acoes?: ReactNode;
  /** Conteúdo extra abaixo (ex.: busca, abas). */
  children?: ReactNode;
  compacto?: boolean;
  /** "h2" quando a página já tem o seu <h1> (ex.: a caixa de entrada de Mensagens). */
  nivelTitulo?: "h1" | "h2";
}) {
  const Titulo = nivelTitulo;
  return (
    <section
      className={`relative overflow-hidden rounded-3xl bg-brand-gradient text-white shadow-[0_18px_40px_-22px_rgba(86,19,190,0.75)] ${
        compacto ? "px-5 py-5 sm:px-7" : "px-6 py-7 sm:px-8 sm:py-8"
      }`}
    >
      <div aria-hidden="true" className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/10 blur-2xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-accent-500/20 blur-3xl" />

      <div className="relative flex flex-wrap items-center gap-x-5 gap-y-4">
        {visual ??
          (Icone && (
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-white ring-1 ring-white/25 backdrop-blur">
              <Icone size={26} aria-hidden="true" />
            </span>
          ))}
        <div className="min-w-0 flex-1 basis-[16rem]">
          {rotulo && (
            <p className="inline-flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.12em] text-white/70 [&>svg]:shrink-0">
              {rotulo}
            </p>
          )}
          <Titulo className="font-display mt-1 break-words text-[1.625rem] font-extrabold leading-tight tracking-[-0.02em] sm:text-[1.75rem]">
            {titulo}
          </Titulo>
          {descricao && (
            // Links e destaques de quem chama costumam usar a cor da marca: aqui ficam brancos.
            <div className="mt-1 max-w-3xl text-[14px] leading-relaxed text-white/80 [&_a]:!text-white [&_a]:underline [&_a]:decoration-white/50 [&_a]:underline-offset-2 [&_strong]:text-white [&_code]:text-white">
              {descricao}
            </div>
          )}
        </div>
        {(selos || acoes) && (
          <div className="flex flex-wrap items-center gap-2">
            {selos}
            {acoes}
          </div>
        )}
      </div>

      {children && <div className="relative mt-5">{children}</div>}
    </section>
  );
}
