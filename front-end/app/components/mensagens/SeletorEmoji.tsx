"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Clock3, Heart, Lightbulb, PartyPopper, Search, Smile, ThumbsUp } from "lucide-react";

/** Reações rápidas (barra que aparece ao passar o mouse na mensagem). */
export const REACOES_RAPIDAS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];

type Categoria = { chave: string; titulo: string; icone: typeof Smile; emojis: [string, string][] };

// [emoji, palavras para a busca]
const CATEGORIAS: Categoria[] = [
  {
    chave: "rostos",
    titulo: "Rostos",
    icone: Smile,
    emojis: [
      ["😀", "sorriso feliz"], ["😃", "sorriso feliz"], ["😄", "rindo feliz"], ["😁", "sorriso dentes"], ["😆", "rindo"],
      ["😅", "suor alivio"], ["😂", "chorando de rir kkk"], ["🤣", "rolando de rir kkk"], ["🙂", "leve sorriso"], ["😉", "piscada"],
      ["😊", "corado feliz"], ["😇", "anjo"], ["🥰", "apaixonado coracoes"], ["😍", "olhos coracao apaixonado"], ["🤩", "estrelas uau"],
      ["😘", "beijo"], ["😋", "delicia"], ["😜", "lingua piscada"], ["🤪", "maluco"], ["🤗", "abraco"],
      ["🤔", "pensando duvida"], ["🤨", "desconfiado"], ["😐", "neutro"], ["😑", "sem expressao"], ["😶", "sem palavras"],
      ["🙄", "revirando olhos"], ["😏", "sorriso de lado"], ["😬", "careta tenso"], ["😌", "aliviado"], ["😴", "dormindo sono"],
      ["😎", "oculos legal"], ["🤓", "nerd"], ["🧐", "monoculo analisando"], ["😕", "confuso"], ["😟", "preocupado"],
      ["😮", "surpreso uau"], ["😲", "chocado"], ["😳", "envergonhado"], ["🥺", "por favor pidao"], ["😢", "triste chorando"],
      ["😭", "chorando muito"], ["😤", "bufando"], ["😠", "bravo"], ["😡", "com raiva"], ["🤯", "explodindo cabeca"],
      ["😱", "grito medo"], ["🥳", "festa comemorando"], ["🤝", "acordo aperto de mao"], ["🫡", "continencia"], ["🤫", "silencio"],
    ],
  },
  {
    chave: "gestos",
    titulo: "Gestos",
    icone: ThumbsUp,
    emojis: [
      ["👍", "joinha positivo ok"], ["👎", "negativo"], ["👏", "palmas"], ["🙌", "maos para cima"], ["🙏", "obrigado por favor reza"],
      ["👋", "tchau oi aceno"], ["🤞", "dedos cruzados sorte"], ["✌️", "paz vitoria"], ["🤟", "amor"], ["👌", "ok perfeito"],
      ["🤌", "italiano"], ["👊", "soco bate aqui"], ["✊", "punho forca"], ["💪", "forca biceps"], ["🫶", "coracao maos"],
      ["👀", "olhos vendo"], ["🧠", "cerebro ideia"], ["🫵", "voce"], ["☝️", "atencao um"], ["👉", "apontando"],
    ],
  },
  {
    chave: "coracoes",
    titulo: "Corações",
    icone: Heart,
    emojis: [
      ["❤️", "coracao amor vermelho"], ["🧡", "coracao laranja"], ["💛", "coracao amarelo"], ["💚", "coracao verde"], ["💙", "coracao azul"],
      ["💜", "coracao roxo"], ["🖤", "coracao preto"], ["🤍", "coracao branco"], ["💔", "coracao partido"], ["❤️‍🔥", "coracao em chamas"],
      ["💕", "coracoes"], ["💖", "coracao brilhante"], ["✨", "brilho"], ["⭐", "estrela"], ["🔥", "fogo top"],
      ["💯", "cem perfeito"], ["✅", "certo feito"], ["❌", "errado nao"], ["⚠️", "atencao aviso"], ["❓", "pergunta"],
    ],
  },
  {
    chave: "negocios",
    titulo: "Negócios",
    icone: Lightbulb,
    emojis: [
      ["💡", "ideia lampada"], ["🚀", "foguete lancamento startup"], ["📈", "grafico crescimento"], ["📉", "grafico queda"], ["📊", "grafico barras dados"],
      ["💰", "dinheiro saco"], ["💸", "dinheiro voando"], ["🪙", "moeda"], ["💳", "cartao"], ["🏦", "banco"],
      ["💼", "maleta trabalho"], ["📝", "anotacao contrato"], ["📄", "documento"], ["📎", "clipe anexo"], ["📌", "alfinete fixar"],
      ["📅", "calendario data"], ["⏰", "alarme prazo"], ["🎯", "alvo meta"], ["🏆", "trofeu vitoria"], ["🥇", "medalha primeiro"],
      ["🤖", "robo ia"], ["💻", "computador"], ["📱", "celular"], ["🌎", "mundo"], ["🌱", "broto crescimento sustentavel"],
    ],
  },
  {
    chave: "festa",
    titulo: "Celebração",
    icone: PartyPopper,
    emojis: [
      ["🎉", "festa confete parabens"], ["🎊", "confete"], ["🥂", "brinde"], ["🍾", "champanhe"], ["🎁", "presente"],
      ["🎂", "bolo aniversario"], ["☕", "cafe"], ["🍕", "pizza"], ["🍻", "cerveja brinde"], ["⚽", "futebol"],
      ["🎵", "musica"], ["📸", "foto camera"], ["✈️", "aviao viagem"], ["🏠", "casa"], ["😺", "gato"],
    ],
  },
];

const CHAVE_RECENTES = "pitcherx:emojis-recentes";

function lerRecentes(): string[] {
  try {
    const v = JSON.parse(window.localStorage.getItem(CHAVE_RECENTES) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, 16) : [];
  } catch {
    return [];
  }
}

function lembrar(emoji: string) {
  try {
    const lista = [emoji, ...lerRecentes().filter((e) => e !== emoji)].slice(0, 16);
    window.localStorage.setItem(CHAVE_RECENTES, JSON.stringify(lista));
  } catch {
    /* armazenamento indisponível: só não guarda os recentes */
  }
}

/**
 * Painel de emojis (sem biblioteca externa). Fecha com Esc ou clicando fora. `posicao` define
 * para que lado ele abre em relação ao botão.
 */
export default function SeletorEmoji({
  aberto,
  onEscolher,
  onFechar,
  className = "",
}: {
  aberto: boolean;
  onEscolher: (emoji: string) => void;
  onFechar: () => void;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // O seletor é montado ao abrir e desmontado ao fechar: o estado inicial já é o de "aberto agora".
  const [busca, setBusca] = useState("");
  const [recentes] = useState<string[]>(() => (typeof window === "undefined" ? [] : lerRecentes()));
  const [aba, setAba] = useState("recentes");

  const fecharRef = useRef(onFechar);
  useEffect(() => {
    fecharRef.current = onFechar;
  }, [onFechar]);

  useEffect(() => {
    if (!aberto) return;
    function fechar(e: MouseEvent | KeyboardEvent) {
      if (e instanceof KeyboardEvent) {
        if (e.key === "Escape") fecharRef.current();
        return;
      }
      if (ref.current && !ref.current.contains(e.target as Node)) fecharRef.current();
    }
    document.addEventListener("mousedown", fechar);
    document.addEventListener("keydown", fechar);
    return () => {
      document.removeEventListener("mousedown", fechar);
      document.removeEventListener("keydown", fechar);
    };
  }, [aberto]);

  const encontrados = useMemo(() => {
    const termo = busca
      .trim()
      .toLocaleLowerCase("pt-BR")
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "");
    if (!termo) return null;
    return CATEGORIAS.flatMap((c) => c.emojis).filter(([, palavras]) => palavras.includes(termo)).map(([e]) => e);
  }, [busca]);

  if (!aberto) return null;

  function escolher(emoji: string) {
    lembrar(emoji);
    onEscolher(emoji);
  }

  const abas = [
    { chave: "recentes", titulo: "Recentes", icone: Clock3 },
    ...CATEGORIAS.map((c) => ({ chave: c.chave, titulo: c.titulo, icone: c.icone })),
  ];
  const lista =
    encontrados ??
    (aba === "recentes" ? (recentes.length ? recentes : REACOES_RAPIDAS) : (CATEGORIAS.find((c) => c.chave === aba)?.emojis ?? []).map(([e]) => e));

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label="Escolher emoji"
      className={`mx-surgir z-30 w-[min(20rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-popover ${className}`}
    >
      <div className="border-b border-ink-100 p-2">
        <label className="relative block">
          <span className="sr-only">Buscar emoji</span>
          <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-400" aria-hidden="true" />
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar emoji (ex.: ideia, festa)"
            className="w-full rounded-lg bg-ink-50 py-1.5 pl-8 pr-2 text-[13px] text-ink-900 outline-none placeholder:text-ink-400 focus:bg-white focus:ring-2 focus:ring-brand-200"
            autoFocus
          />
        </label>
      </div>
      {!encontrados && (
        <div className="flex border-b border-ink-100 px-1" role="tablist" aria-label="Categorias">
          {abas.map(({ chave, titulo, icone: Icone }) => (
            <button
              key={chave}
              type="button"
              role="tab"
              aria-selected={aba === chave}
              title={titulo}
              onClick={() => setAba(chave)}
              className={`flex flex-1 justify-center border-b-2 py-2 transition-colors ${
                aba === chave ? "border-brand-600 text-brand-700" : "border-transparent text-ink-400 hover:text-ink-700"
              }`}
            >
              <Icone size={16} aria-hidden="true" />
              <span className="sr-only">{titulo}</span>
            </button>
          ))}
        </div>
      )}
      <div className="mx-rolagem grid h-52 grid-cols-8 content-start gap-0.5 overflow-y-auto p-2" role="listbox" aria-label="Emojis">
        {lista.length === 0 ? (
          <p className="col-span-8 py-6 text-center text-[12.5px] text-ink-500">Nenhum emoji encontrado.</p>
        ) : (
          lista.map((emoji) => (
            <button
              key={emoji}
              type="button"
              role="option"
              aria-selected={false}
              onClick={() => escolher(emoji)}
              className="flex aspect-square items-center justify-center rounded-lg text-[22px] leading-none transition-transform hover:scale-110 hover:bg-ink-50"
              aria-label={emoji}
            >
              {emoji}
            </button>
          ))
        )}
      </div>
    </div>
  );
}
