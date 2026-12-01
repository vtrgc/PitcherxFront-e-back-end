/**
 * Negociação completa pela tela, com duas contas em navegadores separados (Playwright):
 * proposta → contraproposta rejeitada → nova contraproposta aceita → termos acordados →
 * criador formaliza o contrato → autor acompanha (sem ação) → criador confirma o contrato →
 * proposta e contrato no estado final, autor sócio e valor somado uma vez. Também: botões só na
 * etapa certa, aceite direto do criador e recusa.
 * As contas e o projeto são criados pela API (o cadastro pela tela é coberto em outros roteiros).
 *   ADMIN_EMAIL=... ADMIN_SENHA=... MAILS_LOG=/caminho/mails.log node e2e/negociacao_contrato_navegador.js
 */
const { chromium } = require('playwright');
const fs = require('fs');
const BASE = process.env.FRONT_URL || 'http://localhost:3000';
const SAIDA = process.env.SAIDA_DIR || '/tmp';
const MAILS_LOG = process.env.MAILS_LOG;
const SENHA = 'Segura123';
const sufixo = Date.now().toString(36);
const res = [];
const errosNavegador = [];
const ok = (n, c, x = '') => { res.push(!!c); console.log((c ? 'OK   ' : 'FAIL ') + n + (c ? '' : ' -> ' + String(x).slice(0, 300))); };
const ve = async (loc, t = 12000) => { try { await loc.first().waitFor({ timeout: t }); return true; } catch { return false; } };
const confirmar = (page, rotulo) => page.getByRole('alertdialog').getByRole('button', { name: rotulo, exact: true }).click();

function codigoNoEmail(dest) {
  if (!MAILS_LOG || !fs.existsSync(MAILS_LOG)) return null;
  for (const bruto of fs.readFileSync(MAILS_LOG, 'utf8').split('\n=====\n').reverse()) {
    if (!bruto.toLowerCase().includes(dest.toLowerCase())) continue;
    const texto = bruto.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
    const achados = texto.match(/(?<!\d)\d{6}(?!\d)/g);
    if (achados) return achados[achados.length - 1];
  }
  return null;
}
async function api(path, token, method = 'GET', body) {
  const r = await fetch(BASE + '/backend' + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text();
  let b = null; try { b = t ? JSON.parse(t) : null; } catch { b = t; }
  return { status: r.status, body: b };
}
const login = async (email, senha) => (await api('/usuario/login', null, 'POST', { emailUsuario: email, senhaUsuario: senha })).body?.token;

async function conta(adm, nome) {
  const email = `${nome.split(' ')[0].toLowerCase()}.${sufixo}@teste.com`;
  const c = (await api('/usuario/cadastro-usuario', null, 'POST', { nomeUsuario: nome, emailUsuario: email, senhaUsuario: SENHA, telefoneUsuario: '11988887777' })).body;
  await api(`/usuario/admin/analise-identidade/${c.idUsuario}`, adm, 'POST', { status: 'APROVADA' });
  const token = await login(email, SENHA);
  const cod = codigoNoEmail(email);
  if (cod) await api('/usuario/verificar-conta', token, 'POST', { codigoVerificacao: cod });
  // Informações pessoais obrigatórias para liberar a plataforma (CPF, área de atuação e localização).
  const esp = (await api('/especialidade', token)).body[0].idEspecialidade;
  await api('/perfil-usuario', token, 'POST', { linkedin: 'https://linkedin.com/in/teste', identificador: cpfValido(c.idUsuario * 7919 + Date.now() % 100000), idEspecialidade: esp, idUsuario: c.idUsuario });
  await api('/endereco', token, 'POST', { cep: '01001000', uf: 'SP', bairro: 'Sé', logradouro: 'Praça da Sé', complemento: 'Sala 1', numeroCasa: 1, usuarioId: c.idUsuario, cidade: 'São Paulo' });
  return { id: c.idUsuario, nome, email, token };
}
function cpfValido(seed) {
  const n = String(seed).padStart(9, '0').slice(-9).split('').map(Number);
  for (let k = 0; k < 2; k++) {
    const soma = n.reduce((s, v, i) => s + v * (n.length + 1 - i), 0);
    const d = 11 - (soma % 11);
    n.push(d >= 10 ? 0 : d);
  }
  return n.join('');
}
async function navegador(browser, c) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errosNavegador.push(`[${c.nome}] PAGEERROR ${e.message}`));
  page.on('response', (r) => { if (r.status() >= 500) errosNavegador.push(`[${c.nome}] HTTP ${r.status()} ${r.request().method()} ${r.url().replace(BASE, '')}`); });
  await page.goto(BASE + '/auth/login');
  await page.fill('input[name=email]', c.email);
  await page.fill('input[type=password]', SENHA);
  await page.click('button[type=submit]');
  await page.waitForURL((u) => !u.pathname.startsWith('/auth/login'), { timeout: 20000 }).catch(() => {});
  return page;
}
const dtl = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T10:00`;

(async () => {
  const adm = await login(process.env.ADMIN_EMAIL, process.env.ADMIN_SENHA);
  if (!adm) throw new Error('sem login de administrador (ADMIN_EMAIL/ADMIN_SENHA)');
  const criadora = await conta(adm, 'Carla Criadora');
  const investidor = await conta(adm, 'Igor Investidor');
  const tipos = (await api('/tipo-projeto', criadora.token)).body;
  const f = (d) => d.toLocaleDateString('pt-BR');
  const hoje = new Date(), fim = new Date(Date.now() + 200 * 86400000);
  const projeto = (await api(`/projeto/${criadora.id}`, criadora.token, 'POST', {
    nomeProjeto: 'Painéis Solares ' + sufixo, descricaoProjeto: 'Energia limpa para escolas', dataInicioProjeto: f(hoje), dataFimProjeto: f(fim),
    tipoProjetoId: tipos[0].idTipoProjeto, metaFinanceira: 100000, investimentoMinimo: 100, participacaoOferecida: 10, usoRecursos: 'Equipamentos', riscoProjetoIds: [],
  })).body;
  const pid = projeto.idProjeto;

  const browser = await chromium.launch();
  const P = await navegador(browser, criadora);   // criadora do projeto
  const I = await navegador(browser, investidor); // interessado

  // ------------------------------------------------------------------ 1. proposta (interessado)
  await I.goto(`${BASE}/propostas?projetoId=${pid}`, { waitUntil: 'networkidle' });
  await I.waitForSelector('#proposta-descricao', { timeout: 20000 });
  const texto = 'Aporte de 20 mil por 10% ' + sufixo;
  await I.fill('#proposta-descricao', texto); await I.fill('#proposta-valor', '20000');
  await I.getByRole('button', { name: 'Enviar proposta' }).click();
  ok('interessado envia a proposta e vê "Proposta enviada"', await ve(I.locator('li', { hasText: texto }).getByText('Proposta enviada')));
  const propId = (await api(`/proposta/projeto/${pid}`, criadora.token)).body.find((p) => p.descricaoProposta === texto).idProposta;

  // ------------------------------------------------------------------ 2. criadora: contraproposta
  await P.goto(`${BASE}/propostas/${propId}`, { waitUntil: 'networkidle' });
  ok('criadora vê "Proposta recebida" com aceitar, contrapropor e recusar', (await ve(P.getByText('Proposta recebida'))) && (await P.getByRole('button', { name: 'Aceitar proposta' }).count()) === 1 && (await P.getByRole('button', { name: 'Recusar' }).count()) === 1);
  ok('"Formalizar contrato" não aparece antes de a negociação estar acordada', (await P.getByRole('link', { name: 'Formalizar contrato' }).count()) === 0);
  await P.getByRole('button', { name: 'Fazer contraproposta' }).click();
  await P.fill('#contra-descricao', 'Aceito com 8% de participação'); await P.fill('#contra-valor', '25000');
  await P.getByRole('button', { name: 'Enviar contraproposta' }).click();
  ok('contraproposta no histórico; aceitar/contrapropor bloqueados enquanto pendente',
    (await ve(P.getByText('Contraproposta de você'))) && (await P.getByRole('button', { name: 'Fazer contraproposta' }).isDisabled()) && (await P.getByRole('button', { name: 'Aceitar proposta' }).isDisabled()));

  // ------------------------------------------------------------------ 3. interessado rejeita
  await I.goto(`${BASE}/propostas/${propId}`, { waitUntil: 'networkidle' });
  ok('interessado vê "Contraproposta recebida" e não pode editar/cancelar', (await ve(I.getByText('Contraproposta recebida'))) && (await I.getByRole('button', { name: 'Cancelar proposta' }).isDisabled()));
  ok('interessado não tem botões do criador', (await I.getByRole('button', { name: 'Aceitar proposta' }).count()) === 0 && (await I.getByRole('button', { name: 'Fazer contraproposta' }).count()) === 0);
  await I.getByRole('button', { name: 'Rejeitar' }).click();
  await I.fill('#rejeicao-justificativa', 'Prefiro manter 10%.');
  await I.getByRole('dialog').getByRole('button', { name: 'Rejeitar' }).click();
  ok('contraproposta rejeitada com justificativa', await ve(I.locator('li', { hasText: 'Aceito com 8%' }).getByText('Rejeitada')));

  // ------------------------------------------------------------------ 4. nova contraproposta, aceita
  await P.reload({ waitUntil: 'networkidle' });
  ok('criadora vê "Contraproposta rejeitada" e pode responder de novo', (await ve(P.getByText('Contraproposta rejeitada'))) && !(await P.getByRole('button', { name: 'Fazer contraproposta' }).isDisabled()));
  await P.getByRole('button', { name: 'Fazer contraproposta' }).click();
  await P.fill('#contra-descricao', 'Fechamos em 22 mil com 10%'); await P.fill('#contra-valor', '22000');
  await P.getByRole('button', { name: 'Enviar contraproposta' }).click();
  await ve(P.locator('li', { hasText: 'Fechamos em 22 mil' }));

  await I.reload({ waitUntil: 'networkidle' });
  await I.locator('li', { hasText: 'Fechamos em 22 mil' }).getByRole('button', { name: 'Aceitar' }).click();
  await confirmar(I, 'Aceitar');
  ok('interessado aceita a contraproposta e o valor passa a 22 mil', (await ve(I.locator('li', { hasText: 'Fechamos em 22 mil' }).getByText('Aceita'))) && (await ve(I.getByRole('heading', { name: /22\.000/ }))));
  ok('interessado vê "Termos acordados" e nenhuma ação de contrato', (await ve(I.getByText('Termos acordados'))) && (await I.getByRole('link', { name: 'Formalizar contrato' }).count()) === 0 && (await I.getByRole('button', { name: 'Confirmar contrato' }).count()) === 0);
  const pb = (await api(`/proposta/${propId}`, criadora.token)).body;
  ok('backend: proposta ACORDADA com 22 mil (antes ficava PENDENTE)', pb.statusProposta === 'ACORDADA' && pb.valorProposta === 22000, JSON.stringify(pb));

  // ------------------------------------------------------------------ 5. criadora formaliza
  await P.reload({ waitUntil: 'networkidle' });
  ok('criadora vê "Formalize o contrato"; aceitar/contrapropor saem da tela',
    (await ve(P.getByText('Formalize o contrato'))) && (await P.getByRole('button', { name: 'Aceitar proposta' }).count()) === 0 && (await P.getByRole('button', { name: 'Fazer contraproposta' }).count()) === 0);
  await P.getByRole('link', { name: 'Formalizar contrato' }).click();
  await P.waitForSelector('#contrato-titulo', { timeout: 20000 });
  ok('formulário já traz a proposta acordada e o valor acordado', ((await P.locator('#contrato-proposta').inputValue()) === String(propId)) && (await ve(P.getByText(/Valor acordado: R\$\s?22\.000/))), await P.locator('#contrato-proposta').inputValue());
  await P.fill('#contrato-titulo', 'Contrato de sociedade ' + sufixo);
  await P.fill('#contrato-descricao', '10% de participação por R$ 22 mil.');
  await P.fill('#contrato-inicio', dtl(new Date(Date.now() + 86400000))); await P.fill('#contrato-fim', dtl(new Date(Date.now() + 400 * 86400000)));
  await P.getByRole('button', { name: 'Formalizar contrato' }).click();
  const cartao = P.locator('article', { hasText: 'Contrato de sociedade ' + sufixo });
  ok('contrato formalizado: pendente, com valor acordado e "Confirmar contrato" para a criadora',
    (await ve(cartao)) && (await ve(cartao.getByText(/22\.000/))) && (await ve(cartao.getByRole('button', { name: 'Confirmar contrato' }))));
  await P.screenshot({ path: `${SAIDA}/neg_contratos_criadora.png` });
  const contrato = (await api('/contrato', criadora.token)).body.find((c) => c.propostaId === propId);
  ok('backend: um contrato PENDENTE com valor 22 mil', contrato?.statusContrato === 'PENDENTE' && contrato?.valorContrato === 22000, JSON.stringify(contrato));
  await P.getByRole('button', { name: 'Novo contrato' }).click();
  ok('a proposta já formalizada não aparece de novo no formulário (sem contrato duplicado)',
    (await P.locator('#contrato-projeto').selectOption(String(pid)).then(() => P.locator(`#contrato-proposta option[value="${propId}"]`).count())) === 0);

  // ------------------------------------------------------------------ 6. interessado acompanha
  await I.goto(`${BASE}/contratos`, { waitUntil: 'networkidle' });
  const cartaoI = I.locator('article', { hasText: 'Contrato de sociedade ' + sufixo });
  ok('interessado vê o contrato, aguardando a criadora, sem confirmar/editar/excluir',
    (await ve(cartaoI.getByText('Aguardando a confirmação do criador do projeto.'))) && (await cartaoI.getByRole('button').count()) === 0);
  await I.goto(`${BASE}/propostas/${propId}`, { waitUntil: 'networkidle' });
  ok('interessado vê "Contrato em formalização" e o link "Ver contrato"', (await ve(I.getByText('Contrato em formalização'))) && (await ve(I.getByRole('link', { name: 'Ver contrato' }))));
  await I.screenshot({ path: `${SAIDA}/neg_proposta_interessado.png`, fullPage: true });

  // ------------------------------------------------------------------ 7. criadora confirma
  await P.goto(`${BASE}/propostas/${propId}`, { waitUntil: 'networkidle' });
  ok('criadora vê "Confirme o contrato" na negociação', (await ve(P.getByText('Confirme o contrato'))) && (await P.getByRole('link', { name: 'Formalizar contrato' }).count()) === 0);
  await P.getByRole('button', { name: 'Confirmar contrato' }).click();
  await confirmar(P, 'Confirmar contrato');
  ok('negociação concluída com histórico completo',
    (await ve(P.getByText(/Contrato confirmado pelo criador do projeto/))) && (await ve(P.locator('span', { hasText: /^Negociação concluída$/ }))) && (await P.getByText(/Contraproposta de/).count()) === 2);
  ok('nenhuma ação de negociação sobra depois da conclusão', (await P.getByRole('button', { name: /Confirmar contrato|Aceitar proposta|Recusar|Fazer contraproposta/ }).count()) === 0);
  await P.screenshot({ path: `${SAIDA}/neg_proposta_concluida.png`, fullPage: true });
  const fp = (await api(`/proposta/${propId}`, criadora.token)).body;
  const fc = (await api(`/contrato/${contrato.idContrato}`, criadora.token)).body;
  ok('backend: proposta ACEITA e contrato ACEITE, sincronizados', fp.statusProposta === 'ACEITA' && fc.statusContrato === 'ACEITE' && fc.statusProposta === 'ACEITA', JSON.stringify({ fp, fc }));
  const equipe = (await api(`/projeto-usuario/projeto/${pid}`, criadora.token)).body;
  ok('interessado virou SÓCIO', equipe.some((v) => v.usuarioId === investidor.id && v.nomeTipoVinculo === 'SOCIO'));
  const proj = (await api(`/projeto/${pid}`, criadora.token)).body;
  ok('arrecadado = valor acordado (22 mil), somado uma vez', proj.valorArrecadado === 22000, proj.valorArrecadado);

  await I.goto(`${BASE}/contratos/${contrato.idContrato}`, { waitUntil: 'networkidle' });
  ok('interessado vê o contrato confirmado', await ve(I.getByText(/Contrato confirmado pelo criador do projeto/)));
  await I.goto(`${BASE}/propostas?aba=enviadas`, { waitUntil: 'networkidle' });
  ok('lista do interessado mostra "Negociação concluída"', await ve(I.locator('li', { hasText: texto }).getByText('Negociação concluída')));
  await I.goto(`${BASE}/notificacoes`, { waitUntil: 'networkidle' });
  ok('interessado recebeu as notificações (contraproposta, contrato formalizado e confirmado)',
    (await ve(I.getByText('Nova contraproposta recebida'))) && (await ve(I.getByText('Contrato em formalização'))) && (await ve(I.getByText('Contrato confirmado'))));

  // ------------------------------------------------------------------ 8. aceite direto e recusa (lista)
  const t2 = 'Segunda proposta ' + sufixo, t3 = 'Terceira proposta ' + sufixo;
  const outra = await conta(adm, 'Olga Outra');
  await api('/proposta', outra.token, 'POST', { descricaoProposta: t2, valorProposta: 1000, projetoId: pid });
  const terceira = await conta(adm, 'Tito Terceiro');
  await api('/proposta', terceira.token, 'POST', { descricaoProposta: t3, valorProposta: 500, projetoId: pid });
  await P.goto(`${BASE}/propostas`, { waitUntil: 'networkidle' });
  await P.locator('li', { hasText: t2 }).getByRole('button', { name: 'Aceitar' }).click(); await confirmar(P, 'Aceitar');
  ok('aceite direto na lista leva a "Formalize o contrato"', await ve(P.locator('li', { hasText: t2 }).getByText('Formalize o contrato')));
  await P.locator('li', { hasText: t3 }).getByRole('button', { name: 'Recusar' }).click(); await confirmar(P, 'Recusar');
  ok('recusa na lista mostra "Proposta recusada"', await ve(P.locator('li', { hasText: t3 }).getByText('Proposta recusada')));

  await browser.close();
  console.log('\nErros no navegador (HTTP 5xx / execução):');
  [...new Set(errosNavegador)].forEach((e) => console.log('  ' + e));
  ok('nenhum erro 5xx ou de execução no navegador', errosNavegador.length === 0, errosNavegador.join(' | '));
  console.log(`\n${res.filter(Boolean).length}/${res.length} OK`);
  process.exit(res.every(Boolean) ? 0 : 1);
})().catch((e) => { console.error('ERRO', e.message.split('\n').slice(0, 4).join(' | ')); console.log(`\n${res.filter(Boolean).length}/${res.length} OK até aqui`); process.exit(1); });
