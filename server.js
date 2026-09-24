require("dotenv").config();
// Fuso horário oficial do Portal Avaliar (Brasil):
// mantém as funções Date() do Node alinhadas ao horário de Brasília.
process.env.TZ = process.env.TZ || "America/Sao_Paulo";
const path = require("path");
const fs = require("fs");
const { spawn } = require("child_process");
const multer = require("multer");
const express = require("express");
const bcrypt = require("bcrypt");
const nodemailer = require("nodemailer");
const session = require("express-session");
const crypto = require("crypto");
const PgSession = require("connect-pg-simple")(session);

const db = require("./db");

const TENTATIVAS_ALUNO_COL = "aluno_matricula";
function tentativasAlunoCol() {
  return TENTATIVAS_ALUNO_COL;
}
async function insertTentativa(simuladoId, matricula, terminaEm, ordemJson, iniciadoEm = null) {
  const sql = `
    INSERT INTO tentativas
      (simulado_id, aluno_matricula, matricula, iniciado_em, termina_em, ordem_json)
    VALUES (?, ?, ?, ?, ?, ?)
    RETURNING id
  `;
  return db.prepare(sql).get(
    simuladoId,
    matricula,
    matricula,
    iniciadoEm || new Date(),
    terminaEm,
    ordemJson
  );
}


const app = express();
const PORT = process.env.PORT || 3000;
const NODE_ENV = String(process.env.NODE_ENV || "").trim().toLowerCase();


// Middlewares
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));
app.disable("x-powered-by");

app.use(
  session({
    store: new PgSession({ pool: db.pool, createTableIfMissing: true }),
    name: "avalia.sid",
    secret: process.env.SESSION_SECRET || "troque-por-uma-chave-grande-e-secreta",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      // secure: true, // use true quando tiver HTTPS
      maxAge: 1000 * 60 * 60 * 8, // 8h
    },
  })
);

// Servir front-end
app.use(express.static(path.join(__dirname, "public")));

// Rate limit simples (login)
const loginAttempts = new Map();

// Tokens para impressão (uso externo ao app)
const printTokens = new Map(); // token -> { user, exp }
function createPrintToken(user) {
  const token = crypto.randomUUID();
  printTokens.set(token, { user, exp: Date.now() + 5 * 60 * 1000 });
  return token;
}
function getPrintTokenUser(token) {
  if (!token) return null;
  const data = printTokens.get(token);
  if (!data) return null;
  if (Date.now() > data.exp) {
    printTokens.delete(token);
    return null;
  }
  return data.user || null;
}
const PRINTED_TEST_TOKEN_SECRET = process.env.PRINTED_TEST_TOKEN_SECRET || process.env.SESSION_SECRET || "printed-test-secret";
function toBase64Url(value) {
  return Buffer.from(String(value), "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}
function fromBase64Url(value) {
  const normalized = String(value || "")
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const pad = normalized.length % 4;
  const full = normalized + (pad ? "=".repeat(4 - pad) : "");
  return Buffer.from(full, "base64").toString("utf8");
}
function signPrintedTestPayload(payload) {
  return crypto
    .createHmac("sha256", PRINTED_TEST_TOKEN_SECRET)
    .update(payload)
    .digest("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}
function createPrintedTestToken(data) {
  const payload = toBase64Url(JSON.stringify(data));
  const sig = signPrintedTestPayload(payload);
  return `${payload}.${sig}`;
}
function parsePrintedTestToken(token) {
  const raw = String(token || "").trim();
  if (!raw || !raw.includes(".")) return null;
  const [payload, sig] = raw.split(".");
  if (!payload || !sig) return null;
  const expected = signPrintedTestPayload(payload);
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expected);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;
  try {
    const parsed = JSON.parse(fromBase64Url(payload));
    if (!parsed || typeof parsed !== "object") return null;
    if (parsed.exp && Date.now() > Number(parsed.exp)) return null;
    return parsed;
  } catch (_) {
    return null;
  }
}
  const LOGIN_WINDOW_MS = 10 * 60 * 1000;
  const LOGIN_MAX = 8;

function isRateLimited(ip) {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry) return false;
  if (now - entry.first > LOGIN_WINDOW_MS) {
    loginAttempts.delete(ip);
    return false;
  }
  return entry.count >= LOGIN_MAX;
}

function registerFailedAttempt(ip) {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry) {
    loginAttempts.set(ip, { count: 1, first: now });
    return;
  }
  if (now - entry.first > LOGIN_WINDOW_MS) {
    loginAttempts.set(ip, { count: 1, first: now });
    return;
  }
  entry.count += 1;
}

function clearFailedAttempts(ip) {
  loginAttempts.delete(ip);
}

function normalizePublicImageUrl(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return null;

  const lowered = raw.toLowerCase();
  if (
    lowered === "null" ||
    lowered === "undefined" ||
    lowered.startsWith("blob:") ||
    lowered.startsWith("data:")
  ) {
    return null;
  }

  const slashed = raw.replace(/\\/g, "/");
  const withoutDotPrefix = slashed.replace(/^\.\/+/, "");

  if (/^https?:\/\//i.test(withoutDotPrefix)) {
    try {
      const parsed = new URL(withoutDotPrefix);
      const pathname = parsed.pathname.replace(/\\/g, "/");
      if (pathname.startsWith("/uploads/") || pathname.startsWith("/assets/")) {
        return `${pathname}${parsed.search}${parsed.hash}`;
      }
      return null;
    } catch (_) {
      return null;
    }
  }

  const publicMatch = withoutDotPrefix.match(/(?:^|\/)public\/(uploads|assets)\/(.+)$/i);
  if (publicMatch) {
    return `/${publicMatch[1].toLowerCase()}/${publicMatch[2]}`;
  }
  if (/^(uploads|assets)\//i.test(withoutDotPrefix)) {
    return `/${withoutDotPrefix}`;
  }
  if (/^\/(uploads|assets)\//i.test(withoutDotPrefix)) {
    return withoutDotPrefix;
  }

  return null;
}

// Rate limit simples (solicitação de senha)
const resetAttempts = new Map();
const RESET_WINDOW_MS = 30 * 60 * 1000;
const RESET_MAX = 5;

function isResetLimited(ip) {
  const now = Date.now();
  const entry = resetAttempts.get(ip);
  if (!entry) return false;
  if (now - entry.first > RESET_WINDOW_MS) {
    resetAttempts.delete(ip);
    return false;
  }
  return entry.count >= RESET_MAX;
}

function registerResetAttempt(ip) {
  const now = Date.now();
  const entry = resetAttempts.get(ip);
  if (!entry) {
    resetAttempts.set(ip, { count: 1, first: now });
    return;
  }
  if (now - entry.first > RESET_WINDOW_MS) {
    resetAttempts.set(ip, { count: 1, first: now });
    return;
  }
  entry.count += 1;
}

// Email (SMTP)
const SMTP_HOST = process.env.SMTP_HOST || "";
const SMTP_PORT = Number(process.env.SMTP_PORT || 0);
const SMTP_USER = process.env.SMTP_USER || "";
const SMTP_PASS = process.env.SMTP_PASS || "";
const SMTP_FROM = process.env.SMTP_FROM || SMTP_USER || "";

const mailer = (SMTP_HOST && SMTP_PORT && SMTP_USER && SMTP_PASS)
  ? nodemailer.createTransport({
      host: SMTP_HOST,
      port: SMTP_PORT,
      secure: SMTP_PORT === 465,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    })
  : null;

function gerarSenhaTemporaria() {
  const n = Math.floor(100000 + Math.random() * 900000);
  return String(n);
}

async function sendResetEmail({ to, nome, senhaTemp }) {
  if (!mailer) return false;
  const subject = "AvaliaCEEP | Senha redefinida";
  const saudacao = nome ? `Olá ${nome},` : "Olá,";
  const text = [
    saudacao,
    "",
    "Recebemos e validamos sua solicitação de redefinição de senha.",
    `Sua senha temporária é: ${senhaTemp}`,
    "",
    "Por segurança, faça login e altere sua senha no primeiro acesso.",
    "Se você não solicitou esta alteração, entre em contato com nossa equipe.",
    "",
    "Equipe AvaliaCEEP"
  ].join("\n");
  const html = `
    <div style="font-family: Arial, Helvetica, sans-serif; color:#0F172A; line-height:1.5;">
      <p style="margin:0 0 12px;">${saudacao}</p>
      <p style="margin:0 0 12px;">
        Recebemos e validamos sua solicitação de redefinição de senha.
      </p>
      <p style="margin:0 0 12px;">
        Sua senha temporária é:
        <strong style="display:inline-block; padding:2px 6px; background:#EEF2FF; border-radius:6px;">
          ${senhaTemp}
        </strong>
      </p>
      <p style="margin:0 0 12px;">
        Por segurança, faça login e altere sua senha no primeiro acesso.
      </p>
      <p style="margin:0 0 18px; color:#475569; font-size:13px;">
        Se você não solicitou esta alteração, entre em contato com nosso time.
      </p>
      <div style="margin-top:18px; padding-top:12px; border-top:1px solid #E2E8F0;">
        <div style="font-size:16px; font-weight:800; color:#0F172A;">
          Avalia<span style="color:#2563EB;">CEEP</span>
        </div>
        <div style="color:#64748B; font-size:12px;">Time AvaliaCEEP</div>
      </div>
    </div>
  `;

  await mailer.sendMail({
    from: `AvaliaCEEP <${SMTP_FROM || SMTP_USER}>`,
    to,
    subject,
    text,
    html,
  });
  return true;
}

// Uploads (imagens de questões)
const UPLOAD_DIR = path.join(__dirname, "public", "uploads");
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// Auditoria simples (JSONL)
const AUDIT_LOG = path.join(__dirname, "audit.log");
function audit(req, action, meta = {}) {
  const entry = {
    at: new Date().toISOString(),
    ip: req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.socket.remoteAddress || "unknown",
    user: req.session?.user?.matricula || null,
    perfil: req.session?.user?.perfil || null,
    action,
    meta
  };
  fs.appendFile(AUDIT_LOG, JSON.stringify(entry) + "\n", () => {});
}


// Multer (upload de imagens)
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname || "");
    cb(null, `q_${Date.now()}${ext}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const allowed = [".png", ".jpg", ".jpeg", ".gif", ".webp"];
    const allowedMime = ["image/png", "image/jpeg", "image/gif", "image/webp"];
    if (!allowed.includes(ext)) {
      return cb(new Error("Tipo de arquivo não permitido."));
    }
    if (!allowedMime.includes(String(file.mimetype || "").toLowerCase())) {
      return cb(new Error("Tipo de arquivo não permitido."));
    }
    return cb(null, true);
  }
});


function requireStaff(req, res, next) {
  if (!req.session?.user) return res.status(401).json({ ok:false, msg:"Não autenticado" });
  const p = String(req.session.user.perfil || "").trim().toLowerCase();
  if (p !== "admin" && p !== "professor") return res.status(403).json({ ok:false, msg:"Sem permissão" });
  next();
}

// Atualiza atividade do aluno com throttling (evita writes excessivos)
const lastActivityCache = new Map(); // matricula -> timestamp ms
async function touchLastActivity(req) {
  try {
    const u = req.session?.user;
    if (!u) return;
    const matricula = String(u.matricula || "").trim();
    if (!matricula) return;
    const now = Date.now();
    const last = lastActivityCache.get(matricula) || 0;
    if (now - last < 60000) return; // 1 min
    lastActivityCache.set(matricula, now);
    await db.prepare("UPDATE users SET last_activity=NOW() WHERE matricula=?").run(matricula);
  } catch (_) {}
}

// Helpers
async function requireLogin(req, res, next) {
  if (!req.session?.user) {
    const token = String(req.headers["x-print-token"] || req.query?.token || "").trim();
    const tokenUser = getPrintTokenUser(token);
    if (tokenUser) {
      req.user = tokenUser;
      return next();
    }
    return res.status(401).json({ ok: false, msg: "Não autenticado" });
  }
  // Normaliza perfil e sincroniza com o banco (evita sessão antiga com perfil incorreto)
  try {
    const row = await db.prepare("SELECT perfil FROM users WHERE matricula=?").get(
      req.session.user.matricula
    );
    if (row?.perfil) {
      req.session.user.perfil = String(row.perfil).trim().toLowerCase();
    } else {
      req.session.user.perfil = String(req.session.user.perfil || "").trim().toLowerCase();
    }
  } catch (_) {
    req.session.user.perfil = String(req.session.user.perfil || "").trim().toLowerCase();
  }
  req.user = req.session.user;
  await touchLastActivity(req);
  next();
}
function requireAdmin(req, res, next) {
  const p = String(req.user?.perfil || req.session?.user?.perfil || "").trim().toLowerCase();
  if (p !== "admin") return res.status(403).json({ ok: false, msg: "Sem permissão" });
  next();
}


function requireAdminOrProfessor(req, res, next) {
  const perfil = String(req.user?.perfil || req.session?.user?.perfil || "").trim().toLowerCase();
  if (!perfil) return res.status(401).json({ ok: false, msg: "Não autenticado." });
  const p = perfil;
  if (p !== "admin" && p !== "professor") return res.status(403).json({ ok: false, msg: "Acesso negado." });
  next();
}

const STAFF_CHAT_CHANNELS = [
  { id: "geral", nome: "Geral", descricao: "Comunicados e trocas rápidas." },
  { id: "avaliacoes", nome: "Avaliações", descricao: "Aplicação, simulados e gabaritos." },
  { id: "duvidas", nome: "Dúvidas", descricao: "Ajuda operacional entre professores." },
];

function normalizeStaffChatChannel(value) {
  const channel = String(value || "").trim().toLowerCase();
  return STAFF_CHAT_CHANNELS.some((item) => item.id === channel) ? channel : "geral";
}

// Ano do sistema (preferir o ano exibido no portal via sessão)
function anoSistema(req) {
  const ano = Number(req.session?.user?.ano || req.user?.ano) || new Date().getFullYear();
  if (req.session?.user) req.session.user.ano = ano;
  return ano;
}


function addMinutes(dtStr, minutes) {
  // dtStr: "YYYY-MM-DD HH:MM:SS" ou "YYYY-MM-DDTHH:MM"
  const s = String(dtStr || "").replace("T", " ").trim();
  if (!s) return null;

  const parts = s.split(" ");
  const d = parts[0];
  const t = parts[1] || "00:00:00";

  const dParts = d.split("-").map(Number);
  if (dParts.length !== 3 || dParts.some(n => Number.isNaN(n))) return null;
  const Y = dParts[0];
  const M = dParts[1];
  const D = dParts[2];

  const tParts = t.split(":").map(Number);
  const hh = tParts[0] || 0;
  const mm = tParts[1] || 0;
  const ss = tParts[2] || 0;

  const dt = new Date(Y, M - 1, D, hh, mm, ss);
  if (Number.isNaN(dt.getTime())) return null;

  dt.setMinutes(dt.getMinutes() + Number(minutes || 0));
  const pad = (n) => String(n).padStart(2, "0");
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())} ${pad(dt.getHours())}:${pad(dt.getMinutes())}:00`;
}

// Seed (cria admin/prof/aluno se não existir)
async function seed() {
  const countRow = await db.prepare("SELECT COUNT(*) as c FROM users").get();
  if ((countRow?.c || 0) > 0) return;

  const insert = db.prepare(`
    INSERT INTO users (matricula, nome, perfil, senha_hash, primeiro_acesso)
    VALUES (?, ?, ?, ?, ?)
  `);

  const seedUsers = [
    { m: "0001", n: "Administrador", p: "admin", first: 1 },
    { m: "1001", n: "Prof. Ana", p: "professor", first: 1 },
    { m: "2001", n: "Aluno João", p: "aluno", first: 1 },
  ];

  for (const u of seedUsers) {
    const hash = bcrypt.hashSync(u.m, 10); // senha inicial = matrícula
    await insert.run(u.m, u.n, u.p, hash, u.first);
  }
}

// ===== API =====

// Login
app.post("/api/login", async (req, res) => {
  const ip = req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.socket.remoteAddress || "unknown";
  if (isRateLimited(ip)) {
    audit(req, "login.rate_limited");
    return res.status(429).json({ ok: false, msg: "Muitas tentativas. Aguarde alguns minutos." });
  }

  const matricula = String(req.body.matricula || "").trim();
  const senha = String(req.body.senha || "").trim();

  const u = await db
    .prepare("SELECT matricula, nome, perfil, senha_hash, primeiro_acesso FROM users WHERE matricula=?")
    .get(matricula);

  if (!u || !bcrypt.compareSync(senha, u.senha_hash)) {
    registerFailedAttempt(ip);
    audit(req, "login.failed", { matricula });
    return res.status(401).json({ ok: false, msg: "Matrícula ou senha inválidos" });
  }

  req.session.regenerate((err) => {
    if (err) return res.status(500).json({ ok: false, msg: "Falha ao iniciar sessão." });

    req.session.user = {
      matricula: u.matricula,
      nome: u.nome,
      perfil: String(u.perfil || "").trim().toLowerCase(),
      ano: new Date().getFullYear()
    };
    if (String(u.perfil || "").trim().toLowerCase() === "aluno") {
      db.prepare("UPDATE users SET last_activity=NOW() WHERE matricula=?").run(u.matricula);
    }
    clearFailedAttempts(ip);
    audit(req, "login.success", { matricula: u.matricula });

    return res.json({
      ok: true,
      user: req.session.user,
      primeiroAcesso: u.primeiro_acesso === 1,
      primeiroAcessoTipo: u.primeiro_acesso || 0,
    });
  });
});

// Quem sou eu
app.get("/api/me", async (req, res) => {
  if (!req.session?.user) {
    return res.json({ ok: true, logged: false });
  }

  // Busca flag no banco (fonte da verdade)
  const row = await db
    .prepare("SELECT primeiro_acesso FROM users WHERE matricula=?")
    .get(req.session.user.matricula);

  return res.json({
    ok: true,
    logged: true,
    user: req.session.user,
    primeiroAcesso: row ? row.primeiro_acesso === 1 : false,
    primeiroAcessoTipo: row ? (row.primeiro_acesso || 0) : 0,
    ano: anoSistema(req),
  });
});

app.get("/api/staff-chat/channels", requireLogin, requireAdminOrProfessor, async (req, res) => {
  const rows = await db.prepare(`
    SELECT
      channel,
      COUNT(*)::int AS total,
      MAX(created_at) AS last_at
    FROM staff_chat_messages
    GROUP BY channel
  `).all();

  const byChannel = new Map((rows || []).map((row) => [String(row.channel), row]));
  const channels = STAFF_CHAT_CHANNELS.map((channel) => ({
    ...channel,
    total: Number(byChannel.get(channel.id)?.total || 0),
    last_at: byChannel.get(channel.id)?.last_at || null,
  }));

  return res.json({ ok: true, channels });
});

app.get("/api/staff-chat/staff-presence", requireLogin, requireAdminOrProfessor, async (req, res) => {
  const minutes = Math.max(1, Math.min(30, Number(req.query.minutes || 5)));
  const rows = await db.prepare(`
    SELECT
      u.matricula,
      u.nome,
      u.perfil,
      u.last_activity,
      CASE
        WHEN u.last_activity IS NOT NULL
         AND u.last_activity >= NOW() - INTERVAL '${minutes} minutes'
        THEN 1 ELSE 0
      END AS online
    FROM users u
    WHERE u.perfil IN ('professor', 'admin')
      ORDER BY online DESC, LOWER(u.nome) ASC, u.matricula ASC
  `).all();

  return res.json({
    ok: true,
    minutes,
    total: rows.length,
    online: rows.filter((row) => Number(row.online) === 1).length,
      rows: rows.map((row) => ({
        matricula: row.matricula,
        nome: row.nome,
        perfil: row.perfil,
        last_activity: row.last_activity || null,
        online: Number(row.online) === 1,
      })),
    });
  });

app.get("/api/staff-chat/messages", requireLogin, requireAdminOrProfessor, async (req, res) => {
  const channel = normalizeStaffChatChannel(req.query.channel);
  const limit = Math.min(100, Math.max(10, Number(req.query.limit || 60)));

  const rows = await db.prepare(`
    SELECT
      scm.id,
      scm.channel,
      scm.body,
      scm.author_matricula,
      scm.created_at,
      u.nome AS author_nome,
      u.perfil AS author_perfil
    FROM staff_chat_messages scm
    LEFT JOIN users u ON u.matricula = scm.author_matricula
    WHERE scm.channel = ?
    ORDER BY scm.created_at DESC, scm.id DESC
    LIMIT ?
  `).all(channel, limit);

  return res.json({
    ok: true,
    channel,
    messages: (rows || []).slice().reverse(),
  });
});

app.get("/api/staff-chat/unread", requireLogin, requireAdminOrProfessor, async (req, res) => {
  const matricula = String(req.session.user.matricula || "").trim();
  const readRow = await db.prepare(`
    SELECT last_seen_at
    FROM staff_chat_reads
    WHERE user_matricula = ?
  `).get(matricula);

  const countRow = readRow?.last_seen_at
    ? await db.prepare(`
        SELECT COUNT(*)::int AS total
        FROM staff_chat_messages
        WHERE created_at > ? AND author_matricula <> ?
      `).get(readRow.last_seen_at, matricula)
    : await db.prepare(`
        SELECT COUNT(*)::int AS total
        FROM staff_chat_messages
        WHERE author_matricula <> ?
      `).get(matricula);

  const latestRow = await db.prepare(`
    SELECT MAX(created_at) AS last_at
    FROM staff_chat_messages
  `).get();

  return res.json({
    ok: true,
    total: Number(countRow?.total || 0),
    last_at: latestRow?.last_at || null,
    seen_at: readRow?.last_seen_at || null,
  });
});

app.post("/api/staff-chat/seen", requireLogin, requireAdminOrProfessor, async (req, res) => {
  const matricula = String(req.session.user.matricula || "").trim();
  const seenAtRaw = String(req.body.seen_at || "").trim();
  const seenAt = seenAtRaw ? new Date(seenAtRaw) : null;
  if (seenAtRaw && Number.isNaN(seenAt?.getTime?.())) {
    return res.status(400).json({ ok: false, msg: "Data de leitura inválida." });
  }

  const latestRow = await db.prepare(`
    SELECT MAX(created_at) AS last_at
    FROM staff_chat_messages
  `).get();
  const finalSeenAt = seenAtRaw || latestRow?.last_at || new Date().toISOString();

  await db.prepare(`
    INSERT INTO staff_chat_reads (user_matricula, last_seen_at)
    VALUES (?, ?)
    ON CONFLICT (user_matricula)
    DO UPDATE SET last_seen_at = EXCLUDED.last_seen_at
  `).run(matricula, finalSeenAt);

  return res.json({ ok: true, seen_at: finalSeenAt });
});

app.post("/api/staff-chat/messages", requireLogin, requireAdminOrProfessor, async (req, res) => {
  const channel = normalizeStaffChatChannel(req.body.channel);
  const body = String(req.body.body || "").trim();
  if (!body) return res.status(400).json({ ok: false, msg: "Digite uma mensagem." });
  if (body.length > 2000) return res.status(400).json({ ok: false, msg: "Mensagem muito longa." });

  const authorMatricula = String(req.session.user.matricula || "").trim();
  const info = await db.prepare(`
    INSERT INTO staff_chat_messages (channel, body, author_matricula)
    VALUES (?, ?, ?)
    RETURNING id
  `).get(channel, body, authorMatricula);

  audit(req, "staff_chat.create", { id: info?.id, channel });
  return res.json({ ok: true, id: info?.id });
});

app.delete("/api/staff-chat/messages/:id", requireLogin, requireAdminOrProfessor, async (req, res) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ ok: false, msg: "Mensagem inválida." });

  const row = await db.prepare(`
    SELECT id, author_matricula, channel
    FROM staff_chat_messages
    WHERE id = ?
  `).get(id);
  if (!row) return res.status(404).json({ ok: false, msg: "Mensagem não encontrada." });

  const perfil = String(req.session.user.perfil || "").trim().toLowerCase();
  const matricula = String(req.session.user.matricula || "").trim();
  const isAdmin = perfil === "admin";
  const isOwner = matricula && matricula === String(row.author_matricula || "").trim();
  if (!isAdmin && !isOwner) {
    return res.status(403).json({ ok: false, msg: "Sem permissão para excluir esta mensagem." });
  }

  await db.prepare("DELETE FROM staff_chat_messages WHERE id = ?").run(id);
  audit(req, "staff_chat.delete", { id, channel: row.channel });
  return res.json({ ok: true });
});

// Ping de atividade (mantém online)
app.post("/api/ping", requireLogin, async (req, res) => {
  await touchLastActivity(req);
  res.json({ ok: true });
});

app.get("/api/ano", requireLogin, (req, res) => {
  return res.json({ ok: true, ano: anoSistema(req) });
});

// Token temporário para impressão (app -> navegador externo)
app.post("/api/print-token", requireLogin, (req, res) => {
  const u = req.user || req.session?.user;
  if (!u) return res.status(401).json({ ok: false, msg: "Não autenticado" });
  const token = createPrintToken({
    matricula: u.matricula,
    nome: u.nome,
    perfil: u.perfil,
    ano: u.ano || new Date().getFullYear()
  });
  res.json({ ok: true, token });
});

app.put("/api/ano", requireLogin, (req, res) => {
  const ano = Number(req.body.ano || 0);
  if (!Number.isFinite(ano) || ano < 2000 || ano > 2100) {
    return res.status(400).json({ ok: false, msg: "Ano inválido." });
  }
  req.session.user = { ...req.session.user, ano };
  return res.json({ ok: true, ano });
});

app.get("/api/anos", requireLogin, async (req, res) => {
  const current = new Date().getFullYear();
  const anos = new Set([current]);
  const rows1 = await db.prepare("SELECT DISTINCT ano FROM aluno_ano").all();
  const rows2 = await db.prepare("SELECT DISTINCT ano FROM simulados").all();
  rows1.forEach(r => anos.add(Number(r.ano)));
  rows2.forEach(r => anos.add(Number(r.ano)));
  const list = Array.from(anos).filter(n => Number.isFinite(n)).sort((a, b) => b - a);
  return res.json({ ok: true, anos: list });
});

app.get("/api/perfil", requireLogin, async (req, res) => {
  const row = await db.prepare(`
    SELECT u.nome, u.matricula, u.perfil, u.data_nascimento, u.email, u.estado, u.cidade, u.endereco, u.telefone,
           a.serie AS turma
    FROM users u
    LEFT JOIN aluno_ano a
      ON a.matricula = u.matricula AND a.ano = ?
    WHERE u.matricula = ?
  `).get(anoSistema(req), req.session.user.matricula);
  return res.json({ ok: true, perfil: row || {} });
});

app.put("/api/perfil", requireLogin, async (req, res) => {
  const rawData = String(req.body.data_nascimento || "").trim();
  if (rawData && !/^\d{4}-\d{2}-\d{2}$/.test(rawData)) {
    return res.status(400).json({ ok: false, msg: "Data de nascimento inválida." });
  }

  const normalizar = (val, max) => {
    const s = String(val || "").trim();
    if (!s) return null;
    return s.slice(0, max);
  };

  const dataNascimento = rawData || null;
  const email = normalizar(req.body.email, 120);
  const estado = normalizar(req.body.estado, 2);
  const cidade = normalizar(req.body.cidade, 80);
  const endereco = normalizar(req.body.endereco, 160);
  const telefone = normalizar(req.body.telefone, 40);
  if (!dataNascimento || !email || !telefone || !estado || !cidade || !endereco) {
    return res.status(400).json({ ok: false, msg: "Preencha todos os campos obrigatórios." });
  }

  const isAluno = String(req.session.user.perfil || "").trim().toLowerCase() === "aluno";
  if (isAluno) {
    await db.prepare(`
      UPDATE users
      SET data_nascimento = ?, email = ?, estado = ?, cidade = ?, endereco = ?, telefone = ?, primeiro_acesso = 0
      WHERE matricula = ?
    `).run(dataNascimento, email, estado, cidade, endereco, telefone, req.session.user.matricula);
  } else {
    await db.prepare(`
      UPDATE users
      SET data_nascimento = ?, email = ?, estado = ?, cidade = ?, endereco = ?, telefone = ?
      WHERE matricula = ?
    `).run(dataNascimento, email, estado, cidade, endereco, telefone, req.session.user.matricula);
  }

  return res.json({ ok: true });
});


// Logout
app.post("/api/logout", (req, res) => {
  audit(req, "logout");
  req.session.destroy(() => {
    res.clearCookie("avalia.sid");
    res.json({ ok: true });
  });
});

// Trocar senha (admin/prof obrigatório no 1º acesso)
app.post("/api/alterar-senha", requireLogin, async (req, res) => {
  const nova = String(req.body.nova || "").trim();
  if (nova.length < 4) return res.status(400).json({ ok: false, msg: "Senha muito curta" });

  const hash = bcrypt.hashSync(nova, 10);

  await db.prepare("UPDATE users SET senha_hash=?, primeiro_acesso=0 WHERE matricula=?").run(
    hash,
    req.session.user.matricula
  );

  return res.json({ ok: true });
});

// Solicitar redefinição de senha (público)
app.post("/api/password-requests", async (req, res) => {
  const matricula = String(req.body.matricula || "").trim();
  const email = String(req.body.email || "").trim();
  const perfilRaw = String(req.body.perfil || "").trim().toLowerCase();
  const perfil = (perfilRaw === "admin" || perfilRaw === "professor" || perfilRaw === "aluno") ? perfilRaw : null;

  if (!matricula || !email) {
    return res.status(400).json({ ok: false, msg: "Informe matrícula e e-mail." });
  }

  const norm = (v) => String(v || "").toLowerCase().replace(/\s+/g, " ").trim();

  const ip = req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.socket.remoteAddress || "unknown";
  if (isResetLimited(ip)) {
    audit(req, "password_request.rate_limited");
    return res.status(429).json({ ok: false, msg: "Muitas tentativas. Aguarde alguns minutos." });
  }
  registerResetAttempt(ip);

  const user = await db.prepare(`
    SELECT matricula, nome, perfil, email
    FROM users
    WHERE matricula = ?
  `).get(matricula);

  const emailOk = !!user && norm(user.email) === norm(email);
  const perfilOk = !perfil || (user && String(user.perfil).toLowerCase() === perfil);
  const autoElegivel = !!user && emailOk && perfilOk;
  const smtpOk = !!mailer;
  const temEmail = !!(user && user.email);

  const statusInicial = (autoElegivel && smtpOk && temEmail) ? "resolvido" : "pendente";
  const perfilGravar = perfil || (user ? String(user.perfil).toLowerCase() : null);
  const nomeGravar = (user && user.nome) ? user.nome : "N/A";

  const insert = await db.prepare(`
    INSERT INTO password_reset_requests (nome, matricula, perfil, motivo, status, criado_ip)
    VALUES (?, ?, ?, ?, ?, ?)
    RETURNING id
  `).get(nomeGravar, matricula, perfilGravar, null, statusInicial, ip);

  let autoReset = false;
  if (autoElegivel && smtpOk && temEmail) {
    const senhaTemp = gerarSenhaTemporaria();
    const senhaHash = bcrypt.hashSync(senhaTemp, 10);
    const primeiroAcesso = 2;
    await db.prepare("UPDATE users SET senha_hash=?, primeiro_acesso=? WHERE matricula=?")
      .run(senhaHash, primeiroAcesso, matricula);

    await sendResetEmail({ to: user.email, nome: user.nome, senhaTemp });
    await db.prepare(`
      UPDATE password_reset_requests
      SET atendido_em=NOW(), atendido_por='auto', nota=?
      WHERE id=?
    `).run("Auto-validado e resetado.", insert?.id);

    autoReset = true;
    audit(req, "password_request.auto_reset", { matricula, perfil: user.perfil });
  } else {
    const nota = !autoElegivel
      ? "Dados não conferem com o cadastro (e-mail/perfil)."
      : (!temEmail ? "Sem email cadastrado." : "SMTP não configurado.");
    await db.prepare(`
      UPDATE password_reset_requests
      SET nota=?
      WHERE id=?
    `).run(nota, insert?.id);
    audit(req, "password_request.create", { matricula, perfil: perfilGravar });
  }

  if (autoReset) {
    return res.json({
      ok: true,
      msg: "Solicitação confirmada. Enviamos uma senha temporária para o e-mail cadastrado."
    });
  }

  return res.json({
    ok: true,
    msg: "Solicitação registrada. A equipe irá analisar e responder em breve."
  });
});

// Admin: listar solicitações de redefinição
app.get("/api/admin/password-requests", requireLogin, requireAdmin, async (req, res) => {
  const status = String(req.query.status || "").trim().toLowerCase();
  const filtro = (status === "pendente" || status === "resolvido" || status === "recusado") ? status : null;

  const rows = await db.prepare(`
    SELECT id, nome, matricula, perfil, motivo, status, criado_em, criado_ip, atendido_em, atendido_por, nota
    FROM password_reset_requests
    ${filtro ? "WHERE status = ?" : ""}
    ORDER BY criado_em DESC
  `).all(...(filtro ? [filtro] : []));

  return res.json({ ok: true, rows: rows || [] });
});

// Admin: resolver solicitação (resetar senha, concluir ou recusar)
app.post("/api/admin/password-requests/:id/resolve", requireLogin, requireAdmin, async (req, res) => {
  const id = Number(req.params.id || 0);
  const action = String(req.body.action || "resolver").trim().toLowerCase();
  const nota = String(req.body.nota || "").trim();
  if (!id) return res.status(400).json({ ok: false, msg: "Solicitação inválida." });

  const reqRow = await db.prepare(`
    SELECT id, matricula, perfil, status
    FROM password_reset_requests
    WHERE id = ?
  `).get(id);

  if (!reqRow) return res.status(404).json({ ok: false, msg: "Solicitação não encontrada." });
  if (reqRow.status !== "pendente") {
    return res.status(409).json({ ok: false, msg: "Solicitação já finalizada." });
  }

  let novoStatus = "resolvido";
  if (action === "recusar") novoStatus = "recusado";

  if (action === "reset") {
    const u = await db.prepare("SELECT perfil FROM users WHERE matricula=?").get(reqRow.matricula);
    if (!u) return res.status(404).json({ ok: false, msg: "Usuário não encontrado." });
    const senhaHash = bcrypt.hashSync(reqRow.matricula, 10);
    const primeiroAcesso = 2;
    await db.prepare("UPDATE users SET senha_hash=?, primeiro_acesso=? WHERE matricula=?")
      .run(senhaHash, primeiroAcesso, reqRow.matricula);
    audit(req, "password_request.reset", { matricula: reqRow.matricula });
  }

  await db.prepare(`
    UPDATE password_reset_requests
    SET status=?, atendido_em=NOW(), atendido_por=?, nota=?
    WHERE id=?
  `).run(novoStatus, req.session.user.matricula, nota || null, id);

  audit(req, "password_request.resolve", { id, status: novoStatus, action });
  return res.json({ ok: true });
});

// Admin: listar admins/professores
app.get("/api/admin/users-admin-prof", requireLogin, requireAdmin, async (req, res) => {
  const rows = await db.prepare(`
    SELECT matricula, nome, perfil, primeiro_acesso
    FROM users
    WHERE perfil IN ('admin','professor')
    ORDER BY perfil, nome
  `).all();

  res.json({ ok: true, rows });
});

// ============================================================
// ADMIN/PROF - CRUD (necessário para voltar Editar/Remover/Criar)
// ============================================================

// Admin: criar admin/professor
// Regra: senha inicial = matrícula e primeiro_acesso = 1
app.post("/api/admin/users-admin-prof", requireLogin, requireAdmin, async (req, res) => {
  const matricula = String(req.body.matricula || "").trim();
  const nome = String(req.body.nome || "").trim();
  const perfil = String(req.body.perfil || "").trim();

  if (!matricula || !nome) {
    return res.status(400).json({ ok: false, msg: "Informe matrícula e nome" });
  }
  if (perfil !== "admin" && perfil !== "professor") {
    return res.status(400).json({ ok: false, msg: "Perfil inválido" });
  }

  const existe = await db.prepare("SELECT 1 FROM users WHERE matricula=?").get(matricula);
  if (existe) {
    return res.status(409).json({ ok: false, msg: "Já existe usuário com essa matrícula" });
  }

  const senhaHash = bcrypt.hashSync(matricula, 10);

  await db.prepare(
    `INSERT INTO users (matricula, nome, perfil, senha_hash, primeiro_acesso)
     VALUES (?, ?, ?, ?, 1)`
  ).run(matricula, nome, perfil, senhaHash);

  audit(req, "user.create", { matricula, perfil });
  return res.json({ ok: true });
});

// Admin: editar admin/professor
app.put("/api/admin/users-admin-prof/:matricula", requireLogin, requireAdmin, async (req, res) => {
  const oldMat = String(req.params.matricula || "").trim();
  const matricula = String(req.body.matricula || "").trim();
  const nome = String(req.body.nome || "").trim();
  const perfil = String(req.body.perfil || "").trim();

  if (!oldMat) return res.status(400).json({ ok: false, msg: "Matrícula inválida" });
  if (!matricula || !nome) return res.status(400).json({ ok: false, msg: "Informe matrícula e nome" });
  if (perfil !== "admin" && perfil !== "professor") {
    return res.status(400).json({ ok: false, msg: "Perfil inválido" });
  }

  const atual = await db.prepare("SELECT perfil FROM users WHERE matricula=?").get(oldMat);
  if (!atual) return res.status(404).json({ ok: false, msg: "Usuário não encontrado" });

  if (atual.perfil !== "admin" && atual.perfil !== "professor") {
    return res.status(400).json({ ok: false, msg: "Somente admin/professor podem ser editados aqui" });
  }

  if (matricula !== oldMat) {
    const conflito = await db.prepare("SELECT 1 FROM users WHERE matricula=?").get(matricula);
    if (conflito) {
      return res.status(409).json({ ok: false, msg: "Já existe usuário com essa matrícula" });
    }
  }

  const tx = db.transaction(async () => {
    await db.prepare("UPDATE users SET matricula=?, nome=?, perfil=? WHERE matricula=?")
      .run(matricula, nome, perfil, oldMat);
  });

  await tx();

  // Se editou o usuário logado, atualiza a sessão
  if (req.session?.user?.matricula === oldMat) {
    req.session.user = { ...req.session.user, matricula, nome, perfil };
  }

  audit(req, "user.update", { matricula, perfil, anterior: oldMat });
  return res.json({ ok: true });
});

// Admin: remover admin/professor
// Regra: não permitir remover o último admin
app.delete("/api/admin/users-admin-prof/:matricula", requireLogin, requireAdmin, async (req, res) => {
  const matricula = String(req.params.matricula || "").trim();

  const u = await db.prepare("SELECT perfil FROM users WHERE matricula=?").get(matricula);
  if (!u) return res.status(404).json({ ok: false, msg: "Usuário não encontrado" });

  if (u.perfil !== "admin" && u.perfil !== "professor") {
    return res.status(400).json({ ok: false, msg: "Somente admin/professor podem ser removidos aqui" });
  }

  if (u.perfil === "admin") {
    const adminsRow = await db.prepare("SELECT COUNT(*) AS c FROM users WHERE perfil='admin'").get();
    const admins = adminsRow?.c || 0;
    if (admins <= 1) {
      return res.status(400).json({ ok: false, msg: "Não é possível remover o último admin" });
    }
  }

  // Evita o admin remover a si próprio acidentalmente
  if (req.session?.user?.matricula === matricula) {
    return res.status(400).json({ ok: false, msg: "Você não pode remover o usuário logado" });
  }

  await db.prepare("DELETE FROM users WHERE matricula=?").run(matricula);
  audit(req, "user.delete", { matricula });
  return res.json({ ok: true });
});


// Admin: importar alunos (CSV -> o front manda lista JSON)
app.post("/api/admin/importar-alunos", requireLogin, requireAdmin, async (req, res) => {
  const ano = anoSistema(req);
  const alunos = Array.isArray(req.body.alunos) ? req.body.alunos : [];

  const insUser = db.prepare(`
    INSERT INTO users (matricula, nome, perfil, senha_hash, primeiro_acesso)
    VALUES (?, ?, 'aluno', ?, 1)
    ON CONFLICT(matricula) DO UPDATE SET
      nome=excluded.nome,
      perfil='aluno'
  `);

  const insAno = db.prepare(`
    INSERT INTO aluno_ano (ano, matricula, serie, nome)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(ano, matricula) DO UPDATE SET
      serie=excluded.serie,
      nome=excluded.nome
  `);

  let novos = 0;
  let atualizados = 0;

  const tx = db.transaction(async () => {
    for (const a of alunos) {
      const matricula = String(a.matricula || "").trim();
      const nome = String(a.nome || "").trim();
      const serie = String(a.serie || "").trim();
      if (!matricula || !nome || !serie) continue;

      // se existe user antes?
      const existe = await db.prepare("SELECT 1 FROM users WHERE matricula=?").get(matricula);

      const hash = bcrypt.hashSync(matricula, 10);
      await insUser.run(matricula, nome, hash);

      await insAno.run(ano, matricula, serie, nome);

      if (existe) atualizados++;
      else novos++;
    }
  });

  await tx();
  audit(req, "alunos.import", { total: alunos.length, novos, atualizados, ano });
  res.json({ ok: true, ano, novos, atualizados });
});

// Admin: listar alunos do ano atual
app.get("/api/admin/alunos-ano-atual", requireLogin, requireAdminOrProfessor, async (req, res) => {
  const ano = anoSistema(req);
  const rows = await db.prepare(`
    SELECT matricula, nome, serie, ano
    FROM aluno_ano
    WHERE ano=?
    ORDER BY serie, nome
  `).all(ano);

  res.json({ ok: true, ano, rows });
});

// Admin/Professor: alunos online (últimos N minutos)
app.get("/api/admin/alunos-online", requireLogin, requireAdminOrProfessor, async (req, res) => {
  const ano = anoSistema(req);
  const minutes = Math.max(1, Math.min(60, Number(req.query.minutes || 5)));
  const rows = await db.prepare(`
    SELECT u.matricula, u.nome, u.last_activity, a.serie
    FROM users u
    JOIN aluno_ano a ON a.matricula = u.matricula AND a.ano = ?
    WHERE u.perfil = 'aluno'
      AND u.last_activity >= NOW() - INTERVAL '${minutes} minutes'
    ORDER BY u.last_activity DESC
  `).all(ano);
  res.json({ ok: true, ano, minutes, total: rows.length, rows });
});

// ===========================================
// ALUNOS - editar/remover (necessário ao front)
// ===========================================

// Admin: editar aluno (nome + série do ano atual)
// Obs: mantém user(perfil='aluno') e atualiza aluno_ano do ano vigente
app.put("/api/admin/alunos/:matricula", requireLogin, requireAdmin, async (req, res) => {
  const matricula = String(req.params.matricula || "").trim();
  const nome = String(req.body.nome || "").trim();
  const serie = String(req.body.serie || "").trim();
  const ano = anoSistema(req);

  if (!matricula) return res.status(400).json({ ok: false, msg: "Matrícula inválida" });
  if (!nome || !serie) return res.status(400).json({ ok: false, msg: "Informe nome e série" });

  const u = await db.prepare("SELECT perfil FROM users WHERE matricula=?").get(matricula);
  if (!u) return res.status(404).json({ ok: false, msg: "Aluno não encontrado" });
  if (u.perfil !== "aluno") return res.status(400).json({ ok: false, msg: "A matrícula informada não é de aluno" });

  const tx = db.transaction(async () => {
    await db.prepare("UPDATE users SET nome=?, perfil='aluno' WHERE matricula=?").run(nome, matricula);

    await db.prepare(
      `INSERT INTO aluno_ano (ano, matricula, serie, nome)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(ano, matricula) DO UPDATE SET
         serie=excluded.serie,
         nome=excluded.nome`
    ).run(ano, matricula, serie, nome);
  });

  await tx();
  return res.json({ ok: true, ano });
});

app.get("/api/admin/alunos/:matricula/perfil", requireLogin, requireAdminOrProfessor, async (req, res) => {
  const matricula = String(req.params.matricula || "").trim();
  if (!matricula) return res.status(400).json({ ok: false, msg: "Matrícula inválida" });

  const row = await db.prepare(`
    SELECT u.matricula, u.nome, u.perfil, u.data_nascimento, u.email, u.estado, u.cidade, u.endereco, u.telefone,
           a.serie AS turma, a.ano
    FROM users u
    LEFT JOIN aluno_ano a
      ON a.matricula = u.matricula AND a.ano = ?
    WHERE u.matricula = ?
  `).get(anoSistema(req), matricula);

  if (!row) return res.status(404).json({ ok: false, msg: "Aluno não encontrado" });
  return res.json({ ok: true, perfil: row });
});

// Admin: remover aluno (remove registro no users e histórico aluno_ano)
// Obs: remove todas as linhas aluno_ano da matrícula (todos os anos)
app.delete("/api/admin/alunos/:matricula", requireLogin, requireAdmin, async (req, res) => {
  const matricula = String(req.params.matricula || "").trim();

  const u = await db.prepare("SELECT perfil FROM users WHERE matricula=?").get(matricula);
  if (!u) return res.status(404).json({ ok: false, msg: "Aluno não encontrado" });
  if (u.perfil !== "aluno") return res.status(400).json({ ok: false, msg: "A matrícula informada não é de aluno" });

  const tx = db.transaction(async () => {
    await db.prepare("DELETE FROM aluno_ano WHERE matricula=?").run(matricula);
    await db.prepare("DELETE FROM users WHERE matricula=?").run(matricula);
  });

  await tx();
  return res.json({ ok: true });
});
app.get("/api/questoes", requireLogin, requireStaff, async (req, res) => {
  const ano = Number(req.query.ano || anoSistema(req));
  const allAnos = String(req.query.all_anos || "").trim() === "1";
  const search = String(req.query.search || "").trim().toLowerCase();
  const page = Math.max(1, Number(req.query.page || 1));
  // Permitimos limites menores (ex.: modal do Banco de Questões usa 5 por página)
  const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
  const offset = (page - 1) * limit;
  const simuladoId = Number(req.query.simulado_id || 0);

  let where = "WHERE 1=1";
  let params = [];
  if (!allAnos) {
    where += " AND q.ano = ?";
    params.push(ano);
  }

  const curso = String(req.query.curso || "").trim();
  const serie = String(req.query.serie || "").trim();
  const unidade = String(req.query.unidade || "").trim();

  if (curso) { where += " AND q.curso = ?"; params.push(curso); }
  if (serie) { where += " AND q.serie = ?"; params.push(serie); }
  if (unidade) { where += " AND q.unidade = ?"; params.push(unidade); }

  // Disciplina (preferimos disciplina_id; mantemos 'materia' por compatibilidade)
  const disciplinaId = String(req.query.disciplina_id || "").trim();
  if (disciplinaId) { where += " AND q.disciplina_id = ?"; params.push(Number(disciplinaId)); }

  const materia = String(req.query.materia || "").trim(); // legado
  if (materia) { where += " AND q.materia = ?"; params.push(materia); }

  if (search) {
    where += " AND (lower(q.enunciado) LIKE ? OR lower(q.materia) LIKE ? OR lower(q.tags) LIKE ? OR lower(d.nome) LIKE ?)";
    const s = `%${search}%`;
    params.push(s, s, s, s);
  }
  if (simuladoId) {
    where += " AND NOT EXISTS (SELECT 1 FROM simulado_questoes sq WHERE sq.simulado_id = ? AND sq.questao_id = q.id)";
    params.push(simuladoId);
  }

  const totalRow = await db.prepare(`
    SELECT COUNT(*) as c
    FROM questoes q
    LEFT JOIN disciplinas d ON d.id = q.disciplina_id
    ${where}
  `).get(...params);
  const total = Number(totalRow?.c || 0);

  const rows = await db.prepare(`
    SELECT
      q.id, q.ano, q.enunciado, q.correta,
      q.materia, q.tags,
      q.curso, q.serie, q.unidade,
      q.disciplina_id,
      d.nome AS disciplina_nome,
      q.imagem_url,
      q.criada_por_matricula,
      u.nome AS professor_nome
    FROM questoes q
    LEFT JOIN users u ON u.matricula = q.criada_por_matricula
    LEFT JOIN disciplinas d ON d.id = q.disciplina_id
    ${where}
    ORDER BY q.id DESC
    LIMIT ? OFFSET ?
  `).all(...params, limit, offset);

  res.json({ ok:true, total, page, limit, rows });
});

app.post("/api/questoes", requireLogin, requireStaff, async (req, res) => {
  const ano = Number(req.body.ano || anoSistema(req));
  const {
    enunciado, alternativa_a, alternativa_b, alternativa_c, alternativa_d, alternativa_e,
    correta, materia, tags,
    curso, serie, unidade,
    imagem_url, disciplina_id
  } = req.body;

  if (!enunciado || !alternativa_a || !alternativa_b || !alternativa_c || !alternativa_d || !correta) {
    return res.status(400).json({ ok:false, msg:"Preencha enunciado, alternativas A-D e correta." });
  }

  const info = await db.prepare(`
    INSERT INTO questoes
      (ano, enunciado, alternativa_a, alternativa_b, alternativa_c, alternativa_d, alternativa_e,
       correta, materia, tags, curso, serie, unidade, imagem_url, disciplina_id, criada_por_matricula)
    VALUES
      (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    RETURNING id
  `).get(
    ano,
    String(enunciado).trim(),
    String(alternativa_a).trim(),
    String(alternativa_b).trim(),
    String(alternativa_c).trim(),
    String(alternativa_d).trim(),
    alternativa_e ? String(alternativa_e).trim() : null,
    String(correta).trim().toUpperCase(),
    materia ? String(materia).trim() : null,
    tags ? String(tags).trim() : null,
    curso ? String(curso).trim() : null,
    serie ? String(serie).trim() : null,
    unidade ? String(unidade).trim() : null,
    normalizePublicImageUrl(imagem_url),
    (disciplina_id !== undefined && disciplina_id !== null && String(disciplina_id).trim() !== "") ? Number(disciplina_id) : null,
    req.session.user.matricula
  );

  audit(req, "questao.create", { id: info?.id });
  res.json({ ok:true, id: info?.id });
});


app.put("/api/questoes/:id", requireLogin, requireStaff, async (req, res) => {
  const id = Number(req.params.id);
  const {
    enunciado, alternativa_a, alternativa_b, alternativa_c, alternativa_d, alternativa_e,
    correta, materia, tags,
    disciplina_id, imagem_url,
    serie, unidade
  } = req.body;

  const ex = await db.prepare("SELECT 1 FROM questoes WHERE id=?").get(id);
  if (!ex) return res.status(404).json({ ok:false, msg:"Questão não encontrada" });

  await db.prepare(`
    UPDATE questoes
    SET enunciado=?, alternativa_a=?, alternativa_b=?, alternativa_c=?, alternativa_d=?, alternativa_e=?,
        correta=?, materia=?, tags=?,
        disciplina_id=?, imagem_url=?, serie=?, unidade=?
    WHERE id=?
  `).run(
    String(enunciado).trim(),
    String(alternativa_a).trim(),
    String(alternativa_b).trim(),
    String(alternativa_c).trim(),
    String(alternativa_d).trim(),
    alternativa_e ? String(alternativa_e).trim() : null,
    String(correta).trim().toUpperCase(),
    materia ? String(materia).trim() : null,
    tags ? String(tags).trim() : null,
    (disciplina_id !== undefined && disciplina_id !== null && String(disciplina_id).trim() !== "") ? Number(disciplina_id) : null,
    normalizePublicImageUrl(imagem_url),
    serie ? String(serie).trim() : null,
    unidade ? String(unidade).trim() : null,
    id
  );

  audit(req, "questao.update", { id });
  res.json({ ok:true });
});

app.delete("/api/questoes/:id", requireLogin, requireStaff, async (req, res) => {
  const id = Number(req.params.id);
  const q = await db.prepare("SELECT id, criada_por_matricula FROM questoes WHERE id=?").get(id);
  if (!q) return res.status(404).json({ ok:false, msg:"Questão não encontrada" });

  const perfil = String(req.user?.perfil || req.session?.user?.perfil || "").trim().toLowerCase();
  const matricula = String(req.user?.matricula || req.session?.user?.matricula || "").trim();

  if (perfil !== "admin") {
    if (!matricula || String(q.criada_por_matricula || "").trim() !== matricula) {
      return res.status(403).json({ ok:false, msg:"Você não pode apagar questões de outro professor." });
    }
  }

  await db.prepare("DELETE FROM questoes WHERE id=?").run(id);
  audit(req, "questao.delete", { id });
  res.json({ ok:true });
});

app.get("/api/questoes/:id", requireLogin, requireStaff, async (req, res) => {
  const id = Number(req.params.id);
  const q = await db.prepare("SELECT * FROM questoes WHERE id=?").get(id);
  if (!q) return res.status(404).json({ ok:false, msg:"Questão não encontrada" });
  res.json({ ok:true, questao: q });
});
// Admin: resetar senha (admin reseta senha de qualquer usuário)
// Regra:
// - senha volta a ser a matrícula
// - primeiro_acesso = 1 (obriga trocar no próximo login)
app.post("/api/admin/reset-senha", requireLogin, requireAdmin, async (req, res) => {
  const matricula = String(req.body.matricula || "").trim();
  if (!matricula) return res.status(400).json({ ok: false, msg: "Informe a matrícula" });

  const u = await db.prepare("SELECT matricula, perfil FROM users WHERE matricula=?").get(matricula);
  if (!u) return res.status(404).json({ ok: false, msg: "Usuário não encontrado" });

  const senhaHash = bcrypt.hashSync(matricula, 10);
  const primeiroAcesso = 2;

  await db.prepare("UPDATE users SET senha_hash=?, primeiro_acesso=? WHERE matricula=?")
    .run(senhaHash, primeiroAcesso, matricula);

  audit(req, "user.reset_password", { matricula, perfil: u.perfil });
  return res.json({ ok: true });
});

//admin/series-disponiveis

app.get("/api/admin/simulados", requireLogin, requireStaff, async (req, res) => {
  const rows = await db.prepare(`SELECT * FROM simulados ORDER BY id DESC`).all();
  res.json({ ok: true, simulados: rows });
});

app.get("/api/admin/simulados/:id/print-pack", requireLogin, requireAdminOrProfessor, async (req, res) => {
  const simuladoId = Number(req.params.id);
  if (!simuladoId) return res.status(400).json({ ok: false, msg: "Avaliação inválida." });

  const simulado = await db.prepare(`
    SELECT id, ano, titulo, curso, turma, unidade, inicio_em, fim_em, valor_total, num_questoes
    FROM simulados
    WHERE id = ?
  `).get(simuladoId);
  if (!simulado) return res.status(404).json({ ok: false, msg: "Avaliação não encontrada." });

  const alunos = await db.prepare(`
    SELECT a.matricula, a.nome, a.serie
    FROM aluno_ano a
    WHERE a.ano = ?
      AND a.serie = ?
      AND NOT EXISTS (
        SELECT 1
        FROM tentativas t
        WHERE t.simulado_id = ?
          AND t.${tentativasAlunoCol()} = a.matricula
          AND t.status = 'enviado'
      )
    ORDER BY a.nome
  `).all(simulado.ano, simulado.turma, simuladoId);

  const exp = Date.now() + (180 * 24 * 60 * 60 * 1000);
  const rows = (alunos || []).map((aluno) => ({
    matricula: aluno.matricula,
    nome: aluno.nome,
    serie: aluno.serie,
    correction_token: createPrintedTestToken({
      v: 1,
      sid: simulado.id,
      ano: simulado.ano,
      mat: String(aluno.matricula || "").trim(),
      turma: String(simulado.turma || "").trim(),
      exp,
    }),
  }));

  res.json({ ok: true, simulado, alunos: rows });
});

app.post("/api/admin/simulados", requireLogin, requireAdmin, async (req, res) => {
  const anoAtual = anoSistema(req);

  const {
    titulo, curso, turma, unidade,
    inicio_em, fim_em,
    duracao_min, num_questoes, valor_total
  } = req.body;

  if (!titulo || !unidade || !turma || !inicio_em || !fim_em) {
    return res.status(400).json({ ok: false, msg: "Preencha título, unidade, turma, início e fim." });
  }

  const dur = Number(duracao_min || 90);
  const num = Number(num_questoes);
  const val = Number(valor_total);

  if (!Number.isFinite(num) || num <= 0) {
    return res.status(400).json({ ok: false, msg: "Número de questões inválido." });
  }
  if (!Number.isFinite(val) || val <= 0) {
    return res.status(400).json({ ok: false, msg: "Valor total inválido." });
  }

  const duplicado = await findDuplicateSimulado({
    ano: anoAtual,
    titulo,
    unidade,
    turma,
    inicio_em,
    fim_em,
  });
  if (duplicado) {
    return res.status(409).json({ ok: false, msg: "Já existe uma avaliação idêntica cadastrada para essa turma e horário." });
  }

  const info = await db.prepare(`
    INSERT INTO simulados
      (ano, titulo, unidade, turma, inicio_em, fim_em, valor_total, num_questoes, criado_por_matricula, curso, duracao_min)
    VALUES
      (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    RETURNING id
  `).get(
    anoAtual,
    titulo.trim(),
    unidade,
    turma,
    inicio_em,
    fim_em,
    val,
    num,
    req.session.user.matricula,
    curso || null,
    dur
  );

  audit(req, "simulado.create", { id: info?.id, titulo });
  res.json({ ok: true, id: info?.id });
});


app.put("/api/admin/simulados/:id", requireLogin, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);

  const {
    titulo, curso, turma, unidade,
    inicio_em, fim_em,
    duracao_min, num_questoes, valor_total
  } = req.body;

  if (!titulo || !unidade || !turma || !inicio_em || !fim_em) {
    return res.status(400).json({ ok: false, msg: "Preencha título, unidade, turma, início e fim." });
  }

  const dur = Number(duracao_min || 90);
  const num = Number(num_questoes);
  const val = Number(valor_total);

  if (!Number.isFinite(num) || num <= 0) {
    return res.status(400).json({ ok: false, msg: "Número de questões inválido." });
  }
  if (!Number.isFinite(val) || val <= 0) {
    return res.status(400).json({ ok: false, msg: "Valor total inválido." });
  }

  const atual = await db.prepare(`SELECT ano FROM simulados WHERE id = ?`).get(id);
  if (!atual) {
    return res.status(404).json({ ok: false, msg: "Avaliação não encontrada." });
  }

  const duplicado = await findDuplicateSimulado({
    ano: atual.ano,
    titulo,
    unidade,
    turma,
    inicio_em,
    fim_em,
    excludeId: id,
  });
  if (duplicado) {
    return res.status(409).json({ ok: false, msg: "Já existe outra avaliação idêntica cadastrada para essa turma e horário." });
  }

  await db.prepare(`
    UPDATE simulados
    SET titulo=?, unidade=?, turma=?, inicio_em=?, fim_em=?,
        valor_total=?, num_questoes=?, curso=?, duracao_min=?,
        atualizado_em=NOW()
    WHERE id=?
  `).run(
    titulo.trim(),
    unidade,
    turma,
    inicio_em,
    fim_em,
    val,
    num,
    curso || null,
    dur,
    id
  );

  audit(req, "simulado.update", { id, titulo });
  res.json({ ok: true });
});


app.delete("/api/admin/simulados/:id", requireLogin, requireAdmin, async (req, res) => {
  const id = Number(req.params.id);
  await db.prepare(`DELETE FROM simulados WHERE id=?`).run(id);
  audit(req, "simulado.delete", { id });
  res.json({ ok: true });
});

// ======================================================
// REPLICAR simulado (Admin) - Implantação
// Regras validadas: (1) evita duplicidade, (2) bloqueia finalizado,
// (3) bloqueia sem questões, (5) sempre cria novo registro independente
// ======================================================
app.post("/api/admin/simulados/:id/replicar", requireLogin, requireAdmin, async (req, res) => {
  try {
    const simuladoId = Number(req.params.id);
    const anoAtual = anoSistema(req);
    const novaTurma = String(req.body?.turma || "").trim();

    if (!novaTurma) {
      return res.status(400).json({ ok: false, msg: "Selecione a nova turma." });
    }

    const sim = await db.prepare(`SELECT * FROM simulados WHERE id=?`).get(simuladoId);
    if (!sim) return res.status(404).json({ ok:false, msg:"avaliação não encontrada" });

    // turma diferente
    if (String(sim.turma || "").trim() === novaTurma) {
      return res.status(400).json({ ok:false, msg:"A nova turma deve ser diferente da turma atual." });
    }

   
    // (3) bloquear sem questões
    const totalRow = await db.prepare(
      `SELECT COUNT(*) AS c FROM simulado_questoes WHERE simulado_id=?`
    ).get(simuladoId);
    const totalQuestoes = Number(totalRow?.c || 0);

    if (totalQuestoes === 0) {
      return res.status(400).json({ ok:false, msg:"Não é permitido replicar uma avaliação sem questões." });
    }

    const existente = await findDuplicateSimulado({
      ano: anoAtual,
      titulo: sim.titulo,
      unidade: sim.unidade,
      turma: novaTurma,
      inicio_em: sim.inicio_em,
      fim_em: sim.fim_em,
    });

    if (existente) {
      return res.status(400).json({
        ok:false,
        msg:"Já existe uma avaliação idêntica para essa turma no mesmo horário."
      });
    }

    // cria novo simulado (mantendo as mesmas datas; status será calculado por datas)
    const info = await db.prepare(`
      INSERT INTO simulados
        (ano, titulo, unidade, turma, inicio_em, fim_em, valor_total, num_questoes, criado_por_matricula, curso, duracao_min)
      VALUES
        (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      RETURNING id
    `).get(
      anoAtual,
      sim.titulo,
      sim.unidade,
      novaTurma,
      sim.inicio_em,
      sim.fim_em,
      sim.valor_total,
      sim.num_questoes,
      req.session.user.matricula,
      sim.curso || null,
      sim.duracao_min || 90
    );

    const novoId = info?.id;

    // copiar questões mantendo ordem
    const questoes = await db.prepare(`
      SELECT questao_id, ordem
      FROM simulado_questoes
      WHERE simulado_id=?
      ORDER BY ordem ASC
    `).all(simuladoId);

    const stmt = db.prepare(`
      INSERT INTO simulado_questoes (simulado_id, questao_id, adicionada_por_matricula, ordem)
      VALUES (?, ?, ?, ?)
    `);

    for (const q of questoes) {
      await stmt.run(novoId, q.questao_id, req.session.user.matricula, q.ordem);
    }

    audit(req, "simulado.replicar", { id: simuladoId, novoId, turma: novaTurma });
    return res.json({ ok:true, id: novoId });

  } catch (e) {
    console.error("ERRO replicar simulado:", e);
    return res.status(500).json({ ok:false, msg:"Erro ao replicar avaliação." });
  }
});

// ======================================================
// REAPLICAR simulado (Admin)
// Reabre o mesmo simulado com novo período, mantendo bloqueio
// para quem já enviou (status = 'enviado').
// ======================================================
app.post("/api/admin/simulados/:id/reaplicar", requireLogin, async (req, res) => {
  try {
    const perfil = String(req.session?.user?.perfil || "").trim().toLowerCase();
    if (perfil !== "admin" && perfil !== "professor") {
      return res.status(403).json({ ok: false, msg: "Sem permissão." });
    }

    const simuladoId = Number(req.params.id);
    const inicio_em = String(req.body?.inicio_em || "").trim();
    const fim_em = String(req.body?.fim_em || "").trim();

    if (!inicio_em || !fim_em) {
      return res.status(400).json({ ok: false, msg: "Informe início e fim." });
    }
    if (inicio_em >= fim_em) {
      return res.status(400).json({ ok: false, msg: "O fim deve ser maior que o início." });
    }

    const sim = await db.prepare("SELECT * FROM simulados WHERE id=?").get(simuladoId);
    if (!sim) return res.status(404).json({ ok: false, msg: "avaliação não encontrada." });

    const duplicado = await findDuplicateSimulado({
      ano: sim.ano,
      titulo: sim.titulo,
      unidade: sim.unidade,
      turma: sim.turma,
      inicio_em,
      fim_em,
      excludeId: simuladoId,
    });
    if (duplicado) {
      return res.status(409).json({ ok: false, msg: "Já existe outra avaliação idêntica para essa turma no mesmo horário." });
    }

    await db.prepare(`
      UPDATE simulados
      SET inicio_em=?, fim_em=?, atualizado_em=NOW()
      WHERE id=?
    `).run(inicio_em, fim_em, simuladoId);

    audit(req, "simulado.reaplicar", { id: simuladoId, inicio_em, fim_em });
    return res.json({ ok: true });
  } catch (e) {
    console.error("ERRO reaplicar simulado:", e);
    return res.status(500).json({ ok: false, msg: "Erro ao reaplicar avaliação." });
  }
});



app.get("/api/admin/turmas-ano-atual", requireLogin, requireStaff, async (req, res) => {
  const anoAtual = anoSistema(req);

  const rows = await db.prepare(`
    SELECT DISTINCT serie
    FROM aluno_ano
    WHERE ano = ?
      AND serie IS NOT NULL
      AND TRIM(serie) <> ''
    ORDER BY serie
  `).all(anoAtual);

  res.json({ ok: true, turmas: rows.map(r => r.serie) });
});
// ======================================================
// simulado (ABRIR) - Detalhe + Questões (Admin/Professor)
// ======================================================

function computeStatus(sim) {
  const now = new Date();
  const ini = sim.inicio_em ? new Date(String(sim.inicio_em).replace(" ", "T")) : null;
  const fim = sim.fim_em ? new Date(String(sim.fim_em).replace(" ", "T")) : null;

  if (ini && now < ini) return "Agendado";
  if (ini && fim && now >= ini && now <= fim) return "Em andamento";
  if (fim && now > fim) return "Finalizado";
  return "Agendado";
}

// Detalhe do simulado + questões vinculadas
app.get("/api/simulados/:id", requireLogin, requireStaff, async (req, res) => {
  const id = Number(req.params.id);

  const sim = await db.prepare(`SELECT * FROM simulados WHERE id=?`).get(id);
  if (!sim) return res.status(404).json({ ok:false, msg:"avaliação não encontrada" });

  const totalRow = await db.prepare(`SELECT COUNT(*) AS c FROM simulado_questoes WHERE simulado_id=?`).get(id);
  const total = Number(totalRow?.c || 0);

  const questoes = await db.prepare(`
    SELECT q.*, d.nome AS disciplina_nome, u.nome AS professor_nome
    FROM simulado_questoes sq
    JOIN questoes q ON q.id = sq.questao_id
    LEFT JOIN disciplinas d ON d.id = q.disciplina_id
    LEFT JOIN users u ON u.matricula = q.criada_por_matricula
    WHERE sq.simulado_id=?
    ORDER BY COALESCE(sq.adicionada_em, '1970-01-01 00:00:00') DESC, sq.ordem DESC
  `).all(id);

  res.json({
    ok: true,
    simulado: { ...sim, status: computeStatus(sim) },
    total_questoes: total,
    questoes
  });
});

// Função central: adiciona questão ao simulado com trava e limite
async function addQuestaoAosimuladoTx(simuladoId, questaoId, matricula) {
  try {
    const tx = db.transaction(async () => {
      const sim = await db.prepare(
        `SELECT id, num_questoes FROM simulados WHERE id=? FOR UPDATE`
      ).get(simuladoId);
      if (!sim) {
        return { ok:false, status:404, msg:"avaliação não encontrada" };
      }

      const atualRow = await db.prepare(
        `SELECT COUNT(*) AS c FROM simulado_questoes WHERE simulado_id=?`
      ).get(simuladoId);
      const atual = Number(atualRow?.c || 0);

      if (atual >= Number(sim.num_questoes || 0)) {
        return { ok:false, status:409, msg:"Limite de questões atingido nesta avaliação." };
      }

      // evita duplicar
      const existe = await db.prepare(`
        SELECT 1 FROM simulado_questoes WHERE simulado_id=? AND questao_id=?
      `).get(simuladoId, questaoId);

      if (existe) {
        return { ok:false, status:409, msg:"Esta questão já está na avaliação." };
      }

      // ordem: próxima posição (1..N). A tabela tem ordem NOT NULL.
      const proximaOrdem = Number(atual) + 1;

      await db.prepare(`
        INSERT INTO simulado_questoes (simulado_id, questao_id, ordem, adicionada_por_matricula, adicionada_em)
        VALUES (?, ?, ?, ?, NOW())
      `).run(simuladoId, questaoId, proximaOrdem, matricula);

      return { ok:true };
    });

    return await tx();
  } catch (e) {
    return { ok:false, status:500, msg:"Erro ao adicionar questão.", detail: String(e.message || e) };
  }
}

// Adicionar questão EXISTENTE ao simulado
app.post("/api/simulados/:id/questoes", requireLogin, requireStaff, async (req, res) => {
  const simuladoId = Number(req.params.id);
  const questaoId = Number(req.body.questao_id);

  if (!questaoId) return res.status(400).json({ ok:false, msg:"Informe questao_id" });

  const q = await db.prepare(`SELECT id FROM questoes WHERE id=?`).get(questaoId);
  if (!q) return res.status(404).json({ ok:false, msg:"Questão não encontrada" });

  const r = await addQuestaoAosimuladoTx(simuladoId, questaoId, req.session.user.matricula);
  if (!r.ok) return res.status(r.status || 400).json({ ok:false, msg:r.msg, detail: r.detail });

  audit(req, "simulado.add_questao", { simuladoId, questaoId });
  return res.json({ ok:true });
});

// Remover questão do simulado
app.delete("/api/simulados/:id/questoes/:questaoId", requireLogin, requireStaff, async (req, res) => {
  const simuladoId = Number(req.params.id);
  const questaoId = Number(req.params.questaoId);

  await db.prepare(`DELETE FROM simulado_questoes WHERE simulado_id=? AND questao_id=?`).run(simuladoId, questaoId);
  audit(req, "simulado.remove_questao", { simuladoId, questaoId });
  res.json({ ok:true });
});

// Criar questão DENTRO do simulado (já adiciona automaticamente)
app.post("/api/simulados/:id/questoes/criar", requireLogin, requireStaff, async (req, res) => {
  const simuladoId = Number(req.params.id);

  const sim = await db.prepare(`SELECT * FROM simulados WHERE id=?`).get(simuladoId);
  if (!sim) return res.status(404).json({ ok:false, msg:"avaliação não encontrada" });

  const {
    enunciado, alternativa_a, alternativa_b, alternativa_c, alternativa_d, alternativa_e,
    correta, materia, tags,
    imagem_url, disciplina_id
  } = req.body;

  if (!enunciado || !alternativa_a || !alternativa_b || !alternativa_c || !alternativa_d || !correta) {
    return res.status(400).json({ ok:false, msg:"Preencha enunciado, alternativas A-D e correta." });
  }

  // cria questão com metadados herdados do simulado
  const info = await db.prepare(`
    INSERT INTO questoes
      (ano, enunciado, alternativa_a, alternativa_b, alternativa_c, alternativa_d, alternativa_e,
       correta, materia, tags, curso, serie, unidade, imagem_url, disciplina_id, criada_por_matricula)
    VALUES
      (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    RETURNING id
  `).get(
    sim.ano,
    String(enunciado).trim(),
    String(alternativa_a).trim(),
    String(alternativa_b).trim(),
    String(alternativa_c).trim(),
    String(alternativa_d).trim(),
    alternativa_e ? String(alternativa_e).trim() : null,
    String(correta).trim().toUpperCase(),
    materia ? String(materia).trim() : null,
    tags ? String(tags).trim() : null,
    sim.curso || null,
    sim.turma || null,      // aqui você usa turma como série (1º INFO A etc.)
    sim.unidade || null,
    normalizePublicImageUrl(imagem_url),
    (disciplina_id !== undefined && disciplina_id !== null && String(disciplina_id).trim() !== "") ? Number(disciplina_id) : null,
    req.session.user.matricula
  );

  const questaoId = info?.id;

  const r = await addQuestaoAosimuladoTx(simuladoId, questaoId, req.session.user.matricula);
  if (!r.ok) return res.status(r.status || 400).json({ ok:false, msg:r.msg, detail:r.detail });

  audit(req, "simulado.create_questao", { simuladoId, questaoId });
  res.json({ ok:true, questao_id: questaoId });
});

// Upload de imagem de questão (admin/professor)
app.post("/api/upload/questao-imagem", requireLogin, requireStaff, upload.single("imagem"), (req, res) => {
  if (!req.file) return res.status(400).json({ ok:false, msg:"Nenhuma imagem enviada." });

  // caminho público acessível pelo front
  const url = `/uploads/${req.file.filename}`;
  res.json({ ok:true, url });
});

// Tratamento de erro do Multer (upload)
app.use((err, req, res, next) => {
  if (err && err.message && err.message.includes("Tipo de arquivo")) {
    return res.status(400).json({ ok: false, msg: err.message });
  }
  if (err && err.code === "LIMIT_FILE_SIZE") {
    return res.status(400).json({ ok: false, msg: "Imagem muito grande. Limite 2MB." });
  }
  return next(err);
});

app.get("/api/disciplinas", requireStaff, async (req, res) => {
  try {
    const curso = String(req.query.curso || "").trim();
    const serie = String(req.query.serie || "").trim();
    const unidade = String(req.query.unidade || "").trim();
    const ano = Number(req.query.ano || anoSistema(req));

    const temContexto = !!(curso && serie && unidade && Number.isFinite(ano));

    if (!temContexto) {
      const rows = await db
        .prepare(`SELECT id, nome FROM disciplinas ORDER BY nome`)
        .all();
      return res.json({ ok: true, disciplinas: rows });
    }

    const rows = await db
      .prepare(
        `SELECT id, nome
         FROM disciplinas
         WHERE (curso = ? AND serie = ? AND unidade = ? AND ano = ?)
            OR (curso = '*' AND serie = '*' AND unidade = '*' AND ano = 0)
         ORDER BY nome`
      )
      .all(curso, serie, unidade, ano);

    return res.json({ ok: true, disciplinas: rows });
  } catch (e) {
    console.error("Erro ao listar disciplinas:", e);
    return res.status(500).json({ ok: false, erro: "Erro ao listar disciplinas" });
  }
});

app.post("/api/disciplinas", requireStaff, async (req, res) => {
  try {
    const nome = String(req.body.nome || "").trim();
    if (!nome) {
      return res.status(400).json({ ok: false, erro: "Informe o nome da disciplina." });
    }

    const existente = await db
      .prepare(`SELECT id, nome FROM disciplinas WHERE lower(nome) = lower(?) LIMIT 1`)
      .get(nome);
    if (existente) {
      return res.status(409).json({ ok: false, msg: "Disciplina já cadastrada.", id: existente.id });
    }

    // Disciplinas globais: válidas para todas as turmas/cursos
    const info = await db
      .prepare(
        `INSERT INTO disciplinas (nome, curso, serie, unidade, ano)
         VALUES (?, '*', '*', '*', 0)
         RETURNING id`
      )
      .get(nome);

    return res.json({ ok: true, id: info?.id, nome });
  } catch (e) {
    console.error("Erro ao cadastrar disciplina:", e);
    return res.status(500).json({ ok: false, erro: "Erro ao cadastrar disciplina" });
  }
});

// Migração simples: transforma disciplinas antigas em globais
app.post("/api/admin/disciplinas/migrar-global", requireLogin, requireAdmin, async (req, res) => {
  try {
    const r = await db.prepare(`
      UPDATE disciplinas
      SET curso='*', serie='*', unidade='*', ano=0
      WHERE curso <> '*' OR serie <> '*' OR unidade <> '*' OR ano <> 0
    `).run();
    res.json({ ok: true, updated: r.rowCount || 0 });
  } catch (e) {
    console.error("Erro ao migrar disciplinas:", e);
    res.status(500).json({ ok: false, msg: "Erro ao migrar disciplinas." });
  }
});

// ==========================================================
// ALUNO — simulados (implantação)
// Regras:
// - só aparece no horário agendado (inicio_em <= agora <= fim_em)
// - questões embaralhadas por tentativa
// - 1 questão por vez
// - registrar avisos (troca de aba/janela/sair) e encerrar com 3 avisos
// ==========================================================

function nowSql() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function simuladoLogicalKey(simulado) {
  return [
    Number(simulado?.ano || 0),
    String(simulado?.titulo || "").trim(),
    String(simulado?.unidade || "").trim(),
    String(simulado?.turma || "").trim(),
    String(simulado?.inicio_em || "").trim(),
    String(simulado?.fim_em || "").trim(),
  ].join("||");
}

async function findDuplicateSimulado({ ano, titulo, unidade, turma, inicio_em, fim_em, excludeId = null }) {
  const params = [
    Number(ano || 0),
    String(titulo || "").trim(),
    String(unidade || "").trim(),
    String(turma || "").trim(),
    String(inicio_em || "").trim(),
    String(fim_em || "").trim(),
  ];

  let sql = `
    SELECT id
    FROM simulados
    WHERE ano = ?
      AND titulo = ?
      AND unidade = ?
      AND turma = ?
      AND inicio_em = ?
      AND fim_em = ?
  `;

  if (excludeId) {
    sql += " AND id <> ?";
    params.push(Number(excludeId));
  }

  sql += " ORDER BY id DESC LIMIT 1";
  return db.prepare(sql).get(...params);
}

async function findEquivalentSimuladoIds(simulado) {
  if (!simulado) return [];
  const rows = await db.prepare(`
    SELECT id
    FROM simulados
    WHERE ano = ?
      AND titulo = ?
      AND unidade = ?
      AND turma = ?
      AND inicio_em = ?
      AND fim_em = ?
    ORDER BY id DESC
  `).all(
    Number(simulado.ano || 0),
    String(simulado.titulo || "").trim(),
    String(simulado.unidade || "").trim(),
    String(simulado.turma || "").trim(),
    String(simulado.inicio_em || "").trim(),
    String(simulado.fim_em || "").trim()
  );
  return (rows || []).map((row) => Number(row.id)).filter(Boolean);
}

function parseSqlDate(value) {
  if (!value) return null;
  const dt = new Date(String(value).replace(" ", "T"));
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function addDaysSql(value, days) {
  const dt = parseSqlDate(value);
  if (!dt) return null;
  dt.setDate(dt.getDate() + Number(days || 0));
  return dt;
}

function toSqlDateTime(value) {
  const dt = value instanceof Date ? value : parseSqlDate(value);
  if (!dt) return null;
  const pad = (n) => String(n).padStart(2, "0");
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())} ${pad(dt.getHours())}:${pad(dt.getMinutes())}:${pad(dt.getSeconds())}`;
}

function shuffleArray(arr) {
  // Fisher-Yates
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

async function finalizeTentativa(tentativaId, motivo) {
  const t = await db
    .prepare(
      `SELECT t.*, s.valor_total, s.num_questoes
       FROM tentativas t
       JOIN simulados s ON s.id = t.simulado_id
       WHERE t.id = ?`
    )
    .get(tentativaId);

  if (!t) return { ok: false, status: 404, msg: "Tentativa não encontrada" };
  if (t.status !== 'em_andamento') {
    return {
      ok: true,
      tentativa: {
        id: t.id,
        status: t.status,
        acertos: t.acertos || 0,
        nota: t.nota || 0,
      },
    };
  }

  const row = await db
    .prepare(
      `SELECT COALESCE(SUM(correta), 0) AS acertos
       FROM tentativa_respostas
       WHERE tentativa_id = ?`
    )
    .get(tentativaId);

  const acertos = Number(row?.acertos || 0);
  const total = Number(t.num_questoes || 0) || 1;
  const valorTotal = Number(t.valor_total || 0);
  const nota = Number(((acertos / total) * valorTotal).toFixed(2));

  const statusFinal = (motivo === 'envio') ? 'enviado' : 'expirado';
  await db.prepare(
    `UPDATE tentativas
     SET status = ?, acertos = ?, nota = ?, finalizado_em = NOW()
     WHERE id = ?`
  ).run(statusFinal, acertos, nota, tentativaId);

  if (motivo !== 'envio') {
    await db.prepare(
      `UPDATE tentativas
       SET bloqueado = 1, bloqueado_motivo = ?, bloqueado_em = NOW()
       WHERE id = ?`
    ).run(motivo, tentativaId);
  }

  return {
    ok: true,
    tentativa: {
      id: tentativaId,
      status: statusFinal,
      acertos,
      nota,
      finalizado_em: nowSql(),
      revisao_liberada_em: toSqlDateTime(addDaysSql(nowSql(), 10)),
    },
  };
}

// Lista simulados disponíveis para o aluno (somente no horário)
app.get('/api/aluno/simulados', requireLogin, async (req, res) => {
  try {
    if (req.session.user.perfil !== 'aluno') {
      return res.status(403).json({ ok: false, msg: 'Sem permissão' });
    }

    const ano = anoSistema(req);
    const matricula = req.session.user.matricula;

    const aluno = await db
      .prepare('SELECT serie FROM aluno_ano WHERE ano = ? AND matricula = ?')
      .get(ano, matricula);

    const turma = aluno?.serie;
    if (!turma) return res.json({ ok: true, rows: [], turma: null });

    const agora = nowSql();

    const rows = await db.prepare(`
      SELECT s.id, s.titulo, s.unidade, s.curso, s.turma, s.inicio_em, s.fim_em,
             s.duracao_min, s.num_questoes, s.valor_total
      FROM simulados s
      WHERE s.ano = ?
        AND s.turma = ?
      ORDER BY s.inicio_em DESC, s.id DESC
    `).all(ano, turma);

    const out = [];
    for (const s of rows) {
      let t = null;
      let bloqueado = null;

      // Se a tabela tentativas ainda não existir, não pode quebrar o sistema.
      try {
        t = await db.prepare(`
          SELECT id, status, termina_em, avisos
          FROM tentativas
          WHERE simulado_id = ? AND ${tentativasAlunoCol()} = ?
          ORDER BY id DESC
          LIMIT 1
        `).get(s.id, matricula);
        bloqueado = await db.prepare(`
          SELECT 1
          FROM tentativas
          WHERE simulado_id = ? AND ${tentativasAlunoCol()} = ? AND bloqueado = 1 AND liberado_em IS NULL
          LIMIT 1
        `).get(s.id, matricula);
      } catch (e) {
        // ignora: banco ainda sem tentativas
        t = null;
        bloqueado = null;
      }

      const temAndamento = t && t.status === 'em_andamento';
      const ini = s.inicio_em;
      const fim = s.fim_em;
      const agendado = ini && agora < ini;
      const emAndamento = ini && fim && agora >= ini && agora <= fim;
      const finalizado = fim && agora > fim;
      const statussimulado = bloqueado ? "Bloqueado" : (emAndamento ? "Em andamento" : (agendado ? "Agendado" : (finalizado ? "Finalizado" : "Agendado")));
      const podeIniciar = !bloqueado && emAndamento;

      out.push({
        ...s,
        tentativa: t ? { id: t.id, status: t.status, termina_em: t.termina_em, avisos: t.avisos } : null,
        acao: temAndamento ? 'continuar' : (podeIniciar ? 'iniciar' : 'indisponivel'),
        status_simulado: statussimulado,
        pode_iniciar: podeIniciar,
        _logicalKey: simuladoLogicalKey(s),
      });
    }

    const grouped = new Map();
    for (const row of out) {
      const key = row._logicalKey;
      const current = grouped.get(key);
      if (!current) {
        grouped.set(key, row);
        continue;
      }

      const currentPriority =
        current.tentativa?.status === "em_andamento" ? 4 :
        current.tentativa?.status === "enviado" ? 3 :
        current.status_simulado === "Bloqueado" ? 2 : 1;
      const rowPriority =
        row.tentativa?.status === "em_andamento" ? 4 :
        row.tentativa?.status === "enviado" ? 3 :
        row.status_simulado === "Bloqueado" ? 2 : 1;

      if (rowPriority > currentPriority || (rowPriority === currentPriority && Number(row.id) > Number(current.id))) {
        grouped.set(key, row);
      }
    }

    const deduped = Array.from(grouped.values())
      .map(({ _logicalKey, ...row }) => {
        if (row.tentativa?.status === "enviado") {
          return {
            ...row,
            acao: "indisponivel",
            pode_iniciar: false,
            status_simulado: "Concluído",
          };
        }
        return row;
      })
      .sort((a, b) => {
        const byStart = String(b.inicio_em || "").localeCompare(String(a.inicio_em || ""));
        if (byStart !== 0) return byStart;
        return Number(b.id || 0) - Number(a.id || 0);
      });

    return res.json({ ok: true, rows: deduped, turma });
  } catch (e) {
    console.error('ERRO /api/aluno/simulados:', e);
    return res.status(500).json({ ok: false, msg: 'Erro ao carregar avaliações.' });
  }
});


// Iniciar ou continuar uma tentativa
app.post('/api/aluno/simulados/:id/iniciar', requireLogin, async (req, res) => {
  try {
    if (req.session.user.perfil !== 'aluno') {
      return res.status(403).json({ ok: false, msg: 'Sem permissão' });
    }

    const simuladoId = Number(req.params.id);
    const matricula = req.session.user.matricula;

    // 🔒 Se está bloqueado, não pode iniciar
    const bloqueado = await db.prepare(`
      SELECT 1
      FROM tentativas
      WHERE simulado_id = ? AND ${tentativasAlunoCol()} = ? AND bloqueado = 1 AND liberado_em IS NULL
      LIMIT 1
    `).get(simuladoId, matricula);

    if (bloqueado) {
      return res.status(403).json({
        ok: false,
        error: "simulado_BLOQUEADO",
        msg: "Você está bloqueado nesta avaliação. Aguarde liberação do professor."
      });
    }

    // 🔒 Se já enviou este simulado, não pode refazer
    const jaEnviado = await db.prepare(`
      SELECT id
      FROM tentativas
      WHERE simulado_id = ? AND ${tentativasAlunoCol()} = ? AND status = 'enviado'
      LIMIT 1
    `).get(simuladoId, matricula);

    if (jaEnviado) {
      return res.status(409).json({
        ok: false,
        error: "simulado_JA_CONCLUIDO",
        msg: "Você já concluiu esta avaliação e não pode refazer."
      });
    }


    // ✅ Ano letivo real do aluno (não depende do relógio do PC)
    const rowAno = await db.prepare(`
      SELECT MAX(ano) AS ano
      FROM aluno_ano
      WHERE matricula = ?
    `).get(matricula);

    const ano = Number(rowAno?.ano || 0);
    if (!ano) {
      return res.status(400).json({ ok: false, msg: 'Aluno sem ano letivo cadastrado.' });
    }

    const aluno = await db
      .prepare('SELECT serie FROM aluno_ano WHERE ano = ? AND matricula = ?')
      .get(ano, matricula);

    const turma = aluno?.serie;
    if (!turma) {
      return res.status(400).json({ ok: false, msg: 'Aluno sem turma no ano atual.' });
    }

    const simulado = await db.prepare(`
      SELECT *
      FROM simulados
      WHERE id = ? AND ano = ? AND turma = ?
    `).get(simuladoId, ano, turma);

    if (!simulado) {
      return res.status(404).json({ ok: false, msg: 'avaliação não encontrada para sua turma.' });
    }

    const agora = nowSql();
    if (!(simulado.inicio_em <= agora && simulado.fim_em >= agora)) {
      return res.status(400).json({ ok: false, msg: 'avaliação fora do horário agendado.' });
    }

    const equivalentIds = await findEquivalentSimuladoIds(simulado);
    const ids = equivalentIds.length ? equivalentIds : [simuladoId];
    const idsSql = ids.map((_, index) => `$${index + 1}`).join(", ");

    const bloqueadoGrupo = await db.prepare(`
      SELECT simulado_id
      FROM tentativas
      WHERE simulado_id IN (${idsSql})
        AND ${tentativasAlunoCol()} = $${ids.length + 1}
        AND bloqueado = 1
        AND liberado_em IS NULL
      ORDER BY id DESC
      LIMIT 1
    `).get(...ids, matricula);

    if (bloqueadoGrupo) {
      return res.status(403).json({
        ok: false,
        error: "simulado_BLOQUEADO",
        msg: "Você está bloqueado nesta avaliação. Aguarde liberação do professor."
      });
    }

    const jaEnviadoGrupo = await db.prepare(`
      SELECT id
      FROM tentativas
      WHERE simulado_id IN (${idsSql})
        AND ${tentativasAlunoCol()} = $${ids.length + 1}
        AND status = 'enviado'
      ORDER BY id DESC
      LIMIT 1
    `).get(...ids, matricula);

    if (jaEnviadoGrupo) {
      return res.status(409).json({
        ok: false,
        error: "simulado_JA_CONCLUIDO",
        msg: "Você já concluiu esta avaliação e não pode refazer."
      });
    }

    // ✅ Se já existe tentativa em andamento e dentro do tempo: continuar
    const existente = await db.prepare(`
      SELECT *
      FROM tentativas
      WHERE simulado_id IN (${idsSql}) AND ${tentativasAlunoCol()} = $${ids.length + 1}
      ORDER BY id DESC
      LIMIT 1
    `).get(...ids, matricula);

    if (existente && existente.status === 'em_andamento') {
      if (agora > existente.termina_em) {
        const fin = await finalizeTentativa(existente.id, 'tempo');
        return res.json({ ok: true, finalizado: true, ...fin });
      }
      return res.json({ ok: true, tentativaId: existente.id, continuar: true });
    }

    // ✅ Busca questões do simulado
    const questoesRows = await db.prepare(`
      SELECT questao_id
      FROM simulado_questoes
      WHERE simulado_id = ?
      ORDER BY ordem ASC
    `).all(simuladoId);
    const questoes = questoesRows.map(r => r.questao_id);

    if (!questoes.length) {
      return res.status(400).json({ ok: false, msg: 'Esta avaliação não possui questões.' });
    }

    const embaralhadas = shuffleArray(questoes);
    const terminaEm = addMinutes(agora, Number(simulado.duracao_min || 90));

    if (!terminaEm) {
      return res.status(500).json({ ok: false, msg: 'Erro ao calcular tempo da avaliação.' });
    }

    const info = await insertTentativa(simuladoId, matricula, terminaEm, JSON.stringify(embaralhadas), agora);

    return res.json({ ok: true, tentativaId: info?.id, continuar: false });

  } catch (e) {
    console.error('ERRO /api/aluno/simulados/:id/iniciar:', e);
    return res.status(500).json({ ok: false, msg: 'Erro ao iniciar avaliação.' });
  }
});



// Info da tentativa (contador, progresso)
app.get('/api/aluno/tentativas/:id', requireLogin, async (req, res) => {
  if (req.session.user.perfil !== 'aluno') {
    return res.status(403).json({ ok: false, msg: 'Sem permissão' });
  }
  const tentativaId = Number(req.params.id);
  const matricula = req.session.user.matricula;

  const t = await db
    .prepare(
      `SELECT t.*, s.titulo, s.unidade, s.valor_total, s.num_questoes, s.duracao_min
       FROM tentativas t
       JOIN simulados s ON s.id = t.simulado_id
       WHERE t.id = ? AND t.${tentativasAlunoCol()} = ?`
    )
    .get(tentativaId, matricula);

  if (!t) return res.status(404).json({ ok: false, msg: 'Tentativa não encontrada' });

  const agora = nowSql();
  if (t.status === 'em_andamento' && agora > t.termina_em) {
    const fin = await finalizeTentativa(tentativaId, 'tempo');
    return res.json({ ok: true, finalizado: true, ...fin });
  }

  const ordem = JSON.parse(t.ordem_json || '[]');
  const respondidasRow = await db
    .prepare(`SELECT COUNT(*) AS c FROM tentativa_respostas WHERE tentativa_id = ?`)
    .get(tentativaId);
  const respondidas = Number(respondidasRow?.c || 0);

  return res.json({
    ok: true,
    tentativa: {
      id: t.id,
      simulado_id: t.simulado_id,
      titulo: t.titulo,
      unidade: t.unidade,
      status: t.status,
      avisos: t.avisos,
      termina_em: t.termina_em,
      total: ordem.length,
      respondidas,
      acertos: t.acertos,
      nota: t.nota,
      valor_total: t.valor_total,
    },
  });
});

// Buscar questão N (1 por vez)
app.get('/api/aluno/tentativas/:id/questoes/:n', requireLogin, async (req, res) => {
  if (req.session.user.perfil !== 'aluno') {
    return res.status(403).json({ ok: false, msg: 'Sem permissão' });
  }
  const tentativaId = Number(req.params.id);
  const n = Number(req.params.n);
  const matricula = req.session.user.matricula;

  const t = await db
    .prepare(`SELECT * FROM tentativas WHERE id = ? AND ${tentativasAlunoCol()} = ?`)
    .get(tentativaId, matricula);
  if (!t) return res.status(404).json({ ok: false, msg: 'Tentativa não encontrada' });

  const agora = nowSql();
  if (t.status === 'em_andamento' && agora > t.termina_em) {
    const fin = await finalizeTentativa(tentativaId, 'tempo');
    return res.json({ ok: true, finalizado: true, ...fin });
  }

  if (t.status !== 'em_andamento') {
    return res.json({ ok: true, finalizado: true, tentativa: { id: t.id, status: t.status, acertos: t.acertos, nota: t.nota } });
  }

  const ordem = JSON.parse(t.ordem_json || '[]');
  if (!ordem.length) return res.status(400).json({ ok: false, msg: 'Ordem de questões inválida.' });

  const idx = n - 1;
  if (idx < 0 || idx >= ordem.length) {
    return res.status(400).json({ ok: false, msg: 'Questão inválida.' });
  }

  const questaoId = ordem[idx];
  const q = await db
    .prepare(
      `SELECT q.id, q.enunciado, q.alternativa_a, q.alternativa_b, q.alternativa_c, q.alternativa_d, q.alternativa_e,
              q.imagem_url, d.nome AS disciplina_nome, q.materia
       FROM questoes q
       LEFT JOIN disciplinas d ON d.id = q.disciplina_id
       WHERE q.id = ?`
    )
    .get(questaoId);
  if (!q) return res.status(404).json({ ok: false, msg: 'Questão não encontrada.' });

  const r = await db
    .prepare(`SELECT marcada FROM tentativa_respostas WHERE tentativa_id = ? AND questao_id = ?`)
    .get(tentativaId, questaoId);

  return res.json({
    ok: true,
    questao: {
      ...q,
      marcada: r?.marcada || null,
    },
    progresso: { atual: n, total: ordem.length },
  });
});

// Responder questão (salva/atualiza)
app.post('/api/aluno/tentativas/:id/responder', requireLogin, async (req, res) => {
  if (req.session.user.perfil !== 'aluno') {
    return res.status(403).json({ ok: false, msg: 'Sem permissão' });
  }
  const tentativaId = Number(req.params.id);
  const matricula = req.session.user.matricula;
  const questaoId = Number(req.body.questao_id);
  const marcada = String(req.body.marcada || '').trim().toUpperCase();

  const t = await db.prepare(`SELECT * FROM tentativas WHERE id = ? AND ${tentativasAlunoCol()} = ?`).get(tentativaId, matricula);
  if (!t) return res.status(404).json({ ok: false, msg: 'Tentativa não encontrada.' });

  const agora = nowSql();
  if (t.status === 'em_andamento' && agora > t.termina_em) {
    const fin = await finalizeTentativa(tentativaId, 'tempo');
    return res.json({ ok: true, finalizado: true, ...fin });
  }
  if (t.status !== 'em_andamento') return res.status(400).json({ ok: false, msg: 'Tentativa já finalizada.' });

  if (!questaoId || !['A','B','C','D','E'].includes(marcada)) {
    return res.status(400).json({ ok: false, msg: 'Resposta inválida.' });
  }

  const correta = await db.prepare('SELECT correta FROM questoes WHERE id = ?').get(questaoId);
  if (!correta) return res.status(404).json({ ok: false, msg: 'Questão não encontrada.' });

  const isCorreta = correta.correta === marcada ? 1 : 0;

  // ✅ ordem (NOT NULL em alguns bancos): posição da questão dentro da tentativa
  let ordem = null;
  try {
    const arr = JSON.parse(t.ordem_json || "[]");
    const idx = arr.indexOf(questaoId);
    if (idx >= 0) ordem = idx + 1;
  } catch(_) {}
  if (!ordem) ordem = 1;

  await db.prepare(
    `INSERT INTO tentativa_respostas (tentativa_id, questao_id, ordem, marcada, correta)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(tentativa_id, questao_id)
     DO UPDATE SET ordem=excluded.ordem, marcada=excluded.marcada, correta=excluded.correta, respondida_em=NOW()`
  ).run(tentativaId, questaoId, ordem, marcada, isCorreta);

  return res.json({ ok: true });
});

// Registrar aviso (troca de aba/janela/sair). Com 3 avisos encerra.
app.post('/api/aluno/tentativas/:id/aviso', requireLogin, async (req, res) => {
  if (req.session.user.perfil !== 'aluno') {
    return res.status(403).json({ ok: false, msg: 'Sem permissão' });
  }
  const tentativaId = Number(req.params.id);
  const matricula = req.session.user.matricula;

  const t = await db.prepare(`SELECT * FROM tentativas WHERE id = ? AND ${tentativasAlunoCol()} = ?`).get(tentativaId, matricula);
  if (!t) return res.status(404).json({ ok: false, msg: 'Tentativa não encontrada.' });
  if (t.status !== 'em_andamento') {
    return res.json({ ok: true, encerrado: true, tentativa: { id: t.id, status: t.status, acertos: t.acertos, nota: t.nota, avisos: t.avisos } });
  }

  const novo = Number(t.avisos || 0) + 1;
  await db.prepare('UPDATE tentativas SET avisos = ? WHERE id = ?').run(novo, tentativaId);

  if (novo >= 3) {
    const fin = await finalizeTentativa(tentativaId, 'avisos');
    return res.json({ ok: true, encerrado: true, avisos: novo, ...fin });
  }

  return res.json({ ok: true, encerrado: false, avisos: novo });
});

// Enviar simulado
app.post('/api/aluno/tentativas/:id/enviar', requireLogin, async (req, res) => {
  if (req.session.user.perfil !== 'aluno') {
    return res.status(403).json({ ok: false, msg: 'Sem permissão' });
  }

  const tentativaId = Number(req.params.id);
  const matricula = req.session.user.matricula;

  const t = await db.prepare(
    `SELECT * FROM tentativas WHERE id = ? AND ${tentativasAlunoCol()} = ?`
  ).get(tentativaId, matricula);

  if (!t) return res.status(404).json({ ok: false, msg: 'Tentativa não encontrada.' });

  // total de questões
  const ordem = JSON.parse(t.ordem_json || '[]');
  const total = ordem.length;

  // quantas marcadas (marcada não nula)
  const marcadasRow = await db.prepare(`
    SELECT COUNT(*) AS c
    FROM tentativa_respostas
    WHERE tentativa_id = ?
      AND marcada IS NOT NULL
  `).get(tentativaId);
  const marcadas = Number(marcadasRow?.c || 0);

  if (marcadas < total) {
    return res.status(400).json({
      ok: false,
      msg: `Você ainda não marcou todas as questões (${marcadas}/${total}).`
    });
  }

  const fin = await finalizeTentativa(tentativaId, 'envio');
  return res.json(fin);
});

app.post("/api/admin/printed-tests/resolve", requireLogin, requireAdminOrProfessor, async (req, res) => {
  const token = String(req.body?.token || "").trim();
  const parsed = parsePrintedTestToken(token);
  if (!parsed?.sid || !parsed?.mat) {
    return res.status(400).json({ ok: false, msg: "Código da prova impressa inválido." });
  }

  const simulado = await db.prepare(`
    SELECT id, ano, titulo, curso, turma, unidade, valor_total, num_questoes
    FROM simulados
    WHERE id = ?
  `).get(Number(parsed.sid));
  if (!simulado) return res.status(404).json({ ok: false, msg: "Avaliação não encontrada." });

  const aluno = await db.prepare(`
    SELECT matricula, nome, serie
    FROM aluno_ano
    WHERE ano = ? AND matricula = ?
  `).get(simulado.ano, String(parsed.mat).trim());
  if (!aluno) return res.status(404).json({ ok: false, msg: "Aluno não encontrado para esta avaliação." });

  const questoes = await db.prepare(`
    SELECT sq.ordem, q.id, q.correta
    FROM simulado_questoes sq
    JOIN questoes q ON q.id = sq.questao_id
    WHERE sq.simulado_id = ?
    ORDER BY sq.ordem ASC
  `).all(simulado.id);

  res.json({
    ok: true,
    simulado,
    aluno,
    total_questoes: questoes.length,
    questoes: (questoes || []).map((q) => ({ ordem: q.ordem, questao_id: q.id })),
  });
});

app.post("/api/admin/printed-tests/corrigir", requireLogin, requireAdminOrProfessor, async (req, res) => {
  const token = String(req.body?.token || "").trim();
  const answers = req.body?.answers && typeof req.body.answers === "object" ? req.body.answers : null;
  const parsed = parsePrintedTestToken(token);
  if (!parsed?.sid || !parsed?.mat) {
    return res.status(400).json({ ok: false, msg: "Código da prova impressa inválido." });
  }
  if (!answers) {
    return res.status(400).json({ ok: false, msg: "Respostas não informadas." });
  }

  const simulado = await db.prepare(`
    SELECT id, ano, turma, duracao_min
    FROM simulados
    WHERE id = ?
  `).get(Number(parsed.sid));
  if (!simulado) return res.status(404).json({ ok: false, msg: "Avaliação não encontrada." });

  const alunoMatricula = String(parsed.mat).trim();
  const aluno = await db.prepare(`
    SELECT matricula, nome, serie
    FROM aluno_ano
    WHERE ano = ? AND matricula = ?
  `).get(simulado.ano, alunoMatricula);
  if (!aluno) return res.status(404).json({ ok: false, msg: "Aluno não encontrado." });

  const existente = await db.prepare(`
    SELECT id
    FROM tentativas
    WHERE simulado_id = ? AND ${tentativasAlunoCol()} = ? AND status = 'enviado'
    LIMIT 1
  `).get(simulado.id, alunoMatricula);
  if (existente) {
    return res.status(409).json({ ok: false, msg: "Esta prova já foi corrigida/enviada para este aluno." });
  }

  const questoes = await db.prepare(`
    SELECT sq.ordem, q.id, q.correta
    FROM simulado_questoes sq
    JOIN questoes q ON q.id = sq.questao_id
    WHERE sq.simulado_id = ?
    ORDER BY sq.ordem ASC
  `).all(simulado.id);
  if (!questoes.length) {
    return res.status(400).json({ ok: false, msg: "A avaliação não possui questões." });
  }

  const faltando = questoes.find((q) => {
    const marcada = String(answers[String(q.ordem)] || "").trim().toUpperCase();
    return !["A", "B", "C", "D", "E"].includes(marcada);
  });
  if (faltando) {
    return res.status(400).json({ ok: false, msg: `Resposta inválida ou ausente na questão ${faltando.ordem}.` });
  }

  const agora = nowSql();
  const terminaEm = agora;
  const ordemJson = JSON.stringify(questoes.map((q) => q.id));
  const tentativaInfo = await insertTentativa(simulado.id, alunoMatricula, terminaEm, ordemJson, agora);
  const tentativaId = Number(tentativaInfo?.id || 0);
  if (!tentativaId) {
    return res.status(500).json({ ok: false, msg: "Não foi possível registrar a correção." });
  }

  for (const q of questoes) {
    const marcada = String(answers[String(q.ordem)] || "").trim().toUpperCase();
    const correta = marcada === String(q.correta || "").trim().toUpperCase() ? 1 : 0;
    await db.prepare(`
      INSERT INTO tentativa_respostas (tentativa_id, questao_id, ordem, marcada, correta)
      VALUES (?, ?, ?, ?, ?)
    `).run(tentativaId, q.id, q.ordem, marcada, correta);
  }

  const fin = await finalizeTentativa(tentativaId, "envio");
  audit(req, "printed_test.grade", { simulado_id: simulado.id, aluno_matricula: alunoMatricula, tentativa_id: tentativaId });
  return res.json({
    ok: true,
    tentativa: fin.tentativa,
    aluno: { matricula: aluno.matricula, nome: aluno.nome, serie: aluno.serie },
  });
});

// Acertos por disciplina (resultado do aluno)
app.get('/api/aluno/tentativas/:id/disciplinas', requireLogin, async (req, res) => {
  try {
    if (req.session.user.perfil !== 'aluno') {
      return res.status(403).json({ ok: false, msg: 'Sem permissão' });
    }

    const tentativaId = Number(req.params.id);
    const matricula = req.session.user.matricula;
    const t = await db.prepare(
      `SELECT id FROM tentativas WHERE id = ? AND ${tentativasAlunoCol()} = ?`
    ).get(tentativaId, matricula);

    if (!t) return res.status(404).json({ ok: false, msg: 'Tentativa não encontrada.' });

    const rows = await db.prepare(`
      SELECT
        COALESCE(d.nome, 'Sem disciplina') AS disciplina,
        SUM(tr.correta) AS acertos,
        COUNT(tr.questao_id) AS total
      FROM tentativa_respostas tr
      JOIN questoes q ON q.id = tr.questao_id
      LEFT JOIN disciplinas d ON d.id = q.disciplina_id
      WHERE tr.tentativa_id = ?
      GROUP BY COALESCE(d.nome, 'Sem disciplina')
      ORDER BY disciplina
    `).all(tentativaId);

    return res.json({ ok: true, rows: rows || [] });
  } catch (e) {
    console.error('Erro acertos por disciplina:', e);
    return res.status(500).json({ ok: false, msg: 'Erro ao carregar acertos por disciplina.' });
  }
});

app.get('/api/aluno/tentativas/:id/revisao', requireLogin, async (req, res) => {
  try {
    if (req.session.user.perfil !== 'aluno') {
      return res.status(403).json({ ok: false, msg: 'Sem permissão' });
    }

    const tentativaId = Number(req.params.id);
    const matricula = req.session.user.matricula;

    const tentativa = await db.prepare(`
      SELECT
        t.*,
        s.titulo,
        s.unidade,
        s.curso,
        s.turma,
        s.inicio_em AS simulado_inicio_em,
        s.fim_em AS simulado_fim_em,
        s.valor_total,
        s.num_questoes
      FROM tentativas t
      JOIN simulados s ON s.id = t.simulado_id
      WHERE t.id = ? AND t.${tentativasAlunoCol()} = ?
    `).get(tentativaId, matricula);

    if (!tentativa) {
      return res.status(404).json({ ok: false, msg: 'Tentativa não encontrada.' });
    }

    if (tentativa.status === 'em_andamento') {
      return res.status(400).json({ ok: false, msg: 'A avaliação ainda está em andamento.' });
    }

    const realizadoEm = tentativa.finalizado_em || tentativa.iniciado_em;
    const liberadoEmDate = addDaysSql(realizadoEm, 10);
    const liberadoEm = toSqlDateTime(liberadoEmDate);
    if (!liberadoEmDate) {
      return res.status(400).json({ ok: false, msg: 'Data da tentativa inválida.' });
    }

    if (new Date() < liberadoEmDate) {
      return res.status(403).json({
        ok: false,
        msg: `A revisão desta avaliação será liberada em ${liberadoEm}.`,
        revisao_liberada_em: liberadoEm,
      });
    }

    const ordem = JSON.parse(tentativa.ordem_json || '[]');
    const questoesOrdenadas = [];
    for (let index = 0; index < ordem.length; index += 1) {
      const questaoId = Number(ordem[index]);
      const q = await db.prepare(`
        SELECT
          q.id,
          q.enunciado,
          q.alternativa_a,
          q.alternativa_b,
          q.alternativa_c,
          q.alternativa_d,
          q.alternativa_e,
          q.correta,
          q.imagem_url,
          q.materia,
          d.nome AS disciplina_nome,
          tr.marcada,
          tr.correta AS acertou
        FROM questoes q
        LEFT JOIN disciplinas d ON d.id = q.disciplina_id
        LEFT JOIN tentativa_respostas tr
          ON tr.questao_id = q.id
         AND tr.tentativa_id = ?
        WHERE q.id = ?
      `).get(tentativaId, questaoId);

      if (q) {
        questoesOrdenadas.push({
          ...q,
          ordem: index + 1,
        });
      }
    }

    return res.json({
      ok: true,
      tentativa: {
        id: tentativa.id,
        simulado_id: tentativa.simulado_id,
        status: tentativa.status,
        titulo: tentativa.titulo,
        unidade: tentativa.unidade,
        curso: tentativa.curso,
        turma: tentativa.turma,
        simulado_inicio_em: tentativa.simulado_inicio_em,
        simulado_fim_em: tentativa.simulado_fim_em,
        realizado_em: realizadoEm,
        revisao_liberada_em: liberadoEm,
        acertos: Number(tentativa.acertos || 0),
        nota: Number(tentativa.nota || 0),
        valor_total: Number(tentativa.valor_total || 0),
        total: Number(tentativa.num_questoes || questoesOrdenadas.length || 0),
      },
      questoes: questoesOrdenadas,
    });
  } catch (e) {
    console.error('Erro /api/aluno/tentativas/:id/revisao:', e);
    return res.status(500).json({ ok: false, msg: 'Erro ao carregar revisão da avaliação.' });
  }
});

// ==============================
// ALUNO — RESULTADOS (histórico)
// ==============================
// Lista todas as tentativas finalizadas do aluno no ano atual.
// Campos: simulado, unidade, data realizada, acertos e nota.
app.get('/api/aluno/resultados', requireLogin, async (req, res) => {
  try {
    if (req.session.user.perfil !== 'aluno') {
      return res.status(403).json({ ok: false, msg: 'Acesso negado.' });
    }

    const matricula = req.session.user.matricula;

    const sql = `
      SELECT
        t.id,
        s.titulo,
        s.unidade,
        COALESCE(t.finalizado_em, t.iniciado_em) as realizado_em,
        COALESCE(t.acertos, 0) as acertos,
        COALESCE(s.num_questoes, 0) as total,
        COALESCE(t.nota, 0) as nota
      FROM tentativas t
      JOIN simulados s ON s.id = t.simulado_id
      WHERE t.${tentativasAlunoCol()} = ?
        AND t.status <> 'em_andamento'
      ORDER BY realizado_em DESC
    `;

    const rows = await db.prepare(sql).all(matricula);
    const out = (rows || []).map((row) => {
      const revisaoLiberadaEm = toSqlDateTime(addDaysSql(row.realizado_em, 10));
      const liberado = revisaoLiberadaEm ? (new Date() >= parseSqlDate(revisaoLiberadaEm)) : false;
      return {
        ...row,
        revisao_liberada: liberado,
        revisao_liberada_em: revisaoLiberadaEm,
      };
    });
    return res.json({ ok: true, rows: out });
  } catch (e) {
    console.error('Erro /api/aluno/resultados:', e);
    return res.status(500).json({ ok: false, msg: 'Erro ao carregar resultados.' });
  }
});

// ==============================
// RELATÓRIOS (ADMIN / PROFESSOR)
// ==============================


app.get("/api/admin/relatorios/unidades", requireLogin, requireAdminOrProfessor, async (req, res) => {
  try {
    const ano = Number(req.query.ano || anoSistema(req));
    const rows = await db.prepare(`SELECT DISTINCT unidade FROM simulados WHERE ano = ? ORDER BY unidade`).all(ano);
    res.json({ ok: true, unidades: (rows || []).map(r => r.unidade).filter(Boolean) });
  } catch (e) {
    console.error("Erro unidades:", e);
    res.status(500).json({ ok: false, msg: "Erro ao buscar unidades." });
  }
});



app.get("/api/admin/relatorios/turmas", requireLogin, requireAdminOrProfessor, async (req, res) => {
  try {
    const ano = Number(req.query.ano || anoSistema(req));
    const unidade = String(req.query.unidade || "").trim();
    if (!unidade) return res.status(400).json({ ok: false, msg: "Informe a unidade." });

    const rows = await db.prepare(
      `SELECT DISTINCT turma FROM simulados WHERE ano = ? AND unidade = ? ORDER BY turma`
    ).all(ano, unidade);

    res.json({ ok: true, turmas: (rows || []).map(r => r.turma).filter(Boolean) });
  } catch (e) {
    console.error("Erro turmas:", e);
    res.status(500).json({ ok: false, msg: "Erro ao buscar turmas." });
  }
});



app.get("/api/admin/relatorios/simulados", requireLogin, requireAdminOrProfessor, async (req, res) => {
  try {
    const ano = Number(req.query.ano || anoSistema(req));
    const unidade = String(req.query.unidade || "").trim();
    const turma = String(req.query.turma || "").trim();

    if (!unidade) return res.status(400).json({ ok: false, msg: "Informe a unidade." });
    if (!turma) return res.status(400).json({ ok: false, msg: "Informe a turma." });

    const rows = await db.prepare(`
      SELECT id, titulo, inicio_em, fim_em, num_questoes, valor_total
      FROM simulados
      WHERE ano = ? AND unidade = ? AND turma = ?
      ORDER BY inicio_em DESC, id DESC
    `).all(ano, unidade, turma);

    res.json({ ok: true, simulados: rows || [] });
  } catch (e) {
    console.error("Erro simulados:", e);
    res.status(500).json({ ok: false, msg: "Erro ao buscar avaliações." });
  }
});



app.get("/api/admin/relatorios/simulado/:id", requireLogin, requireAdminOrProfessor, async (req, res) => {
  try {
    if (req.user.perfil !== "admin" && req.user.perfil !== "professor") {
      return res.status(403).json({ ok: false, msg: "Acesso negado." });
    }

    const simuladoId = Number(req.params.id || 0);
    if (!simuladoId) return res.status(400).json({ ok: false, msg: "avaliação inválida." });

    const sim = await db.prepare("SELECT * FROM simulados WHERE id = ?").get(simuladoId);
    if (!sim) return res.status(404).json({ ok: false, msg: "avaliação não encontrada." });

    const ano = Number(sim.ano || anoSistema(req));
    const turma = String(sim.turma || "").trim();

    // Lista TODOS os alunos da turma, e cruza com tentativas do simulado.
    const alunos = await db.prepare(`
      SELECT matricula, nome
      FROM aluno_ano
      WHERE ano = ? AND serie = ?
      ORDER BY LOWER(nome)
    `).all(ano, turma);

    // Monta o SELECT dinamicamente para evitar erro "no such column".
    const tentativasSql = `
      SELECT id, aluno_matricula, status, acertos, nota, iniciado_em, finalizado_em
      FROM tentativas
      WHERE simulado_id = ?
    `;
    const tentativas = await db.prepare(tentativasSql).all(simuladoId);

    const isEnviado = (x) => String(x?.status || "") === "enviado";
    const dtKey = (x) => String(x?.finalizado_em || x?.iniciado_em || "");

    // Mapa: matricula -> tentativa "melhor" (prioriza ENVIADA e mais recente)
    const mapT = new Map();
    for (const t of tentativas) {
      const key = String(t.aluno_matricula);
      const atual = mapT.get(key);
      if (!atual) { mapT.set(key, t); continue; }

      if (isEnviado(t) && !isEnviado(atual)) { mapT.set(key, t); continue; }
      if (!isEnviado(t) && isEnviado(atual)) continue;

      if (dtKey(t) > dtKey(atual)) { mapT.set(key, t); continue; }
      if (dtKey(t) === dtKey(atual) && Number(t.id) > Number(atual.id)) {
        mapT.set(key, t);
      }
    }

    const rows = alunos.map((a) => {
      const t = mapT.get(String(a.matricula));
      const realizou = !!t && isEnviado(t);
      const dataRealizada = t ? (t.finalizado_em || t.iniciado_em || null) : null;
      let tempoGastoMin = null;
      if (t?.iniciado_em && t?.finalizado_em) {
        const ini = new Date(t.iniciado_em);
        const fim = new Date(t.finalizado_em);
        if (!Number.isNaN(ini.getTime()) && !Number.isNaN(fim.getTime())) {
          const diffMs = Math.max(0, fim - ini);
          tempoGastoMin = Math.round(diffMs / 60000);
        }
      }

      return {
        nome: a.nome,
        matricula: a.matricula,
        data_realizada: realizou ? dataRealizada : null,
        acertos: realizou ? Number(t.acertos || 0) : null,
        nota: realizou ? Number(t.nota || 0) : null,
        tempo_gasto_min: realizou ? tempoGastoMin : null,
        status: realizou ? "Realizou" : "Não realizou",
      };
    });

    const realizaram = rows.filter(r => r.status === "Realizou").length;

    res.json({
      ok: true,
      simulado: {
        id: sim.id,
        titulo: sim.titulo,
        unidade: sim.unidade,
        turma: sim.turma,
        curso: sim.curso,
        inicio_em: sim.inicio_em,
        fim_em: sim.fim_em,
        num_questoes: sim.num_questoes,
        valor_total: sim.valor_total,
        duracao_min: sim.duracao_min
      },
      resumo: {
        total_alunos: rows.length,
        realizaram,
        nao_realizaram: rows.length - realizaram
      },
      rows
    });
  } catch (e) {
    console.error("Relatório avaliação (admin/prof) erro:", e);
    res.status(500).json({ ok: false, msg: "Erro interno (relatório do simulado)." });
  }
});


app.get("/api/admin/relatorios/comparativo-series", requireLogin, requireAdminOrProfessor, async (req, res) => {
  try {
    if (req.user.perfil !== "admin" && req.user.perfil !== "professor") {
      return res.status(403).json({ ok: false, msg: "Acesso negado." });
    }
  
    const ano = Number(req.query.ano || anoSistema(req));
    const serie = String(req.query.serie || "").trim();
    const unidade = String(req.query.unidade || "").trim();
    let where = "";
    const params = [ano, ano];
    if (serie) {
      where += ` AND a.serie = ? `;
      params.push(serie);
    }
    if (unidade) {
      where += ` AND s.unidade = ? `;
      params.push(unidade);
    }

    const rows = await db.prepare(`
      SELECT
        a.serie AS turma,
        ROUND(AVG(t.nota)::numeric, 2) AS media,
        COUNT(t.id) AS tentativas_enviadas
      FROM tentativas t
      JOIN aluno_ano a
        ON a.matricula = t.${tentativasAlunoCol()}
       AND a.ano = ?
      JOIN simulados s
        ON s.id = t.simulado_id
       AND s.ano = ?
      WHERE t.status = 'enviado'
      ${where}
      GROUP BY a.serie
      ORDER BY a.serie
    `).all(...params);

    res.json({ ok: true, rows });
  } catch (e) {
    console.error("Comparativo por série erro:", e);
    res.status(500).json({ ok: false, msg: "Erro interno (comparativo por série)." });
  }
});

// Desempenho por disciplina por aluno (admin/professor)
app.get("/api/admin/relatorios/desempenho-disciplina-alunos", requireLogin, requireAdminOrProfessor, async (req, res) => {
  try {
    const ano = Number(req.query.ano || anoSistema(req));
    const unidade = String(req.query.unidade || "").trim();
    const turma = String(req.query.turma || "").trim();
    const disciplinaId = String(req.query.disciplina_id || "").trim();

    if (!unidade || !turma || !disciplinaId) {
      return res.status(400).json({ ok: false, msg: "Informe unidade, turma e disciplina." });
    }

    const alunoCol = tentativasAlunoCol();

    const rows = await db.prepare(`
      SELECT
        a.nome AS aluno,
        SUM(tr.correta) AS acertos,
        COUNT(tr.questao_id) AS total,
        ROUND(
          (
            CASE WHEN COUNT(tr.questao_id) > 0
              THEN (SUM(tr.correta) * 100.0 / COUNT(tr.questao_id))
              ELSE 0
            END
          )::numeric, 2
        ) AS aproveitamento
      FROM tentativas t
      JOIN simulados s ON s.id = t.simulado_id
      JOIN tentativa_respostas tr ON tr.tentativa_id = t.id
      JOIN questoes q ON q.id = tr.questao_id
      LEFT JOIN aluno_ano a ON a.matricula = t.${alunoCol} AND a.ano = ?
      WHERE t.status = 'enviado'
        AND s.ano = ?
        AND s.unidade = ?
        AND s.turma = ?
        AND q.disciplina_id = ?
      GROUP BY a.matricula, a.nome
      ORDER BY aproveitamento DESC, aluno ASC
    `).all(ano, ano, unidade, turma, Number(disciplinaId));

    res.json({ ok: true, rows: rows || [] });
  } catch (e) {
    console.error("Desempenho disciplina alunos erro:", e);
    res.status(500).json({ ok: false, msg: "Erro interno (desempenho por disciplina)." });
  }
});

app.get("/api/admin/relatorios/ranking", requireLogin, requireAdminOrProfessor, async (req, res) => {
  try {
    const ano = Number(req.query.ano || anoSistema(req));
    const serie = String(req.query.serie || "").trim();
    const unidade = String(req.query.unidade || "").trim();

    const alunoCol = tentativasAlunoCol();
    const params = [ano, ano];
    let where = "WHERE t.status = 'enviado'";
    if (serie) {
      where += " AND a.serie = ?";
      params.push(serie);
    }
    if (unidade) {
      where += " AND s.unidade = ?";
      params.push(unidade);
    }

    const rows = await db.prepare(`
      SELECT
        a.nome AS nome,
        a.serie AS turma,
        MAX(s.curso) AS curso,
        ROUND(AVG(t.nota)::numeric, 2) AS media,
        COUNT(t.id) AS tentativas
      FROM tentativas t
      JOIN aluno_ano a
        ON a.matricula = t.${alunoCol}
       AND a.ano = ?
      JOIN simulados s
        ON s.id = t.simulado_id
       AND s.ano = ?
      ${where}
      GROUP BY a.matricula, a.nome, a.serie
      ORDER BY media DESC, a.nome ASC
      LIMIT 10
    `).all(...params);

    res.json({ ok: true, rows: rows || [] });
  } catch (e) {
    console.error("Ranking (admin/prof) erro:", e);
    res.status(500).json({ ok: false, msg: "Erro interno (ranking)." });
  }
});

// ==============================
// LIBERACOES (ADMIN / PROFESSOR)
// ==============================
app.get("/api/admin/liberacoes", requireLogin, requireAdminOrProfessor, async (req, res) => {
  try {
    const rows = await db.prepare(`
      SELECT
        t.id,
        t.simulado_id,
        t.aluno_matricula,
        t.bloqueado_motivo,
        t.bloqueado_em,
        s.titulo,
        s.unidade,
        s.turma,
        u.nome AS aluno_nome
      FROM tentativas t
      JOIN simulados s ON s.id = t.simulado_id
      LEFT JOIN users u ON u.matricula = t.aluno_matricula
      WHERE t.bloqueado = 1 AND t.liberado_em IS NULL
      ORDER BY t.bloqueado_em DESC
    `).all();

    return res.json({ ok: true, rows: rows || [] });
  } catch (e) {
    console.error("Erro liberacoes:", e);
    return res.status(500).json({ ok: false, msg: "Erro ao carregar liberações." });
  }
});

app.post("/api/admin/liberacoes/:id/liberar", requireLogin, requireAdminOrProfessor, async (req, res) => {
  try {
    const id = Number(req.params.id || 0);
    if (!id) return res.status(400).json({ ok: false, msg: "Registro inválido." });

    const row = await db.prepare(`
      SELECT simulado_id, aluno_matricula
      FROM tentativas
      WHERE id = ? AND bloqueado = 1 AND liberado_em IS NULL
    `).get(id);

    if (!row) return res.status(404).json({ ok: false, msg: "Registro não encontrado ou já liberado." });

    await db.prepare(`
      UPDATE tentativas
      SET bloqueado = 0, liberado_em = NOW(), liberado_por = ?
      WHERE simulado_id = ? AND aluno_matricula = ? AND bloqueado = 1 AND liberado_em IS NULL
    `).run(req.session.user.matricula, row.simulado_id, row.aluno_matricula);

    return res.json({ ok: true });
  } catch (e) {
    console.error("Erro liberar:", e);
    return res.status(500).json({ ok: false, msg: "Erro ao liberar aluno." });
  }
});

async function start() {
  if (!process.env.SESSION_SECRET) {
    if (NODE_ENV === "production") {
      console.error("SESSION_SECRET é obrigatório em produção.");
      process.exit(1);
    }
    console.warn("Aviso: SESSION_SECRET não definido. Use uma chave forte no .env.");
  }

  await db.init();
  await seed();

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Servidor rodando em:`)
    console.log(`➡ Local:   http://localhost:${PORT}`)
    console.log(`➡ Externo: http://177.155.144.130:${PORT}`)
  });
}

start().catch((err) => {
  console.error("Falha ao iniciar o servidor:", err);
  process.exit(1);
});

// Backup automático (opcional)
function scheduleBackup() {
  const enabled = String(process.env.BACKUP_ENABLED || "") === "1";
  if (!enabled) return;

  const hour = Number(process.env.BACKUP_HOUR || 2);
  const minute = Number(process.env.BACKUP_MINUTE || 0);
  const runOnStart = String(process.env.BACKUP_ON_START || "") === "1";

  const runBackup = () => {
    const scriptPath = path.join(__dirname, "scripts", "backup-db.js");
    const child = spawn(process.execPath, [scriptPath], {
      stdio: "inherit",
      env: process.env,
    });
    child.on("exit", (code) => {
      if (code !== 0) {
        console.error(`Backup automático falhou (code=${code}).`);
      }
    });
  };

  if (runOnStart) {
    const startupDelay = Math.max(0, Number(process.env.BACKUP_START_DELAY_MS || 120000));
    setTimeout(runBackup, startupDelay);
  }

  const now = new Date();
  const next = new Date(now);
  next.setHours(hour, minute, 0, 0);
  if (next <= now) next.setDate(next.getDate() + 1);

  const delay = next.getTime() - now.getTime();
  setTimeout(() => {
    runBackup();
    setInterval(runBackup, 24 * 60 * 60 * 1000);
  }, delay);
}

scheduleBackup();




