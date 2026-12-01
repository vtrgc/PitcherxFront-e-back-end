"use client";

import CabecalhoPagina, { estiloCabecalho } from "../../components/ui/CabecalhoPagina";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Building2, Check, FileCheck2, Files, Loader2, RefreshCw, UserRound, X } from "lucide-react";

import EmptyState from "../../components/EmptyState";
import GaleriaDocumentos from "../../components/identidade/GaleriaDocumentos";
import Alerta from "../../components/ui/Alerta";
import Avatar from "../../components/ui/Avatar";
import Modal from "../../components/ui/Modal";
import { cls } from "../../components/ui/estilos";
import { useFeedback } from "../../components/ui/FeedbackProvider";
import { useRequireAdmin } from "../../hook/useRequireAdmin";
import { ApiError, mensagemErro } from "../../lib/api";
import { formatarDataHora } from "../../lib/date";
import { rotuloTipoCadastro } from "../../lib/documentosIdentidade";
import { resolverUrlImagem } from "../../lib/image";
import { analisarIdentidade, ativarDesativarUsuario, listarIdentidadesPendentes } from "../../services/usuario.service";
import { rotuloNivel } from "../../services/nivelConta.service";
import { IdentidadePendente } from "../../types/Usuario";

const TAMANHO_LOTE = 100;
const POR_PAGINA = 10;

type FiltroTipo = "TODOS" | "PESSOA_FISICA" | "EMPRESA";

/** Lê todas as páginas da fila (a busca e os filtros acontecem na tela). */
async function listarTodasPendentes(): Promise<IdentidadePendente[]> {
  const todos: IdentidadePendente[] = [];
  for (let pagina = 0; pagina < 50; pagina++) {
    const r = await listarIdentidadesPendentes(pagina, TAMANHO_LOTE);
    todos.push(...r.itens);
    if (r.ultima || r.itens.length === 0) break;
  }
  return todos;
}

/** Data do envio atual (todos os arquivos de um envio têm a mesma). */
function dataDoEnvio(u: IdentidadePendente): string | null {
  return u.documentos.find((d) => d.dataEnvio)?.dataEnvio ?? null;
}

/**
 * Análise de identidade (admin): GET /usuario/admin/identidade-pendentes (paginado no servidor,
 * já com o tipo de cadastro e os documentos de cada conta) e POST /usuario/admin/analise-identidade/{id}.
 * Aprovar ativa a conta (o login só funciona com a conta ativa); reprovar exige justificativa,
 * enviada por e-mail e notificação, e a pessoa pode reenviar os documentos (até 5 envios).
 * Os documentos são privados: a galeria os baixa com o token do administrador.
 *
 * Se a aprovação falhar no servidor, a tela ainda oferece ativar a conta por
 * PUT /usuario/ativar-desativar/{id} (o status da identidade continua "pendente").
 */
export default function AdminIdentidadesPage() {
  const { pronto } = useRequireAdmin();
  const { notificar, confirmar } = useFeedback();
  const [pagina, setPagina] = useState(0);
  const [itens, setItens] = useState<IdentidadePendente[]>([]);
  const [busca, setBusca] = useState("");
  const [filtroTipo, setFiltroTipo] = useState<FiltroTipo>("TODOS");
  const [somenteInativas, setSomenteInativas] = useState(true);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState("");
  const [processando, setProcessando] = useState<number | null>(null);
  const [reprovando, setReprovando] = useState<IdentidadePendente | null>(null);
  const [justificativa, setJustificativa] = useState("");
  const [erroReprovacao, setErroReprovacao] = useState("");

  const carregar = useCallback(async () => {
    setLoading(true);
    setErro("");
    try {
      // Mais antigos primeiro: a fila é atendida na ordem de chegada.
      setItens((await listarTodasPendentes()).sort((a, b) => a.idUsuario - b.idUsuario));
    } catch (e) {
      setErro(mensagemErro(e, "Não foi possível carregar as identidades pendentes."));
    } finally {
      setLoading(false);
    }
  }, []);

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return itens.filter(
      (u) =>
        (!somenteInativas || !u.active) &&
        (filtroTipo === "TODOS" || u.tipoCadastro === filtroTipo) &&
        (!termo || `${u.nomeUsuario} ${u.emailUsuario}`.toLowerCase().includes(termo))
    );
  }, [itens, busca, somenteInativas, filtroTipo]);
  const contagem = useMemo(
    () => ({
      PESSOA_FISICA: itens.filter((u) => u.tipoCadastro === "PESSOA_FISICA").length,
      EMPRESA: itens.filter((u) => u.tipoCadastro === "EMPRESA").length,
    }),
    [itens]
  );
  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA));
  const paginaAtual = Math.min(pagina, totalPaginas - 1);
  const visiveis = filtrados.slice(paginaAtual * POR_PAGINA, (paginaAtual + 1) * POR_PAGINA);

  useEffect(() => {
    if (pronto) carregar();
  }, [pronto, carregar]);

  async function aprovar(u: IdentidadePendente) {
    const semDocumentos = u.documentos.length === 0 && !u.urlComprovanteIdentidade;
    const tipo = rotuloTipoCadastro(u.tipoCadastro);
    const ok = await confirmar(
      semDocumentos
        ? `${u.nomeUsuario} ainda não enviou documentos. Aprovar mesmo assim? A conta será ativada.`
        : `Aprovar a identidade de ${u.nomeUsuario}${tipo ? ` (${tipo.toLowerCase()})` : ""}? A conta será ativada e, ao entrar, a pessoa completa o cadastro com ${
            u.tipoCadastro === "EMPRESA" ? "o CNPJ" : u.tipoCadastro === "PESSOA_FISICA" ? "o CPF" : "o CPF ou CNPJ"
          } e as demais informações obrigatórias.`,
      { titulo: "Aprovar identidade", confirmarLabel: "Aprovar" }
    );
    if (!ok) return;
    setProcessando(u.idUsuario);
    try {
      await analisarIdentidade(u.idUsuario, "APROVADA");
      notificar("Identidade aprovada e conta ativada.", "sucesso");
      await carregar();
    } catch (e) {
      if (e instanceof ApiError && e.status >= 500 && !u.active) {
        const ativar = await confirmar(
          "O servidor não concluiu a aprovação e a análise foi desfeita. Deseja ativar a conta diretamente para que o usuário consiga entrar? A identidade continuará como pendente.",
          { titulo: "Ativar conta", confirmarLabel: "Ativar conta" }
        );
        if (ativar) {
          try {
            const atualizado = await ativarDesativarUsuario(u.idUsuario);
            setItens((l) => l.map((x) => (x.idUsuario === u.idUsuario ? { ...x, active: atualizado.active } : x)));
            notificar("Conta ativada. O usuário já pode entrar.", "sucesso");
          } catch (e2) {
            notificar(mensagemErro(e2, "Não foi possível ativar a conta."));
          }
        }
      } else {
        notificar(mensagemErro(e, "Não foi possível aprovar a identidade."));
      }
    } finally {
      setProcessando(null);
    }
  }

  async function confirmarReprovacao() {
    if (!reprovando) return;
    if (!justificativa.trim()) {
      setErroReprovacao("Informe o motivo da reprovação.");
      return;
    }
    setProcessando(reprovando.idUsuario);
    setErroReprovacao("");
    try {
      await analisarIdentidade(reprovando.idUsuario, "REPROVADA", justificativa);
      notificar("Identidade reprovada. O usuário foi avisado por e-mail e notificação.", "sucesso");
      setReprovando(null);
      await carregar();
    } catch (e) {
      setErroReprovacao(mensagemErro(e, "O servidor não concluiu a reprovação e a análise foi desfeita. A conta continua inativa; tente novamente."));
    } finally {
      setProcessando(null);
    }
  }

  const FILTROS: { valor: FiltroTipo; rotulo: string; total?: number }[] = [
    { valor: "TODOS", rotulo: "Todos" },
    { valor: "PESSOA_FISICA", rotulo: "Pessoa física", total: contagem.PESSOA_FISICA },
    { valor: "EMPRESA", rotulo: "Empresa", total: contagem.EMPRESA },
  ];

  return (
    <>
      <CabecalhoPagina
        icone={FileCheck2}
        rotulo="Administração"
        titulo="Análise de identidade"
        descricao="Contas novas ficam inativas até a identidade ser aprovada. Confira os documentos enviados (pessoa física: RG ou CNH; empresa: cartão CNPJ, contrato social e outros) e aprove — a conta é ativada — ou reprove com justificativa (o usuário pode reenviar até 5 vezes)."
        acoes={
          <button type="button" onClick={carregar} disabled={loading} className={estiloCabecalho.botaoContorno}>
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} aria-hidden="true" /> Atualizar
          </button>
        }
      />

      <div className={`${cls.card} flex flex-wrap items-center gap-3 p-3`}>
        <label htmlFor="busca-identidades" className="sr-only">
          Buscar por nome ou e-mail
        </label>
        <input
          id="busca-identidades"
          type="search"
          value={busca}
          onChange={(e) => {
            setBusca(e.target.value);
            setPagina(0);
          }}
          placeholder="Buscar por nome ou e-mail"
          className={`${cls.input} min-w-[200px] flex-1 !py-2.5`}
        />
        <div role="group" aria-label="Filtrar por tipo de cadastro" className="inline-flex rounded-xl bg-ink-50 p-1">
          {FILTROS.map((f) => (
            <button
              key={f.valor}
              type="button"
              aria-pressed={filtroTipo === f.valor}
              onClick={() => {
                setFiltroTipo(f.valor);
                setPagina(0);
              }}
              className={`rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${
                filtroTipo === f.valor ? "bg-white text-ink-900 shadow-sm" : "text-ink-500 hover:text-ink-900"
              }`}
            >
              {f.rotulo}
              {f.total !== undefined && <span className="ml-1 tabular-nums text-ink-400">{f.total}</span>}
            </button>
          ))}
        </div>
        <label className="inline-flex items-center gap-2 text-[13.5px] font-medium text-ink-700">
          <input
            type="checkbox"
            checked={somenteInativas}
            onChange={(e) => {
              setSomenteInativas(e.target.checked);
              setPagina(0);
            }}
            className="h-4 w-4 accent-brand-600"
          />
          Somente contas ainda inativas
        </label>
        <span className="text-[12.5px] text-ink-500">
          {filtrados.length} de {itens.length} na fila
        </span>
      </div>

      {erro && !loading && <Alerta onTentarNovamente={carregar}>{erro}</Alerta>}

      {loading ? (
        <div className="grid gap-4 xl:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={`${cls.skeleton} h-72 rounded-2xl`} />
          ))}
        </div>
      ) : erro ? null : filtrados.length === 0 ? (
        <div className={cls.card}>
          <EmptyState
            icon={FileCheck2}
            title={itens.length === 0 ? "Nenhuma identidade pendente" : "Nada encontrado"}
            description={itens.length === 0 ? "Todas as contas já foram analisadas." : "Ajuste a busca ou os filtros."}
          />
        </div>
      ) : (
        <>
          <ul className="grid gap-4 xl:grid-cols-2">
            {visiveis.map((u) => {
              const ocupado = processando === u.idUsuario;
              const tipo = rotuloTipoCadastro(u.tipoCadastro);
              const IconeTipo = u.tipoCadastro === "EMPRESA" ? Building2 : UserRound;
              const fotoAntiga = resolverUrlImagem(u.urlComprovanteIdentidade);
              const enviadoEm = dataDoEnvio(u);
              return (
                <li key={u.idUsuario} className={`${cls.card} flex flex-col p-5`}>
                  <div className="flex items-start gap-3">
                    <Avatar url={u.urlImagemUsuario} nome={u.nomeUsuario} tamanho={44} />
                    <div className="min-w-0 flex-1">
                      <Link href={`/perfil/${u.idUsuario}`} className="block truncate font-display text-[15px] font-bold text-ink-900 hover:underline">
                        {u.nomeUsuario}
                      </Link>
                      <p className="truncate text-[12.5px] text-ink-500">{u.emailUsuario}</p>
                    </div>
                    {tipo ? (
                      <span className={`${cls.chip} shrink-0`}>
                        <IconeTipo size={13} aria-hidden="true" /> {tipo}
                      </span>
                    ) : (
                      <span className={`${cls.chipInativo} shrink-0`}>Tipo não informado</span>
                    )}
                  </div>

                  <p className="mt-3 text-[12.5px] text-ink-500">
                    {u.active ? "Conta ativa" : "Conta inativa"} · nível {rotuloNivel(u.nivelConta?.nome)} · {u.tentativasIdentidade ?? 0} envio(s)
                    {enviadoEm ? ` · último em ${formatarDataHora(enviadoEm)}` : ""}
                  </p>

                  <div className="mt-3">
                    {u.documentos.length > 0 ? (
                      <>
                        <p className="mb-2 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-ink-700">
                          <Files size={14} className="text-brand-600" aria-hidden="true" />
                          {u.documentos.length} {u.documentos.length === 1 ? "documento enviado" : "documentos enviados"}
                        </p>
                        <GaleriaDocumentos idUsuario={u.idUsuario} documentos={u.documentos} titular={u.nomeUsuario} />
                      </>
                    ) : fotoAntiga ? (
                      <a href={fotoAntiga} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-xl border border-ink-100 bg-ink-25">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={fotoAntiga} alt={`Foto de verificação de ${u.nomeUsuario} (envio anterior aos documentos)`} className="h-40 w-full object-contain" />
                      </a>
                    ) : (
                      <p className="rounded-xl border border-dashed border-ink-200 px-3 py-4 text-center text-[12.5px] text-ink-500">
                        Nenhum documento enviado ainda.
                      </p>
                    )}
                  </div>

                  <div className="mt-auto flex flex-wrap gap-2 pt-4">
                    <button type="button" onClick={() => aprovar(u)} disabled={processando !== null} className={`${cls.btnPrimario} !text-[13px]`}>
                      {ocupado ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Check size={15} aria-hidden="true" />}
                      Aprovar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReprovando(u);
                        setJustificativa("");
                        setErroReprovacao("");
                      }}
                      disabled={processando !== null}
                      className={`${cls.btnPerigo} !text-[13px]`}
                    >
                      <X size={15} aria-hidden="true" /> Reprovar
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          {totalPaginas > 1 && (
            <div className="flex items-center justify-between gap-3 text-[13px] text-ink-500">
              <span>
                {filtrados.length} na lista · página {paginaAtual + 1} de {totalPaginas}
              </span>
              <div className="flex gap-2">
                <button type="button" onClick={() => setPagina(Math.max(0, paginaAtual - 1))} disabled={paginaAtual === 0} className={`${cls.btnContorno} !text-[13px]`}>
                  Anterior
                </button>
                <button
                  type="button"
                  onClick={() => setPagina(paginaAtual + 1)}
                  disabled={paginaAtual + 1 >= totalPaginas}
                  className={`${cls.btnContorno} !text-[13px]`}
                >
                  Próxima
                </button>
              </div>
            </div>
          )}
        </>
      )}

      <Modal
        aberto={!!reprovando}
        titulo={`Reprovar identidade de ${reprovando?.nomeUsuario ?? ""}`}
        descricao="O motivo é enviado ao usuário por e-mail e notificação. Ele poderá enviar novos documentos."
        onFechar={() => setReprovando(null)}
        ocupado={processando !== null}
      >
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (processando === null) confirmarReprovacao();
          }}
        >
          {erroReprovacao && <Alerta className="mb-3">{erroReprovacao}</Alerta>}
          <label htmlFor="reprovacao-motivo" className={cls.label}>
            Motivo *
          </label>
          <textarea
            id="reprovacao-motivo"
            value={justificativa}
            maxLength={1000}
            rows={4}
            onChange={(e) => setJustificativa(e.target.value)}
            placeholder={
              reprovando?.tipoCadastro === "EMPRESA"
                ? "Ex.: cartão CNPJ ilegível, contrato social incompleto, razão social diferente do cadastro..."
                : "Ex.: documento ilegível, falta o verso do RG, dados divergentes do cadastro..."
            }
            className={`${cls.input} resize-y`}
          />
          <div className="mt-4 flex flex-wrap justify-end gap-2.5">
            <button type="button" onClick={() => setReprovando(null)} disabled={processando !== null} className={cls.btnSecundario}>
              Cancelar
            </button>
            <button type="submit" disabled={processando !== null} className={cls.btnPerigo}>
              {processando !== null ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <X size={15} aria-hidden="true" />}
              Reprovar
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
