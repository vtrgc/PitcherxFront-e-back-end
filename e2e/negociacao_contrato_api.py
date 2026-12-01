"""
Fluxo completo de negociação pela API, com contas diferentes:
proposta -> contraproposta (rejeitar / nova / aceitar) -> termos acordados -> contrato formalizado
-> contrato confirmado pelo criador -> estado final (proposta ACEITA, contrato ACEITE, autor sócio,
valor acordado somado uma única vez ao arrecadado). Também cobre aceite direto, recusa,
permissões, duplicidades, aceites repetidos e confirmação simultânea.

Uso (backend rodando; SMTP de teste gravando em MAILS_LOG para os códigos de verificação):
    BASE_URL=http://localhost:8080 ADMIN_EMAIL=... ADMIN_SENHA=... MAILS_LOG=/caminho/mails.log \
        python3 e2e/negociacao_contrato_api.py

Dados legados (negociação travada no fluxo antigo, corrigida pela migração V53):
    ... python3 e2e/negociacao_contrato_api.py --legado-preparar ARQ.json   (com o backend ANTIGO)
    ... python3 e2e/negociacao_contrato_api.py --legado-verificar ARQ.json  (com o backend NOVO)
"""
import concurrent.futures
import datetime
import email
import json
import os
import re
import sys
import urllib.error
import urllib.request
import uuid

BASE = os.environ.get("BASE_URL", "http://localhost:8080")
ADMIN_EMAIL = os.environ.get("ADMIN_EMAIL")
ADMIN_SENHA = os.environ.get("ADMIN_SENHA")
MAILS_LOG = os.environ.get("MAILS_LOG")
SENHA = "Segura123"
falhas = []
total = 0


def chk(nome, cond, detalhe=""):
    global total
    total += 1
    print(("  ok    " if cond else "  FALHA ") + nome + ("" if cond else f"  -> {detalhe}"))
    if not cond:
        falhas.append(nome)


def req(method, path, token=None, body=None):
    headers = {"Accept": "application/json"}
    data = None
    if body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    if token:
        headers["Authorization"] = "Bearer " + token
    r = urllib.request.Request(BASE + path, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(r, timeout=60) as resp:
            t = resp.read().decode()
            return resp.status, (json.loads(t) if t else None)
    except urllib.error.HTTPError as e:
        t = e.read().decode(errors="ignore")
        try:
            return e.code, json.loads(t)
        except Exception:
            return e.code, t


def codigo_no_email(destinatario):
    if not MAILS_LOG or not os.path.exists(MAILS_LOG):
        return None
    for bruto in reversed(open(MAILS_LOG, encoding="utf-8", errors="ignore").read().split("\n=====\n")):
        if destinatario.lower() not in bruto.lower():
            continue
        m = email.message_from_string(bruto)
        textos = [p.get_payload(decode=True).decode(errors="ignore") for p in (m.walk() if m.is_multipart() else [m]) if p.get_payload(decode=True)]
        achado = re.findall(r"(?<!\d)(\d{6})(?!\d)", " ".join(textos))
        if achado:
            return achado[-1]
    return None


def login(e, senha):
    s, r = req("POST", "/usuario/login", body={"emailUsuario": e, "senhaUsuario": senha})
    return r.get("token") if s == 200 and isinstance(r, dict) else None


sufixo = uuid.uuid4().hex[:6]
adm = login(ADMIN_EMAIL, ADMIN_SENHA)
if not adm:
    sys.exit("Sem login de administrador (ADMIN_EMAIL/ADMIN_SENHA).")


def conta(nome):
    e = f"neg.{nome.split()[0].lower()}.{sufixo}@teste.com"
    s, c = req("POST", "/usuario/cadastro-usuario", body={"nomeUsuario": nome, "emailUsuario": e, "senhaUsuario": SENHA, "telefoneUsuario": "11988887777"})
    assert s == 201, (s, c)
    s, r = req("POST", f"/usuario/admin/analise-identidade/{c['idUsuario']}", adm, {"status": "APROVADA"})
    assert s == 200, (s, r)
    tok = login(e, SENHA)
    cod = codigo_no_email(e)
    if cod:
        req("POST", "/usuario/verificar-conta", tok, {"codigoVerificacao": cod})
    return {"id": c["idUsuario"], "token": tok, "email": e, "nome": nome}


def projeto(dono, nome):
    hoje = datetime.date.today()
    fmt = lambda d: d.strftime("%d/%m/%Y")
    _, tipos = req("GET", "/tipo-projeto", dono["token"])
    if not tipos:
        req("POST", "/tipo-projeto", adm, {"nomeTipoProjeto": f"Tecnologia {sufixo}"})
        _, tipos = req("GET", "/tipo-projeto", dono["token"])
    _, riscos = req("GET", "/risco-projeto", dono["token"])
    corpo = {"nomeProjeto": nome, "descricaoProjeto": "Projeto de teste da negociação", "dataInicioProjeto": fmt(hoje),
             "dataFimProjeto": fmt(hoje + datetime.timedelta(days=200)), "tipoProjetoId": tipos[0]["idTipoProjeto"],
             "metaFinanceira": 100000, "investimentoMinimo": 100, "participacaoOferecida": 10, "usoRecursos": "Equipamentos",
             "riscoProjetoIds": [riscos[0]["idRiscoProjeto"]] if riscos else []}
    s, p = req("POST", f"/projeto/{dono['id']}", dono["token"], corpo)
    assert s == 201, (s, p)
    return p["idProjeto"]


def arrecadado(pid, tok):
    _, p = req("GET", f"/projeto/{pid}", tok)
    return float(p.get("valorArrecadado") or 0)


def vinculo(uid, pid, tok):
    _, l = req("GET", f"/projeto-usuario/usuario/{uid}", tok)
    return next((v.get("nomeTipoVinculo") for v in (l or []) if v.get("projetoId") == pid), None)


def proposta(pid, tok, valor, texto="Proposta de investimento"):
    return req("POST", "/proposta", tok, {"descricaoProposta": texto, "valorProposta": valor, "projetoId": pid})


def corpo_contrato(pid, prop, titulo="Contrato principal"):
    ini = datetime.datetime.now().replace(microsecond=0) + datetime.timedelta(days=1)
    return {"tituloContrato": titulo, "descricaoContrato": "Condições acordadas na negociação", "dataInicioContrato": ini.isoformat(),
            "dataFimContrato": (ini + datetime.timedelta(days=365)).isoformat(), "projetoId": pid, "propostaId": prop}


def status_prop(prop, tok):
    _, p = req("GET", f"/proposta/{prop}", tok)
    return p.get("statusProposta"), p.get("valorProposta")


def contra_da(prop, tok, pid):
    _, l = req("GET", f"/contra-proposta/projeto/{pid}", tok)
    return [c for c in (l or []) if c.get("propostaId") == prop]


# ====================================================================== legado
if len(sys.argv) == 3 and sys.argv[1] == "--legado-preparar":
    # Dois estados travados do fluxo antigo, ambos com contraproposta aceita e proposta PENDENTE:
    #  1) contrato PENDENTE: o criador não conseguia dar o aceite final (bloqueado pelo contrato);
    #  2) contrato já "aceito" pelo autor, sem o aceite final do criador (sócio/arrecadado pendentes).
    A, B, B2 = conta("Lia Criadora"), conta("Rui Autor"), conta("Ivo Autor")
    pid = projeto(A, f"Legado {sufixo}")
    casos = []
    for autor, valor, aceitar_contrato in ((B, 1300, False), (B2, 800, True)):
        _, p = proposta(pid, autor["token"], 1000)
        prop = p["idProposta"]
        _, cp = req("POST", "/contra-proposta", A["token"], {"descricaoContraProposta": "Contra", "valorContraProposta": valor, "idProposta": prop})
        req("PUT", f"/contra-proposta/{cp['idContraProposta']}/aceitar", autor["token"], {"status": "ACEITA"})
        _, c = req("POST", "/contrato", A["token"], corpo_contrato(pid, prop))
        if aceitar_contrato:
            req("PUT", f"/contrato/{c['idContrato']}/aceitar", autor["token"])
        else:
            s3, r3 = req("PUT", f"/proposta/aceitar/{prop}", A["token"])
            print("  fluxo antigo: aceite final do criador com contrato pendente ->", s3, r3.get("message") if isinstance(r3, dict) else r3)
        _, c = req("GET", f"/contrato/{c['idContrato']}", A["token"])
        print("  legado:", status_prop(prop, A["token"]), "contrato", c.get("statusContrato"))
        casos.append({"autor": autor, "prop": prop, "contrato": c["idContrato"], "valor": valor})
    json.dump({"A": A, "pid": pid, "casos": casos}, open(sys.argv[2], "w"))
    sys.exit(0)

if len(sys.argv) == 3 and sys.argv[1] == "--legado-verificar":
    d = json.load(open(sys.argv[2]))
    A, pid = d["A"], d["pid"]
    A["token"] = login(A["email"], SENHA)
    print("== negociações travadas no fluxo antigo, depois da migração V53")
    for caso in d["casos"]:
        autor, prop, cid, valor = caso["autor"], caso["prop"], caso["contrato"], float(caso["valor"])
        chk(f"proposta #{prop} passou para ACORDADA com o valor da contraproposta", status_prop(prop, A["token"]) == ("ACORDADA", valor), status_prop(prop, A["token"]))
        _, c = req("GET", f"/contrato/{cid}", A["token"])
        chk(f"contrato #{cid} PENDENTE (aguardando o criador) com o valor acordado", c.get("statusContrato") == "PENDENTE" and c.get("valorContrato") == valor, c)
        antes = arrecadado(pid, A["token"])
        s, r = req("PUT", f"/contrato/{cid}/aceitar", A["token"])
        chk(f"criador confirma o contrato #{cid} e a negociação termina", s == 200 and r.get("statusContrato") == "ACEITE" and r.get("statusProposta") == "ACEITA", (s, r))
        chk(f"autor virou sócio e o arrecadado subiu {valor}", vinculo(autor["id"], pid, A["token"]) == "SOCIO" and arrecadado(pid, A["token"]) == antes + valor,
            (vinculo(autor["id"], pid, A["token"]), antes, arrecadado(pid, A["token"])))
    print(f"\n{total - len(falhas)}/{total} verificações aprovadas")
    sys.exit(1 if falhas else 0)

# ====================================================================== contas e projeto
A = conta("Ana Criadora")       # criador do projeto
B = conta("Bruno Interessado")  # interessado (autor da proposta)
C = conta("Caio Terceiro")      # sem relação com a negociação
D = conta("Dora Interessada")
pid = projeto(A, f"Energia Solar {sufixo}")
arrec0 = arrecadado(pid, A["token"])

print("== 1. proposta")
s, r = proposta(pid, A["token"], 10)
chk("criador não envia proposta ao próprio projeto", s == 400, (s, r))
s, r = proposta(pid, B["token"], -5)
chk("valor negativo recusado", s == 400, (s, r))
s, p = proposta(pid, B["token"], 1000)
chk("interessado envia proposta -> PENDENTE", s == 201 and p.get("statusProposta") == "PENDENTE" and p.get("usuarioId") == B["id"], (s, p))
prop = p["idProposta"]
s, r = proposta(pid, B["token"], 900)
chk("segunda proposta em aberto no mesmo projeto -> recusada", s == 400 and r.get("errorCode") == "PROPOSTA_DUPLICADA", (s, r))
s, r = req("PUT", f"/proposta/aceitar/{prop}", B["token"])
chk("autor não aceita a própria proposta", s in (400, 403) and status_prop(prop, A["token"])[0] == "PENDENTE", (s, r))
s, r = req("PUT", f"/proposta/aceitar/{prop}", C["token"])
chk("terceiro não aceita a proposta", s in (400, 403), (s, r))
s, r = req("POST", "/contrato", A["token"], corpo_contrato(pid, prop))
chk("formalizar contrato antes de acordar os termos -> recusado", s == 400 and r.get("errorCode") == "PROPOSTA_NAO_ACORDADA", (s, r))

print("== 2. contraproposta, rejeição e nova contraproposta")
s, r = req("POST", "/contra-proposta", B["token"], {"descricaoContraProposta": "x", "valorContraProposta": 1, "idProposta": prop})
chk("autor não cria contraproposta", s in (400, 403), (s, r))
s, r = req("POST", "/contra-proposta", C["token"], {"descricaoContraProposta": "x", "valorContraProposta": 1, "idProposta": prop})
chk("terceiro não cria contraproposta", s in (400, 403), (s, r))
s, cp1 = req("POST", "/contra-proposta", A["token"], {"descricaoContraProposta": "Aceito com 1500", "valorContraProposta": 1500, "idProposta": prop})
chk("criador envia contraproposta -> PENDENTE", s == 201 and cp1.get("status") == "PENDENTE", (s, cp1))
s, r = req("POST", "/contra-proposta", A["token"], {"descricaoContraProposta": "Outra", "valorContraProposta": 1600, "idProposta": prop})
chk("duas contrapropostas pendentes -> recusado", s == 400 and r.get("errorCode") == "CONTRAPROPOSTA_PENDENTE", (s, r))
s, r = req("PUT", f"/proposta/aceitar/{prop}", A["token"])
chk("criador não aceita a proposta com contraproposta pendente", s == 400 and r.get("errorCode") == "CONTRAPROPOSTA_PENDENTE", (s, r))
s, r = req("PUT", f"/proposta/{prop}", B["token"], {"descricaoProposta": "nova", "valorProposta": 2000, "projetoId": pid})
chk("autor não edita a proposta com contraproposta pendente", s == 400, (s, r))
s, r = req("PUT", f"/contra-proposta/{cp1['idContraProposta']}/aceitar", A["token"], {"status": "ACEITA"})
chk("criador não aceita a própria contraproposta", s in (400, 403), (s, r))
s, r = req("PUT", f"/contra-proposta/{cp1['idContraProposta']}/rejeitar", C["token"], {"status": "REJEITADA", "justificativa": "x"})
chk("terceiro não rejeita a contraproposta", s in (400, 403), (s, r))
s, r = req("PUT", f"/contra-proposta/{cp1['idContraProposta']}/rejeitar", B["token"], {"status": "REJEITADA"})
chk("rejeitar sem justificativa -> 400", s == 400, (s, r))
s, r = req("PUT", f"/contra-proposta/{cp1['idContraProposta']}/rejeitar", B["token"], {"status": "REJEITADA", "justificativa": "Acima do meu limite"})
chk("autor rejeita a contraproposta", s == 200 and r.get("status") == "REJEITADA" and r.get("justificativaDecisao") == "Acima do meu limite", (s, r))
chk("proposta continua PENDENTE com o valor original", status_prop(prop, A["token"]) == ("PENDENTE", 1000.0), status_prop(prop, A["token"]))
s, r = req("PUT", f"/contra-proposta/{cp1['idContraProposta']}/aceitar", B["token"], {"status": "ACEITA"})
chk("contraproposta rejeitada não pode ser aceita depois", s == 400, (s, r))
s, cp2 = req("POST", "/contra-proposta", A["token"], {"descricaoContraProposta": "Fechamos em 1200", "valorContraProposta": 1200, "idProposta": prop})
chk("criador envia nova contraproposta", s == 201 and cp2.get("status") == "PENDENTE", (s, cp2))

print("== 3. aceite da contraproposta (termos acordados)")
s, r = req("PUT", f"/contra-proposta/{cp2['idContraProposta']}/aceitar", B["token"], {"status": "ACEITA"})
chk("autor aceita a contraproposta", s == 200 and r.get("status") == "ACEITA", (s, r))
chk("proposta passa para ACORDADA com o valor da contraproposta (antes: ficava PENDENTE)", status_prop(prop, A["token"]) == ("ACORDADA", 1200.0), status_prop(prop, A["token"]))
s, r = req("PUT", f"/contra-proposta/{cp2['idContraProposta']}/aceitar", B["token"], {"status": "ACEITA"})
chk("aceite repetido da contraproposta -> recusado", s == 400 and r.get("errorCode") == "CONTRAPROPOSTA_JA_DECIDIDA", (s, r))
s, r = req("DELETE", f"/contra-proposta/{cp2['idContraProposta']}", A["token"])
chk("contraproposta aceita (termos acordados) não pode ser excluída", s == 400, (s, r))
s, r = req("POST", "/contra-proposta", A["token"], {"descricaoContraProposta": "mudei", "valorContraProposta": 5000, "idProposta": prop})
chk("nova contraproposta depois do acordo -> recusada", s == 400 and r.get("errorCode") == "PROPOSTA_JA_ACORDADA", (s, r))
s, r = req("PUT", f"/proposta/aceitar/{prop}", A["token"])
chk("aceitar de novo a proposta acordada -> recusado (próximo passo é o contrato)", s == 400 and r.get("errorCode") == "PROPOSTA_JA_ACORDADA", (s, r))
s, r = req("PUT", f"/proposta/{prop}", B["token"], {"descricaoProposta": "nova", "valorProposta": 1, "projetoId": pid})
chk("autor não altera o valor depois do acordo", s == 400 and status_prop(prop, A["token"])[1] == 1200.0, (s, r))
s, r = req("DELETE", f"/proposta/{prop}", B["token"])
chk("autor não cancela a proposta acordada", s == 400, (s, r))
s, r = proposta(pid, B["token"], 300)
chk("autor não abre outra proposta enquanto a negociação está acordada", s == 400 and r.get("errorCode") == "PROPOSTA_DUPLICADA", (s, r))
chk("arrecadado ainda não mudou e autor ainda não é sócio", arrecadado(pid, A["token"]) == arrec0 and vinculo(B["id"], pid, A["token"]) is None,
    (arrecadado(pid, A["token"]), vinculo(B["id"], pid, A["token"])))

print("== 4. formalização do contrato (criador)")
s, r = req("POST", "/contrato", B["token"], corpo_contrato(pid, prop))
chk("autor não formaliza o contrato", s == 403, (s, r))
s, r = req("POST", "/contrato", C["token"], corpo_contrato(pid, prop))
chk("terceiro não formaliza o contrato", s == 403, (s, r))
s, ct = req("POST", "/contrato", A["token"], corpo_contrato(pid, prop))
chk("criador formaliza o contrato -> PENDENTE com o valor acordado (1200)",
    s == 201 and ct.get("statusContrato") == "PENDENTE" and ct.get("valorContrato") == 1200.0 and ct.get("statusProposta") == "ACORDADA"
    and ct.get("autorPropostaId") == B["id"] and ct.get("criadorProjetoId") == A["id"], (s, ct))
cid = ct["idContrato"]
s, r = req("POST", "/contrato", A["token"], corpo_contrato(pid, prop, "Duplicado"))
chk("contrato duplicado para a mesma proposta -> recusado", s == 400 and r.get("errorCode") == "CONTRATO_DUPLICADO", (s, r))
s, r = req("PUT", f"/contrato/{cid}", A["token"], {**corpo_contrato(pid, prop, "Contrato principal (revisado)")})
chk("criador edita o contrato pendente; o valor continua o acordado", s == 200 and r.get("valorContrato") == 1200.0 and r.get("tituloContrato").endswith("(revisado)"), (s, r))
s, r = req("GET", f"/contrato/{cid}", B["token"])
chk("autor da proposta vê o contrato", s == 200 and r.get("statusContrato") == "PENDENTE", (s, r))
s, l = req("GET", "/contrato", B["token"])
chk("contrato aparece na lista do autor", s == 200 and any(c["idContrato"] == cid for c in l), s)
s, r = req("GET", f"/contrato/{cid}", C["token"])
chk("terceiro não vê o contrato", s == 403, (s, r))
s, r = req("PUT", f"/contrato/{cid}/aceitar", B["token"])
chk("autor não confirma o contrato principal (responsabilidade do criador)", s == 403, (s, r))
s, r = req("PUT", f"/contrato/{cid}/aceitar", C["token"])
chk("terceiro não confirma o contrato", s == 403, (s, r))
s, r = req("PUT", f"/proposta/recusar/{prop}", A["token"])
chk("proposta com contrato formalizado não é recusada sem excluir o contrato", s == 400 and r.get("errorCode") == "PROPOSTA_COM_CONTRATO", (s, r))

print("== 5. confirmação do contrato e estado final")
s, r = req("PUT", f"/contrato/{cid}/aceitar", A["token"])
chk("criador confirma o contrato -> ACEITE e proposta ACEITA", s == 200 and r.get("statusContrato") == "ACEITE" and r.get("statusProposta") == "ACEITA", (s, r))
chk("proposta ACEITA com o valor acordado", status_prop(prop, B["token"]) == ("ACEITA", 1200.0), status_prop(prop, B["token"]))
chk("autor vinculado como SÓCIO", vinculo(B["id"], pid, A["token"]) == "SOCIO", vinculo(B["id"], pid, A["token"]))
chk("arrecadado somou exatamente o valor acordado (1200)", arrecadado(pid, A["token"]) == arrec0 + 1200, (arrec0, arrecadado(pid, A["token"])))
s, r = req("PUT", f"/contrato/{cid}/aceitar", A["token"])
chk("confirmação repetida -> recusada, sem somar de novo", s == 400 and r.get("errorCode") == "CONTRATO_JA_PROCESSADO" and arrecadado(pid, A["token"]) == arrec0 + 1200, (s, r))
s, r = req("PUT", f"/proposta/aceitar/{prop}", A["token"])
chk("aceitar a proposta concluída -> recusado", s == 400, (s, r))
s, r = req("PUT", f"/contrato/{cid}", A["token"], corpo_contrato(pid, prop, "Alterado"))
chk("contrato confirmado não é editado", s == 400 and r.get("errorCode") == "CONTRATO_ACEITO", (s, r))
s, r = req("DELETE", f"/contrato/{cid}", A["token"])
chk("contrato confirmado não é excluído pelo criador", s == 400 and r.get("errorCode") == "CONTRATO_ACEITO", (s, r))
s, r = req("GET", f"/contrato/{cid}", B["token"])
chk("autor vê o contrato confirmado", s == 200 and r.get("statusContrato") == "ACEITE" and r.get("statusProposta") == "ACEITA", (s, r))
s, n = req("GET", "/conexao/notificacoes?page=0&size=50", B["token"])
tipos_b = {x.get("tipo") for x in (n.get("content", []) if isinstance(n, dict) else n or [])}
chk("autor foi notificado da contraproposta, do contrato formalizado e da confirmação",
    {"CONTRAPROPOSTA_RECEBIDA", "CONTRATO_PENDENTE", "CONTRATO_CONFIRMADO"} <= tipos_b, tipos_b)

print("== 6. aceite direto pelo criador (sem contraproposta)")
s, p2 = proposta(pid, C["token"], 500)
prop2 = p2["idProposta"]
s, r = req("PUT", f"/proposta/aceitar/{prop2}", A["token"])
chk("criador aceita a proposta -> ACORDADA (não conclui antes do contrato)", s == 200 and r.get("statusProposta") == "ACORDADA", (s, r))
chk("arrecadado e equipe só mudam na confirmação do contrato", arrecadado(pid, A["token"]) == arrec0 + 1200 and vinculo(C["id"], pid, A["token"]) is None, vinculo(C["id"], pid, A["token"]))
s, ct2 = req("POST", "/contrato", A["token"], corpo_contrato(pid, prop2, "Contrato Caio"))
chk("criador formaliza o contrato com o valor da proposta (500)", s == 201 and ct2.get("valorContrato") == 500.0, (s, ct2))
s, r = req("DELETE", f"/contrato/{ct2['idContrato']}", A["token"])
chk("criador exclui o contrato pendente; proposta continua ACORDADA", s == 204 and status_prop(prop2, A["token"])[0] == "ACORDADA", (s, r))
s, ct2 = req("POST", "/contrato", A["token"], corpo_contrato(pid, prop2, "Contrato Caio v2"))
chk("criador formaliza de novo", s == 201, (s, ct2))
# confirmação simultânea: só uma passa e o valor entra uma vez
with concurrent.futures.ThreadPoolExecutor(4) as ex:
    res = list(ex.map(lambda _: req("PUT", f"/contrato/{ct2['idContrato']}/aceitar", A["token"]), range(4)))
ok = [x for x in res if x[0] == 200]
chk("4 confirmações simultâneas: exatamente 1 aceita", len(ok) == 1, [x[0] for x in res])
chk("valor somado uma única vez (1200 + 500)", arrecadado(pid, A["token"]) == arrec0 + 1700, arrecadado(pid, A["token"]))
chk("Caio vinculado como SÓCIO", vinculo(C["id"], pid, A["token"]) == "SOCIO", vinculo(C["id"], pid, A["token"]))

print("== 7. recusa")
s, p3 = proposta(pid, D["token"], 700)
prop3 = p3["idProposta"]
s, cp3 = req("POST", "/contra-proposta", A["token"], {"descricaoContraProposta": "800?", "valorContraProposta": 800, "idProposta": prop3})
s, r = req("PUT", f"/proposta/recusar/{prop3}", B["token"])
chk("só o criador recusa", s in (400, 403), (s, r))
s, r = req("PUT", f"/proposta/recusar/{prop3}", A["token"])
chk("criador recusa a proposta -> RECUSADA", s == 200 and r.get("statusProposta") == "RECUSADA", (s, r))
cps = contra_da(prop3, A["token"], pid)
chk("contraproposta pendente é encerrada junto (REJEITADA)", cps and all(c.get("status") == "REJEITADA" for c in cps), cps)
s, r = req("PUT", f"/contra-proposta/{cp3['idContraProposta']}/aceitar", D["token"], {"status": "ACEITA"})
chk("contraproposta de proposta recusada não é aceita", s == 400, (s, r))
s, r = req("POST", "/contrato", A["token"], corpo_contrato(pid, prop3))
chk("proposta recusada não é formalizada", s == 400 and r.get("errorCode") == "PROPOSTA_RECUSADA", (s, r))
s, p4 = proposta(pid, D["token"], 650)
chk("depois da recusa o interessado pode enviar nova proposta", s == 201, (s, p4))
s, r = req("PUT", f"/proposta/aceitar/{p4['idProposta']}", A["token"])
s, r = req("PUT", f"/proposta/recusar/{p4['idProposta']}", A["token"])
chk("proposta acordada ainda sem contrato pode ser recusada pelo criador", s == 200 and r.get("statusProposta") == "RECUSADA", (s, r))
s, p5 = proposta(pid, D["token"], 600)
s, r = req("DELETE", f"/proposta/{p5['idProposta']}", D["token"])
chk("autor cancela proposta ainda em negociação", s == 204, (s, r))

print(f"\n{total - len(falhas)}/{total} verificações aprovadas")
if falhas:
    print("Reprovadas:\n - " + "\n - ".join(falhas))
sys.exit(1 if falhas else 0)
