"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, BadgeCheck, Briefcase, Camera, Check, Loader2, LogOut, MapPin } from "lucide-react";
import Footer from "../../components/Footer";
import { CarregandoSessao } from "../../components/PageShell";
import Alerta from "../../components/ui/Alerta";
import { cls } from "../../components/ui/estilos";
import CampoFotoPerfil from "../../components/perfil/CampoFotoPerfil";
import CamposProfissional from "../../components/perfil/CamposProfissional";
import CamposEndereco from "../../components/perfil/CamposEndereco";
import { useAuth } from "../../context/AuthContext";
import { useRequireAuth } from "../../hook/useRequireAuth";
import { useDadosPerfil } from "../../hook/useDadosPerfil";
import { FotoPendente, liberarFoto } from "../../lib/imagemPerfil";
import { caminhoInternoSeguro } from "../../lib/image";
import { cadastroCompleto, exigeInformacoesPessoais, pendenciasDoCadastro } from "../../lib/primeiroAcesso";
import { documentoDoTipoCadastro } from "../../lib/documentosIdentidade";
import {
  CamposEnderecoValor,
  CamposProfissionalValor,
  enderecoIgual,
  enderecoInicial,
  enderecoVazio,
  ErrosEndereco,
  ErrosProfissional,
  profissionalIgual,
  profissionalInicial,
  profissionalVazio,
  validarEndereco,
  validarProfissional,
} from "../../lib/perfil";
import { mensagemErroEtapa, salvarEndereco, salvarFoto, salvarProfissional } from "../../services/perfilEdicao.service";
import { PerfilUsuario } from "../../types/PerfilUsuario";
import { Endereco } from "../../types/Endereco";

const ETAPAS = [
  { chave: "foto", titulo: "Foto", icone: Camera },
  { chave: "profissional", titulo: "Profissional", icone: Briefcase },
  { chave: "localizacao", titulo: "Localização", icone: MapPin },
] as const;

/** Etapas do cadastro já concluídas quando a pessoa chega aqui depois da aprovação. */
const ETAPAS_CONCLUIDAS = ["Dados", "E-mail", "Foto", "Aprovação"];

/**
 * Etapa "Informações pessoais" do cadastro (a última). O cadastro em etapas termina com a
 * administração aprovando a foto de identidade; depois disso, enquanto faltar alguma informação
 * obrigatória, o login e todas as páginas protegidas trazem a pessoa para cá (`?aprovado=1`,
 * ver lib/primeiroAcesso.ts). Contas antigas chegam pela verificação do código
 * (`/auth/verificar-conta?novo=1`).
 *
 * Obrigatório: informações profissionais (CPF/CNPJ e área de atuação) e localização. A foto é
 * opcional. Só depois de salvar as obrigatórias a pessoa segue para a plataforma — não há
 * "Fazer isso depois"; dá para sair da conta.
 * Contas que não precisam da etapa (só de empresa) continuam vendo tudo como opcional.
 */
export default function CompletarCadastroPage() {
  return (
    <Suspense fallback={<CarregandoSessao />}>
      <CompletarCadastroConteudo />
    </Suspense>
  );
}

function CompletarCadastroConteudo() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const aprovado = searchParams.get("aprovado") === "1";
  const destinoPedido = caminhoInternoSeguro(searchParams.get("redirect"));
  const destino = destinoPedido || "/feed";
  // Única página liberada enquanto o cadastro está incompleto.
  const { pronto, usuario } = useRequireAuth("usuario", { permitirCadastroIncompleto: true });
  const { logout, atualizarUsuarioLocal } = useAuth();
  const obrigatorio = !!usuario && exigeInformacoesPessoais(usuario.roles);
  const dados = useDadosPerfil(pronto ? usuario?.idUsuario : null);
  const verificado = useRef(false);

  const carregouSemErro = pronto && !dados.carregando && !dados.erro && !dados.erroEndereco;
  const completo = carregouSemErro && cadastroCompleto(pendenciasDoCadastro(dados));

  // Com os dados do servidor em mãos, decide se a pessoa ainda precisa desta etapa.
  useEffect(() => {
    if (!carregouSemErro || verificado.current) return;
    verificado.current = true;
    if (obrigatorio) {
      atualizarUsuarioLocal({ cadastroCompleto: completo });
      // Já estava tudo salvo (ex.: completou em outro aparelho): segue para onde ia.
      if (completo) router.replace(aprovado || destinoPedido ? destino : "/perfil/editar");
    } else if (dados.perfil) {
      // Quem já tem perfil profissional completa/edita pela página de edição.
      router.replace("/perfil/editar");
    }
  }, [carregouSemErro, obrigatorio, completo, dados.perfil, aprovado, destinoPedido, destino, atualizarUsuarioLocal, router]);

  if (!pronto || !usuario || dados.carregando || (obrigatorio ? completo : dados.perfil && !dados.erro)) return <CarregandoSessao />;

  return (
    <>
      <header className="border-b border-ink-100 bg-white/[0.82] backdrop-blur-[18px]">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <span className="inline-flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-gradient">
              <Image src="/logo.png" alt="" width={17} height={17} className="rounded-full" />
            </span>
            <span className="font-display text-[15px] font-bold tracking-tight text-ink-900">
              Pitcher<span className="text-brand-300">X</span>
            </span>
          </span>
          {obrigatorio ? (
            // Não há como pular a etapa; quem não quiser preencher agora pode sair da conta.
            <button
              type="button"
              onClick={() => logout()}
              className="inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-ink-500 hover:text-ink-900"
            >
              <LogOut size={14} aria-hidden="true" /> Sair
            </button>
          ) : (
            <Link href={destino} className="text-[13.5px] font-semibold text-ink-500 hover:text-ink-900">
              Fazer isso depois
            </Link>
          )}
        </div>
      </header>

      <main className="flex-1 px-4 py-8 sm:py-12">
        <div className="mx-auto w-full max-w-3xl">
          {dados.erro || dados.erroEndereco ? (
            <Alerta titulo="Não foi possível carregar seus dados" onTentarNovamente={dados.recarregar}>
              {dados.erro || dados.erroEndereco}{" "}
              {obrigatorio ? (
                "Tente novamente para concluir o seu cadastro."
              ) : (
                <>
                  Você pode tentar novamente ou{" "}
                  <Link href={destino} className="font-semibold underline">
                    continuar para a plataforma
                  </Link>
                  .
                </>
              )}
            </Alerta>
          ) : (
            <Assistente
              perfilInicial={dados.perfil}
              enderecoInicialApi={dados.endereco}
              aprovado={aprovado}
              obrigatorio={obrigatorio}
              destino={destino}
            />
          )}
        </div>
      </main>

      <Footer />
    </>
  );
}

function Assistente({
  perfilInicial,
  enderecoInicialApi,
  aprovado,
  obrigatorio,
  destino,
}: {
  perfilInicial: PerfilUsuario | null;
  enderecoInicialApi: Endereco | null;
  /** Chegou pelo primeiro acesso depois da aprovação da foto de identidade. */
  aprovado: boolean;
  /** Informações profissionais e localização são obrigatórias para esta conta. */
  obrigatorio: boolean;
  /** Para onde seguir ao concluir (e, quando nada é obrigatório, ao deixar para depois). */
  destino: string;
}) {
  const router = useRouter();
  const { usuario, atualizarUsuarioLocal, recarregarUsuario } = useAuth();

  // O que já estava salvo quando a tela abriu: essas etapas aparecem como concluídas e, se só
  // faltar a localização, o assistente começa por ela.
  const [pendentesIniciais] = useState(() => pendenciasDoCadastro({ perfil: perfilInicial, endereco: enderecoInicialApi }));
  const [etapa, setEtapa] = useState(() => (obrigatorio && !pendentesIniciais.profissional ? 2 : 0));
  const [concluidas, setConcluidas] = useState<Set<number>>(() => {
    const feitas = new Set<number>();
    if (!pendentesIniciais.profissional) feitas.add(1);
    if (!pendentesIniciais.localizacao) feitas.add(2);
    return feitas;
  });
  const [algoSalvo, setAlgoSalvo] = useState(false);

  const [foto, setFoto] = useState<FotoPendente>(null);
  const [perfil, setPerfil] = useState<PerfilUsuario | null>(perfilInicial);
  const [prof, setProf] = useState<CamposProfissionalValor>(() => profissionalInicial(perfilInicial));
  const [endereco, setEndereco] = useState<Endereco | null>(enderecoInicialApi);
  const [end, setEnd] = useState<CamposEnderecoValor>(() => enderecoInicial(enderecoInicialApi));

  const [errosProf, setErrosProf] = useState<ErrosProfissional>({});
  const [errosEnd, setErrosEnd] = useState<ErrosEndereco>({});
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const salvandoRef = useRef(false);
  const tituloRef = useRef<HTMLHeadingElement>(null);

  const fotoRef = useRef<FotoPendente>(null);
  useEffect(() => {
    fotoRef.current = foto;
  }, [foto]);
  useEffect(() => () => liberarFoto(fotoRef.current), []);

  if (!usuario) return null;
  const idUsuario = usuario.idUsuario;
  const ultima = etapa === ETAPAS.length - 1;
  // A etapa atual é obrigatória e ainda não foi salva: não dá para avançar sem preencher.
  const pendentes = pendenciasDoCadastro({ perfil, endereco });
  // Pessoa física informa o CPF; empresa, o CNPJ (contas anteriores à escolha: qualquer um).
  const documento = documentoDoTipoCadastro(usuario.tipoCadastro);
  const nomeDocumento = documento === "CNPJ" ? "o CNPJ da empresa" : documento === "CPF" ? "seu CPF" : "seu CPF ou CNPJ";
  const etapaObrigatoria = obrigatorio && ((etapa === 1 && pendentes.profissional) || (etapa === 2 && pendentes.localizacao));

  function irPara(indice: number) {
    setErro("");
    setEtapa(indice);
    window.scrollTo({ top: 0, behavior: "smooth" });
    window.requestAnimationFrame(() => tituloRef.current?.focus());
  }

  function concluirFluxo(salvouAlgo: boolean) {
    recarregarUsuario().catch(() => undefined);
    if (obrigatorio) {
      // Só se chega aqui com as etapas obrigatórias salvas (nenhuma avança sem isso): libera
      // a plataforma e segue para onde a pessoa ia (o feed, por padrão).
      atualizarUsuarioLocal({ cadastroCompleto: true });
      router.replace(destino);
      return;
    }
    router.replace(salvouAlgo ? "/perfil?salvo=completo" : destino);
  }

  /** O que a etapa atual vai enviar (null = nada preenchido, apenas avança). */
  function etapaTemDados(): boolean {
    if (etapa === 0) return foto?.tipo === "nova";
    // Dados já salvos e não alterados (ex.: voltou uma etapa) não são reenviados.
    if (etapa === 1) return !profissionalVazio(prof) && !(perfil && profissionalIgual(prof, profissionalInicial(perfil)));
    return !enderecoVazio(end) && !(endereco && enderecoIgual(end, enderecoInicial(endereco)));
  }

  async function salvarEContinuar() {
    if (salvandoRef.current) return;
    setErro("");

    if (!etapaTemDados() && !etapaObrigatoria) {
      if (ultima) concluirFluxo(algoSalvo);
      else irPara(etapa + 1);
      return;
    }

    // Validação da etapa atual antes de enviar (numa etapa obrigatória em branco, ela mostra
    // o que falta preencher).
    if (etapa === 1) {
      const e = validarProfissional(prof, documento);
      setErrosProf(e);
      if (Object.keys(e).length > 0) {
        setErro(
          obrigatorio
            ? `Para continuar, informe sua área de atuação e ${documento === "CNPJ" ? "um CNPJ válido" : documento === "CPF" ? "um CPF válido" : "um CPF ou CNPJ válido"}.`
            : "Para salvar suas informações profissionais, preencha os três campos. Se preferir, deixe todos em branco e continue."
        );
        return;
      }
    }
    if (etapa === 2) {
      const e = validarEndereco(end);
      setErrosEnd(e);
      if (Object.keys(e).length > 0) {
        setErro(
          obrigatorio
            ? "Para concluir o cadastro, preencha todos os campos da localização."
            : "Para salvar sua localização, preencha todos os campos. Se preferir, deixe todos em branco e conclua."
        );
        return;
      }
    }

    salvandoRef.current = true;
    setSalvando(true);
    try {
      if (etapa === 0 && foto?.tipo === "nova") {
        const url = await salvarFoto(idUsuario, foto);
        atualizarUsuarioLocal({ urlImagemUsuario: url });
        liberarFoto(foto);
        setFoto(null);
      } else if (etapa === 1) {
        const salvo = await salvarProfissional(idUsuario, perfil, prof);
        setPerfil(salvo);
        setProf(profissionalInicial(salvo));
      } else if (etapa === 2) {
        const salvo = await salvarEndereco(idUsuario, endereco, end);
        setEndereco(salvo);
        setEnd(enderecoInicial(salvo));
      }
      setAlgoSalvo(true);
      setConcluidas((c) => new Set(c).add(etapa));
      if (ultima) concluirFluxo(true);
      else irPara(etapa + 1);
    } catch (error) {
      const chave = etapa === 0 ? "foto" : etapa === 1 ? "profissional" : "endereco";
      setErro(mensagemErroEtapa(chave, error));
    } finally {
      salvandoRef.current = false;
      setSalvando(false);
    }
  }

  const rotuloPrincipal =
    etapaTemDados() || etapaObrigatoria
      ? ultima
        ? "Salvar e concluir"
        : "Salvar e continuar"
      : ultima
      ? "Concluir"
      : obrigatorio
      ? "Continuar"
      : "Continuar sem preencher";

  return (
    <div>
      <div className="text-center">
        {aprovado && (
          <div className="mb-5 flex flex-col items-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5 text-[12.5px] font-bold text-emerald-800">
              <BadgeCheck size={15} aria-hidden="true" /> Identidade aprovada pela administração
            </span>
            <ol className="flex flex-wrap items-center justify-center gap-1.5" aria-label="Etapas do cadastro">
              {ETAPAS_CONCLUIDAS.map((nome) => (
                <li
                  key={nome}
                  className="inline-flex items-center gap-1 rounded-full bg-ink-50 px-2.5 py-1 text-[11.5px] font-semibold text-ink-500"
                >
                  <Check size={12} className="text-emerald-600" aria-hidden="true" /> {nome}
                  <span className="sr-only"> (concluída)</span>
                </li>
              ))}
              <li
                className="inline-flex items-center gap-1 rounded-full bg-brand-600 px-2.5 py-1 text-[11.5px] font-bold text-white shadow-glow"
                aria-current="step"
              >
                Informações pessoais<span className="sr-only"> (etapa atual)</span>
              </li>
            </ol>
          </div>
        )}
        <p className={cls.eyebrow}>
          Olá, {usuario.nomeUsuario.split(" ")[0]}! {aprovado ? "Sua conta está ativa" : "Sua conta foi criada"}
        </p>
        <h1 className="font-display mt-2 text-[1.75rem] font-extrabold leading-tight tracking-[-0.02em] text-ink-900 sm:text-[2.1rem]">
          {aprovado ? "Complete suas informações pessoais" : "Vamos completar seu perfil"}
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-[0.9375rem] leading-[1.65] text-ink-600">
          {obrigatorio
            ? `${aprovado ? "Última etapa do cadastro. " : ""}Para começar a usar o PitcherX, informe ${nomeDocumento}, a área de atuação e a localização. A foto de perfil é opcional.`
            : aprovado
            ? "Última etapa do cadastro. Adicione sua foto, sua área de atuação e sua localização para deixar o perfil pronto para criar conexões e encontrar oportunidades."
            : "Conte um pouco mais sobre você e deixe seu perfil pronto para criar conexões, compartilhar ideias e encontrar novas oportunidades."}
        </p>
      </div>

      {/* Progresso */}
      <ol className="mx-auto mt-8 flex max-w-lg items-center" aria-label="Etapas">
        {ETAPAS.map(({ chave, titulo, icone: Icone }, i) => {
          const atual = i === etapa;
          const feita = concluidas.has(i);
          return (
            <li key={chave} className="flex flex-1 items-center last:flex-none" aria-current={atual ? "step" : undefined}>
              <div className="flex flex-col items-center gap-1.5">
                <span
                  className={`flex h-10 w-10 items-center justify-center rounded-full border-2 transition-colors ${
                    atual
                      ? "border-brand-600 bg-brand-600 text-white shadow-glow"
                      : feita
                      ? "border-brand-600 bg-brand-50 text-brand-700"
                      : "border-ink-200 bg-white text-ink-400"
                  }`}
                >
                  {feita && !atual ? <Check size={17} aria-hidden="true" /> : <Icone size={17} aria-hidden="true" />}
                </span>
                <span className={`text-[12px] font-semibold ${atual ? "text-ink-900" : "text-ink-500"}`}>
                  {titulo}
                  <span className="sr-only">{feita ? " (concluída)" : atual ? " (etapa atual)" : ""}</span>
                </span>
              </div>
              {i < ETAPAS.length - 1 && (
                <span className={`mx-2 mb-6 h-0.5 flex-1 rounded-full ${i < etapa ? "bg-brand-400" : "bg-ink-200"}`} aria-hidden="true" />
              )}
            </li>
          );
        })}
      </ol>
      <p className="mt-2 text-center text-[12.5px] text-ink-400" aria-live="polite">
        Etapa {etapa + 1} de {ETAPAS.length} · {obrigatorio ? "só a foto é opcional" : "tudo aqui é opcional"}
      </p>

      <form
        noValidate
        className={`${cls.card} mt-6 p-5 sm:p-8`}
        onSubmit={(e) => {
          e.preventDefault();
          salvarEContinuar();
        }}
      >
        {etapa === 0 && (
          <>
            <h2 ref={tituloRef} tabIndex={-1} className={`${cls.h2} outline-none`}>
              Adicione uma foto de perfil
            </h2>
            <p className={`${cls.textoSuave} mb-5 mt-1`}>Perfis com foto transmitem mais confiança e são reconhecidos no feed.</p>
            <CampoFotoPerfil
              urlAtual={usuario.urlImagemUsuario}
              nome={usuario.nomeUsuario}
              pendente={foto}
              onChange={setFoto}
              desabilitado={salvando}
              permitirRemover={false}
            />
          </>
        )}

        {etapa === 1 && (
          <>
            <h2 ref={tituloRef} tabIndex={-1} className={`${cls.h2} outline-none`}>
              Informações profissionais
            </h2>
            <p className={`${cls.textoSuave} mb-5 mt-1`}>
              Mostre sua área de atuação para quem procura parceiros e investidores.{" "}
              {obrigatorio
                ? `Obrigatório: área de atuação e ${documento ?? "CPF/CNPJ"}. O LinkedIn é opcional.`
                : `Para salvar, informe a área de atuação e o ${documento ?? "CPF/CNPJ"}; o LinkedIn é opcional.`}
            </p>
            <CamposProfissional
              valor={prof}
              onChange={setProf}
              erros={errosProf}
              desabilitado={salvando}
              prefixoId="cc-prof"
              documento={documento}
            />
          </>
        )}

        {etapa === 2 && (
          <>
            <h2 ref={tituloRef} tabIndex={-1} className={`${cls.h2} outline-none`}>
              Onde você está?
            </h2>
            <p className={`${cls.textoSuave} mb-5 mt-1`}>
              {obrigatorio ? "Obrigatório. " : ""}No seu perfil aparece apenas o estado. O endereço completo não é exibido.
            </p>
            <CamposEndereco valor={end} onChange={setEnd} erros={errosEnd} desabilitado={salvando} prefixoId="cc-end" />
          </>
        )}

        {erro && <Alerta className="mt-6">{erro}</Alerta>}

        <div className="mt-8 flex flex-col-reverse gap-3 border-t border-ink-100 pt-6 sm:flex-row sm:items-center sm:justify-between">
          {etapa > 0 ? (
            <button type="button" onClick={() => irPara(etapa - 1)} disabled={salvando} className={cls.btnContorno}>
              <ArrowLeft size={16} aria-hidden="true" /> Voltar
            </button>
          ) : obrigatorio ? (
            <span aria-hidden="true" />
          ) : (
            <Link href={destino} className={`${cls.btnContorno} sm:!border-transparent sm:!bg-transparent`}>
              Fazer isso depois
            </Link>
          )}
          <button type="submit" disabled={salvando} className={cls.btnPrimario}>
            {salvando ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : null}
            {salvando ? "Salvando…" : rotuloPrincipal}
            {!salvando && !ultima && <ArrowRight size={16} aria-hidden="true" />}
          </button>
        </div>
      </form>
    </div>
  );
}
