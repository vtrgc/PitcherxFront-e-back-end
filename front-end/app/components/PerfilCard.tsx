"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowRight, Inbox, UserPlus } from "lucide-react";
import { useAuth, type AuthUser } from "../context/AuthContext";
import { useContadoresConexao, useMinhasConexoes } from "../hook/useConexao";
import { listarPerfisUsuario } from "../services/perfilUsuario.service";
import { PerfilUsuario } from "../types/PerfilUsuario";
import { nomeAreaAtuacao } from "../lib/perfil";
import BotaoConexao from "./conexao/BotaoConexao";
import Avatar from "./ui/Avatar";
import { useUsuario } from "../hook/useUsuario";

const CONSULTA_XL = "(min-width: 1280px)";

/** true quando a coluna lateral (visível a partir de xl) está na tela. */
function useColunaVisivel() {
  return useSyncExternalStore(
    (avisar) => {
      const mq = window.matchMedia(CONSULTA_XL);
      mq.addEventListener("change", avisar);
      return () => mq.removeEventListener("change", avisar);
    },
    () => window.matchMedia(CONSULTA_XL).matches,
    () => false
  );
}

/** Coluna lateral das páginas sociais: resumo do perfil, rede e sugestões (dados reais da API). */
export default function PerfilCard() {
  const visivel = useColunaVisivel();
  const { usuario } = useAuth();

  return (
    <section aria-label="Seu perfil" className="space-y-4">
      {visivel && usuario ? <Rede usuario={usuario} /> : <CartaoResumo usuario={usuario} />}
    </section>
  );
}

/** Cartão do topo: faixa roxa, foto, nome, e-mail e (quando houver) os contadores. */
function CartaoResumo({ usuario, children }: { usuario: AuthUser | null; children?: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-2xl border border-ink-100 bg-white">
      <div aria-hidden="true" className="h-14 bg-brand-gradient" />
      <div className="-mt-8 px-4 pb-4">
        <Avatar
          url={usuario?.urlImagemUsuario}
          nome={usuario?.nomeUsuario}
          tamanho={60}
          className="rounded-full border-[3px] border-white object-cover shadow-sm"
        />
        <h2 className="font-display mt-2 truncate text-[15px] font-bold text-ink-900">{usuario?.nomeUsuario}</h2>
        <p className="truncate text-[12px] text-ink-400">{usuario?.emailUsuario}</p>

        {children}

        <Link
          href={usuario ? `/perfil/${usuario.idUsuario}` : "/perfil"}
          className="mt-4 flex items-center justify-center gap-1.5 rounded-xl bg-brand-50 px-3 py-2.5 text-[13px] font-bold text-brand-700 transition-colors hover:bg-brand-600 hover:text-white"
        >
          Ver meu perfil público <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}

function Rede({ usuario }: { usuario: AuthUser }) {
  const idUsuario = usuario.idUsuario;
  const contadores = useContadoresConexao(idUsuario);
  const conexoes = useMinhasConexoes();
  const [perfis, setPerfis] = useState<PerfilUsuario[] | null>(null);

  useEffect(() => {
    let ativo = true;
    listarPerfisUsuario()
      .then((lista) => ativo && setPerfis(lista ?? []))
      .catch(() => ativo && setPerfis([]));
    return () => {
      ativo = false;
    };
  }, []);

  // Sugestões: pessoas com perfil profissional que eu ainda não sigo nem solicitei.
  const sugestoes = useMemo(() => {
    if (!perfis || conexoes.carregando) return [];
    return perfis
      .filter((p) => {
        const id = p.usuario.idUsuario;
        const rel = conexoes.relacaoCom(id);
        return id !== idUsuario && !rel.euSigo && !rel.solicitacaoEnviada;
      })
      .sort((a, b) => b.idPerfilUsuario - a.idPerfilUsuario)
      .slice(0, 4);
  }, [perfis, conexoes, idUsuario]);

  const pendentes = conexoes.recebidas.length;

  return (
    <>
      <CartaoResumo usuario={usuario}>
        <div className="mt-4 grid grid-cols-2 divide-x divide-ink-100 rounded-xl border border-ink-100 bg-ink-25">
          <Link href="/conexoes?aba=seguidores" className="rounded-l-xl px-3 py-2.5 text-center transition-colors hover:bg-brand-50">
            <span className="block font-display text-[1.1rem] font-extrabold text-ink-900">{contadores.seguidores ?? "—"}</span>
            <span className="block text-[11.5px] text-ink-500">Seguidores</span>
          </Link>
          <Link href="/conexoes?aba=seguindo" className="rounded-r-xl px-3 py-2.5 text-center transition-colors hover:bg-brand-50">
            <span className="block font-display text-[1.1rem] font-extrabold text-ink-900">{contadores.seguindo ?? "—"}</span>
            <span className="block text-[11.5px] text-ink-500">Seguindo</span>
          </Link>
        </div>

        {pendentes > 0 && (
          <Link
            href="/conexoes?aba=recebidas"
            className="mt-3 flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2.5 text-[13px] font-semibold text-amber-800 hover:bg-amber-100"
          >
            <Inbox size={16} aria-hidden="true" />
            {pendentes} solicitaç{pendentes === 1 ? "ão" : "ões"} para responder
          </Link>
        )}
      </CartaoResumo>

      <div className="rounded-2xl border border-ink-100 bg-white p-4">
      <p className="flex items-center gap-2 text-[13px] font-bold text-ink-900">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
          <UserPlus size={14} aria-hidden="true" />
        </span>
        Pessoas para seguir
      </p>
      {perfis === null || conexoes.carregando ? (
        <div className="mt-3 space-y-3" aria-label="Carregando sugestões">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-10 animate-pulse rounded-xl bg-ink-50" />
          ))}
        </div>
      ) : sugestoes.length === 0 ? (
        <p className="mt-2 text-[13px] leading-6 text-ink-500">
          Nenhuma sugestão agora.{" "}
          <Link href="/explorar" className="font-semibold text-brand-700 hover:underline">
            Explore a comunidade
          </Link>
          .
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-ink-100">
          {sugestoes.map((p) => (
            <Sugestao key={p.idPerfilUsuario} perfil={p} conexoes={conexoes} />
          ))}
        </ul>
      )}
      <Link href="/explorar" className="mt-3 block text-center text-[12.5px] font-semibold text-brand-700 hover:underline">
        Ver mais pessoas
      </Link>
      </div>
    </>
  );
}

function Sugestao({ perfil, conexoes }: { perfil: PerfilUsuario; conexoes: ReturnType<typeof useMinhasConexoes> }) {
  const id = perfil.usuario.idUsuario;
  const { usuario } = useUsuario(id);
  const pessoa = { id, nome: perfil.usuario.nomeUsuario };
  return (
    <li className="flex items-center gap-2.5 py-2.5 first:pt-0 last:pb-0">
      <Link href={`/perfil/${id}`} className="flex min-w-0 flex-1 items-center gap-2.5">
        <Avatar url={usuario?.urlImagemUsuario} nome={perfil.usuario.nomeUsuario} tamanho={36} />
        <span className="min-w-0">
          <span className="block truncate text-[13px] font-semibold text-ink-900 hover:underline">{perfil.usuario.nomeUsuario}</span>
          {nomeAreaAtuacao(perfil) && <span className="block truncate text-[11.5px] text-ink-400">{nomeAreaAtuacao(perfil)}</span>}
        </span>
      </Link>
      <BotaoConexao
        compacto
        relacao={conexoes.relacaoCom(id)}
        ocupado={conexoes.ocupado(id)}
        mostrarResposta={false}
        onSeguir={() => conexoes.seguir(pessoa)}
        onDeixarDeSeguir={() => conexoes.deixarDeSeguir(pessoa)}
        onCancelar={() => conexoes.cancelarSolicitacao(pessoa)}
      />
    </li>
  );
}
