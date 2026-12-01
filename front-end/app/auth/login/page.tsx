"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, Mail } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { ApiError, NetworkError } from "../../lib/api";
import { caminhoInternoSeguro } from "../../lib/image";
import { PARAMETRO_OUTRA_CONTA } from "../../lib/sessaoAba";
import { etapaPendenteDoErro } from "../../services/usuario.service";
import { caminhoCompletarCadastro, exigeInformacoesPessoais } from "../../lib/primeiroAcesso";
import AuthShell from "../../components/auth/AuthShell";
import AuthField from "../../components/auth/AuthField";
import AuthButton from "../../components/auth/AuthButton";
import AuthAlert from "../../components/auth/AuthAlert";
import FluxoCadastro, { EtapaFluxo } from "../../components/auth/FluxoCadastro";

export default function Login() {
  return (
    <Suspense fallback={<AuthShell>{null}</AuthShell>}>
      <LoginConteudo />
    </Suspense>
  );
}

function LoginConteudo() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login, usuario: usuarioLogado, isAuthenticated, isAdmin, isLoading } = useAuth();

  const destino = caminhoInternoSeguro(searchParams.get("redirect"));
  const sessaoExpirada = searchParams.get("expirada") === "1";
  const acabouDeCadastrar = searchParams.get("cadastro") === "1";
  const outraConta = searchParams.get(PARAMETRO_OUTRA_CONTA) === "1";

  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState("");
  // Conta que parou no meio do cadastro: retoma a etapa que falta (código, foto ou aprovação).
  const [retomada, setRetomada] = useState<{ etapa: EtapaFluxo; reprovada: boolean } | null>(null);

  // Quem já está logado não precisa ver a tela de login.
  useEffect(() => {
    if (!isLoading && isAuthenticated && !loading) {
      if (usuarioLogado && (!usuarioLogado.isActive || usuarioLogado.verificado === false))
        router.replace(usuarioLogado.verificado === false ? "/auth/verificar-conta?novo=1" : "/auth/verificar-conta");
      else router.replace(isAdmin ? "/admin" : destino || "/feed");
    }
  }, [isLoading, isAuthenticated, isAdmin, destino, router, loading, usuarioLogado]);

  async function handleEntrar() {
    if (!email.trim() || !senha) {
      setErro("Preencha e-mail e senha.");
      return;
    }

    setErro("");
    setLoading(true);

    try {
      const usuario = await login({ emailUsuario: email.trim(), senhaUsuario: senha });

      if (!usuario.isActive) {
        // Conta desativada pelo administrador com uma sessão antiga: a tela de verificação explica.
        const query = destino ? `?redirect=${encodeURIComponent(destino)}` : "";
        router.replace(`/auth/verificar-conta${query}`);
        return;
      }

      if (usuario.verificado === false) {
        // Contas antigas, ativadas antes do cadastro em etapas: o código ainda é pedido no 1º acesso.
        const params = new URLSearchParams({ novo: "1" });
        if (destino) params.set("redirect", destino);
        router.replace(`/auth/verificar-conta?${params.toString()}`);
        return;
      }

      const admin = usuario.roles?.includes("ADMIN");
      // Depois da aprovação da foto: enquanto faltar alguma informação obrigatória do perfil
      // (CPF/CNPJ, área de atuação, localização), a pessoa completa o cadastro antes do feed.
      // O login já consultou a API; se a consulta falhou, a tela de completar cadastro tenta de novo.
      if (exigeInformacoesPessoais(usuario.roles) && usuario.cadastroCompleto !== true) {
        router.replace(caminhoCompletarCadastro(destino));
        return;
      }
      router.replace(admin ? "/admin" : destino || "/feed");
    } catch (error) {
      // A senha conferiu, mas a conta ainda não está ativa: o backend diz em que etapa do
      // cadastro ela parou, e a pessoa continua de lá.
      const pendente = etapaPendenteDoErro(error);
      if (pendente === "CONTA_DESATIVADA") {
        setErro("Esta conta está desativada. Fale com um administrador da plataforma.");
      } else if (pendente) {
        setRetomada({
          etapa: pendente === "EMAIL_NAO_VERIFICADO" ? "email" : pendente === "IDENTIDADE_EM_ANALISE" ? "aguardando" : "documentos",
          reprovada: pendente === "IDENTIDADE_REPROVADA",
        });
      } else if (error instanceof ApiError && (error.status === 400 || error.status === 404 || error.status === 401)) {
        // O backend diferencia "e-mail inexistente" (404) de "senha errada" (400);
        // mostramos a mesma mensagem para não revelar quais e-mails têm conta.
        setErro("E-mail ou senha inválidos.");
      } else if (error instanceof ApiError || error instanceof NetworkError) {
        setErro(error.message);
      } else {
        setErro("Não foi possível conectar ao servidor.");
      }
      setLoading(false);
    }
  }

  if (retomada) {
    return (
      <AuthShell>
        <FluxoCadastro
          email={email.trim().toLowerCase()}
          senha={senha}
          etapaInicial={retomada.etapa}
          fotoReprovada={retomada.reprovada}
          retomada
        />
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <div className="ax-form">
        <h1 className="ax-title">{outraConta ? "Entrar com outra conta" : "Bem-vindo de volta!"}</h1>
        <p className="ax-lead">
          {outraConta
            ? "Esta aba terá a própria sessão: as outras abas continuam na conta em que estão."
            : "Entre na sua conta e continue acompanhando suas ideias e conexões."}
        </p>

        {/* noValidate: validação própria, com mensagens em português */}
        <form
          noValidate
          className="ax-fields"
          onSubmit={(e) => {
            e.preventDefault();
            if (!loading) handleEntrar();
          }}
        >
          {sessaoExpirada && !erro && (
            <AuthAlert variant="success">Sua sessão expirou. Entre novamente para continuar.</AuthAlert>
          )}
          {acabouDeCadastrar && !erro && (
            <AuthAlert variant="success">
              Cadastro enviado! Sua conta será ativada assim que a administração aprovar a sua foto. Você recebe um e-mail.
            </AuthAlert>
          )}
          {erro && <AuthAlert>{erro}</AuthAlert>}

          <AuthField
            label="E-mail"
            type="email"
            name="email"
            placeholder="voce@exemplo.com"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            inputMode="email"
            icon={<Mail size={18} />}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={!!erro && !email.trim()}
          />

          <AuthField
            label="Senha"
            type="password"
            name="password"
            placeholder="Digite sua senha"
            autoComplete="current-password"
            icon={<Lock size={18} />}
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            aria-invalid={!!erro && !senha}
          />

          <div className="ax-row-end">
            <Link href="/auth/esqueci-senha" className="ax-link ax-link--sm">
              Esqueceu sua senha?
            </Link>
          </div>

          <AuthButton loading={loading} loadingLabel="Entrando...">
            Entrar
          </AuthButton>
        </form>

        <p className="ax-switch">
          Ainda não tem uma conta?{" "}
          <Link href="/auth/cadastro" className="ax-link">
            Criar conta
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
