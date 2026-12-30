// Ranking semanal, avisos e moderação do Xbox Player. Sem dependências.
import { createServer } from "node:http";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { readFileSync, writeFileSync, renameSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const MAX_JOGADORES = 5000;
const MAX_XP_SEMANA = 2000;
const hash = (t) => createHash("sha256").update(t).digest("hex");

export function semana(agora) {
  const d = new Date(agora - 3 * 3600000);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

export function criar({ pasta = "./data", avisos = new URL("./avisos.json", import.meta.url), admin = "", agora = Date.now, proxy = false } = {}) {
  mkdirSync(pasta, { recursive: true });
  const arquivo = join(pasta, "ranking.json");
  let jogadores = [];
  try { jogadores = JSON.parse(readFileSync(arquivo, "utf8")); }
  catch (e) { if (e.code !== "ENOENT") throw e; }

  const salvar = () => {
    writeFileSync(arquivo + ".tmp", JSON.stringify(jogadores));
    renameSync(arquivo + ".tmp", arquivo);
  };

  const arquivoModeracao = join(pasta, "moderacao.json");
  let moderacao = [];
  try { moderacao = JSON.parse(readFileSync(arquivoModeracao, "utf8")); }
  catch (e) { if (e.code !== "ENOENT") throw e; }
  const salvarModeracao = () => {
    writeFileSync(arquivoModeracao + ".tmp", JSON.stringify(moderacao));
    renameSync(arquivoModeracao + ".tmp", arquivoModeracao);
  };
  const registrarModeracao = (acao, jogador, motivo = "") => {
    moderacao.unshift({ id: randomBytes(6).toString("hex"), acao, jogadorId: jogador.id, apelido: jogador.apelido, motivo, em: agora(), administrador: "owner" });
    moderacao = moderacao.slice(0, 500);
    salvarModeracao();
  };

  const usos = new Map();
  function limite(chave, maximo, janela) {
    const t = agora();
    if (usos.size > 10000) usos.clear();
    let u = usos.get(chave);
    if (!u || u.fim <= t) usos.set(chave, (u = { n: 0, fim: t + janela }));
    return ++u.n <= maximo;
  }

  const xpDaSemana = (j) => (j.semana === semana(agora()) ? j.xp : 0);
  const top = () => jogadores.filter((j) => !j.banimento && xpDaSemana(j) > 0)
    .sort((a, b) => b.xp - a.xp || a.quando - b.quando)
    .slice(0, 50)
    .map((j, i) => ({ posicao: i + 1, id: j.id, apelido: j.apelido, xp: j.xp }));

  const arquivoAvisos = join(pasta, "avisos.json");
  let publicados = [];
  try { publicados = JSON.parse(readFileSync(arquivoAvisos, "utf8")); }
  catch (e) { if (e.code !== "ENOENT") throw e; }
  const salvarAvisos = () => {
    writeFileSync(arquivoAvisos + ".tmp", JSON.stringify(publicados));
    renameSync(arquivoAvisos + ".tmp", arquivoAvisos);
  };

  function avisosValidos() {
    try {
      const hoje = new Date(agora() - 3 * 3600000).toISOString().slice(0, 10);
      let doRepo = [];
      try { doRepo = JSON.parse(readFileSync(avisos, "utf8")); } catch { /* mostra só os avisos do painel */ }
      return [...publicados, ...doRepo].filter((a) => !a.ate || a.ate >= hoje).slice(0, 10);
    } catch { return []; }
  }

  async function corpo(req) {
    let tamanho = 0;
    const partes = [];
    for await (const p of req) {
      tamanho += p.length;
      if (tamanho > 2048) throw 413;
      partes.push(p);
    }
    try {
      const v = JSON.parse(Buffer.concat(partes).toString("utf8"));
      if (v && typeof v === "object" && !Array.isArray(v)) return v;
    } catch { /* erro abaixo */ }
    throw 400;
  }

  const igual = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
  const credencial = (req) => String(req.headers.authorization || "").replace(/^Bearer /, "");

  async function rota(req) {
    const caminho = req.url.split("?")[0];
    const chave = `${req.method} ${caminho}`;
    const ip = (proxy && String(req.headers["x-forwarded-for"] || "").split(",").pop().trim()) || req.socket.remoteAddress;
    if (chave === "GET /health") return [200, { ok: true }];
    if (!limite("ip:" + ip, 120, 60000)) return [429, { erro: "Muitos pedidos. Espere um pouco." }];
    if (chave === "GET /avisos") return [200, { avisos: avisosValidos() }];
    if (chave === "GET /ranking") return [200, { semana: semana(agora()), ranking: top() }];

    if (chave === "POST /jogadores") {
      const apelido = String((await corpo(req)).apelido ?? "").trim();
      if (!/^[\\p{L}\\p{N} _-]{3,16}$/u.test(apelido)) return [400, { erro: "Apelido: 3 a 16 letras ou números." }];
      if (jogadores.some((j) => j.apelido.toLowerCase() === apelido.toLowerCase())) return [409, { erro: "Apelido já usado." }];
      if (jogadores.length >= MAX_JOGADORES) return [503, { erro: "Ranking lotado." }];
      if (!limite("novo:" + ip, 3, 3600000)) return [429, { erro: "Muitos cadastros deste endereço." }];
      const token = randomBytes(32).toString("base64url");
      const j = { id: randomBytes(8).toString("hex"), apelido, token: hash(token), xp: 0, semana: semana(agora()), quando: agora() };
      jogadores.push(j);
      salvar();
      return [201, { id: j.id, apelido, token }];
    }

    const eu = () => jogadores.find((j) => j.token === hash(credencial(req)));
    if (chave === "GET /eu/status") {
      const j = eu();
      if (!j) return [401, { erro: "Conta do ranking não encontrada." }];
      return [200, { ativo: !j.banimento, banido: Boolean(j.banimento), banimento: j.banimento || null }];
    }
    if (chave === "PUT /pontos") {
      const j = eu();
      if (!j) return [401, { erro: "Cadastre-se no ranking." }];
      if (j.banimento) return [403, { erro: "Conta suspensa do ranking.", banimento: j.banimento }];
      const { xp } = await corpo(req);
      if (!Number.isInteger(xp) || xp < 0 || xp > MAX_XP_SEMANA) return [400, { erro: `xp deve ser de 0 a ${MAX_XP_SEMANA}.` }];
      if (xp > xpDaSemana(j)) {
        Object.assign(j, { xp, semana: semana(agora()), quando: agora() });
        salvar();
      }
      return [200, { xp: xpDaSemana(j) }];
    }
    if (chave === "DELETE /eu") {
      const j = eu();
      if (!j) return [401, { erro: "Não encontrado." }];
      jogadores = jogadores.filter((x) => x !== j);
      salvar();
      return [200, { apagado: true }];
    }

    if (caminho.startsWith("/admin/")) {
      if (admin.length < 16 || !igual(hash(credencial(req)), hash(admin))) return [404, { erro: "Não encontrado." }];
      if (chave === "GET /admin/resumo") {
        return [200, {
          jogadores: jogadores.length,
          ativos: jogadores.filter((j) => !j.banimento && xpDaSemana(j) > 0).length,
          banidos: jogadores.filter((j) => Boolean(j.banimento)).length,
          publicados
        }];
      }
      if (chave === "GET /admin/jogadores") {
        return [200, { jogadores: jogadores.map((j) => ({
          id: j.id, apelido: j.apelido, xp: xpDaSemana(j),
          banimento: j.banimento || null
        })) }];
      }
      if (chave === "GET /admin/moderacao") return [200, { historico: moderacao }];
      if (chave === "POST /admin/avisos") {
        const b = await corpo(req);
        const titulo = String(b.titulo ?? "").trim(), texto = String(b.texto ?? "").trim();
        const dias = b.dias ?? 7;
        if (!titulo || titulo.length > 60 || !texto || texto.length > 300) return [400, { erro: "Título até 60 e texto até 300 letras." }];
        if (!Number.isInteger(dias) || dias < 1 || dias > 90) return [400, { erro: "Dias: de 1 a 90." }];
        const ate = new Date(agora() - 3 * 3600000 + (dias - 1) * 86400000).toISOString().slice(0, 10);
        const aviso = { id: randomBytes(6).toString("hex"), titulo, texto, ate };
        publicados = [aviso, ...publicados].slice(0, 10);
        salvarAvisos();
        return [201, aviso];
      }
      const velho = /^DELETE \/admin\/avisos\/([a-f0-9]{12})$/.exec(chave);
      if (velho) {
        publicados = publicados.filter((a) => a.id !== velho[1]);
        salvarAvisos();
        return [200, { apagado: true }];
      }
      const banir = /^POST \/admin\/jogadores\/([a-f0-9]{16})\/banimento$/.exec(chave);
      if (banir) {
        const j = jogadores.find((x) => x.id === banir[1]);
        if (!j) return [404, { erro: "Jogador não encontrado." }];
        if (j.banimento) return [409, { erro: "Jogador já está banido." }];
        const motivo = String((await corpo(req)).motivo ?? "").trim();
        if (!motivo || motivo.length > 200) return [400, { erro: "Informe um motivo de 1 a 200 caracteres." }];
        j.banimento = { motivo, em: agora() };
        salvar();
        registrarModeracao("banimento", j, motivo);
        return [200, { banido: true, jogador: { id: j.id, apelido: j.apelido }, banimento: j.banimento }];
      }
      const desbanir = /^DELETE \/admin\/jogadores\/([a-f0-9]{16})\/banimento$/.exec(chave);
      if (desbanir) {
        const j = jogadores.find((x) => x.id === desbanir[1]);
        if (!j) return [404, { erro: "Jogador não encontrado." }];
        if (!j.banimento) return [409, { erro: "Jogador não está banido." }];
        const motivo = j.banimento.motivo;
        delete j.banimento;
        salvar();
        registrarModeracao("desbanimento", j, motivo);
        return [200, { desbanido: true, jogador: { id: j.id, apelido: j.apelido } }];
      }
      const excluir = /^DELETE \/admin\/jogadores\/([a-f0-9]{16})$/.exec(chave);
      if (excluir) {
        const antes = jogadores.length;
        jogadores = jogadores.filter((j) => j.id !== excluir[1]);
        if (antes === jogadores.length) return [404, { erro: "Jogador não encontrado." }];
        salvar();
        return [200, { apagados: antes - jogadores.length }];
      }
    }
    return [404, { erro: "Não encontrado." }];
  }

  const servidor = createServer(async (req, res) => {
    let status, resposta;
    try { [status, resposta] = await rota(req); }
    catch (e) {
      status = typeof e === "number" ? e : 500;
      resposta = { erro: status === 500 ? "Erro interno." : "Pedido inválido." };
      if (status === 500) console.error(e.message);
    }
    res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" });
    res.end(JSON.stringify(resposta));
  });
  servidor.requestTimeout = 10000;
  return servidor;
}
