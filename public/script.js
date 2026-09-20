// =========================
// AvaliaCEEP (Node + Postgres)
// =========================
// Front-end consumindo API + sessão (cookie via express-session).
// Objetivo: manter simples, com o mesmo padrão visual e comportamento que já funcionava.

// ---------- Utilidades ----------
function $(id) {
  return document.getElementById(id);
}

function paginaAtual() {
  const p = window.location.pathname.split("/").pop();
  return p || "index.html";
}

const LOGIN_PAGE = "login.html";
const PUBLIC_HOME = "index.html";
const ANO_KEY = "avalia_ano";

function setAppModeClass() {
  const isNative = !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform());
  const isCapProtocol = window.location.protocol === "capacitor:" || window.location.protocol === "ionic:";
  const isCapUA = /capacitor|cordova|wv/i.test(navigator.userAgent || "");
  const isSmallViewport = window.matchMedia && window.matchMedia("(max-width: 1024px)").matches;
  if (isNative || isCapProtocol || isCapUA || (document.body.classList.contains("app") && isSmallViewport)) {
    document.body.classList.add("is-app");
  }
}
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", setAppModeClass);
} else {
  setAppModeClass();
}

function getAnoSelecionado() {
  return Number(sessionStorage.getItem(ANO_KEY)) || new Date().getFullYear();
}

function setAnoSelecionado(ano) {
  const val = Number(ano) || new Date().getFullYear();
  sessionStorage.setItem(ANO_KEY, String(val));
  return val;
}

function anoAtual() {
  return getAnoSelecionado();
}

// Evita XSS ao renderizar texto vindo do banco
function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function hasValidImageUrl(value) {
  return !!normalizeImageUrl(value, { allowObjectUrl: true });
}

function normalizeImageUrl(value, { allowObjectUrl = false } = {}) {
  const raw = String(value ?? "").trim();
  if (!raw) return "";

  const lowered = raw.toLowerCase();
  if (lowered === "null" || lowered === "undefined") return "";
  if (lowered.startsWith("blob:") || lowered.startsWith("data:")) {
    return allowObjectUrl ? raw : "";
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
      return withoutDotPrefix;
    } catch (_) {
      return "";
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

  return "";
}

function formatQuestionText(str) {
  const normalized = String(str ?? "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/\s+((?:[IVXLCDM]{1,6})\.)\s+/g, "\n$1 ");

  return normalized
    .split("\n")
    .map((line) => escapeHtml(line.trim()))
    .join("<br>");
}

function fmtDataBr(dataStr){
  if (!dataStr) return "-";
  const s = String(dataStr).slice(0,10);
  if (s.length !== 10 || s.indexOf("-") === -1) return s;
  return `${s.slice(8,10)}/${s.slice(5,7)}/${s.slice(0,4)}`;
}

function fmtDataHoraBr(dtStr){
  if (!dtStr) return "-";
  const s = String(dtStr).replace("T"," ");
  const [d, t] = s.split(" ");
  if (!d) return "-";
  const data = fmtDataBr(d);
  const hora = (t || "").slice(0,5);
  return hora ? `${data} ${hora}` : data;
}

function iconSvg(name) {
  switch (name) {
    case "view":
      return `<svg viewBox="0 0 24 24"><path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6Z" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
    case "edit":
      return `<svg viewBox="0 0 24 24"><path d="M4 20h4l10-10-4-4L4 16v4Z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M14 6l4 4" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
    case "trash":
      return `<svg viewBox="0 0 24 24"><path d="M3 6h18" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 6V4h8v2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6 6l1 14h10l1-14" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
    case "reset":
      return `<svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 4v6h6" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
    case "check":
      return `<svg viewBox="0 0 24 24"><path d="M5 13l4 4 10-10" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
    case "close":
      return `<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6l-12 12" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
    case "copy":
      return `<svg viewBox="0 0 24 24"><path d="M9 9h10v10H9z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M5 5h10v10H5z" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
    case "open":
      return `<svg viewBox="0 0 24 24"><path d="M5 12h14" fill="none" stroke="currentColor" stroke-width="2"/><path d="M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
    case "print":
      return `<svg viewBox="0 0 24 24"><path d="M7 8V4h10v4" fill="none" stroke="currentColor" stroke-width="2"/><rect x="5" y="9" width="14" height="7" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 14h8v6H8z" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
    case "add":
      return `<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
    case "home":
      return `<svg viewBox="0 0 24 24"><path d="M3 11l9-7 9 7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M5 10v10h14V10" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
    case "users":
      return `<svg viewBox="0 0 24 24"><path d="M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0Z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 20a6 6 0 0 1 12 0" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
    case "requests":
      return `<svg viewBox="0 0 24 24"><path d="M6 4h12v16H6z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 8h8M8 12h6" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
    case "evaluations":
      return `<svg viewBox="0 0 24 24"><path d="M7 4h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9 8h6M9 12h6M9 16h4" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
    case "results":
      return `<svg viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
    case "charts":
      return `<svg viewBox="0 0 24 24"><path d="M4 20V10M10 20V6M16 20v-4M22 20H2" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
    case "chat":
      return `<svg viewBox="0 0 24 24"><path d="M5 6h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-4 3v-3H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
    case "releases":
      return `<svg viewBox="0 0 24 24"><path d="M7 8h10M7 12h10M7 16h6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M5 4h14v16H5z" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
    case "profile":
      return `<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 20c2-4 14-4 16 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
    case "students":
      return `<svg viewBox="0 0 24 24"><path d="M12 4 3 8l9 4 9-4-9-4Z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M7 12v5a5 5 0 0 0 10 0v-5" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;
    default:
      return "";
  }
}

function actionBtn({ label, icon, cls = "", onclick, attrs = "", showText = true }) {
  const on = onclick ? `onclick="${onclick}"` : "";
  return `
    <button class="btn-sm btn-icon ${cls}" ${on} ${attrs} aria-label="${label}" title="${label}">
      <span class="btn-ico">${iconSvg(icon)}</span>
      ${showText ? `<span class="btn-text">${label}</span>` : ""}
    </button>
  `;
}

function navLink(label, href, icon) {
  return `
    <a href="${href}">
      <span class="nav-link-icon" aria-hidden="true">${iconSvg(icon)}</span>
      <span>${label}</span>
    </a>
  `;
}

function renderActionLegend(items, root, anchorSelector, position = "after") {
  const container = root || document.querySelector(".panel-body") || document.querySelector("main");
  if (!container || !Array.isArray(items) || !items.length) return;
  let legend = container.querySelector(".action-legend");
  if (!legend) {
    legend = document.createElement("div");
    legend.className = "action-legend";
    if (anchorSelector) {
      const anchor = container.querySelector(anchorSelector);
      if (anchor && anchor.parentNode) {
        if (position === "before") {
          anchor.parentNode.insertBefore(legend, anchor);
        } else {
          anchor.parentNode.insertBefore(legend, anchor.nextSibling);
        }
      } else {
        container.insertBefore(legend, container.firstChild);
      }
    } else {
      container.insertBefore(legend, container.firstChild);
    }
  }
  legend.innerHTML = items.map(item => `
    <span class="legend-item">
      <span class="legend-ico">${iconSvg(item.icon)}</span>
      <span>${item.label}</span>
    </span>
  `).join("");
}

// Tabelas responsivas: adiciona data-label nos td com base no thead
function enableMobileTables() {
  const tables = Array.from(document.querySelectorAll("table"));
  if (!tables.length) return;

  function applyLabels(table) {
    const headers = Array.from(table.querySelectorAll("thead th")).map(h => h.textContent.trim());
    if (!headers.length) return;
    const rows = table.querySelectorAll("tbody tr");
    rows.forEach(tr => {
      const cells = Array.from(tr.children);
      cells.forEach((td, i) => {
        if (!td.getAttribute("data-label") && headers[i]) {
          td.setAttribute("data-label", headers[i]);
        }
      });
    });
    table.classList.add("table-mobile");
  }

  tables.forEach(applyLabels);

  const observer = new MutationObserver((mutations) => {
    const toUpdate = new Set();
    mutations.forEach(m => {
      const t = m.target && m.target.closest ? m.target.closest("table") : null;
      if (t) toUpdate.add(t);
    });
    toUpdate.forEach(applyLabels);
  });

  tables.forEach(t => {
    const tb = t.querySelector("tbody");
    if (tb) observer.observe(tb, { childList: true, subtree: true });
  });

  window.addEventListener("resize", () => {
    if (window.innerWidth <= 720) tables.forEach(applyLabels);
  });
}

// Wrapper de API (JSON) com tratamento padrão
async function api(path, { method = "GET", body, headers } = {}) {
  const opts = {
    method,
    headers: { ...(headers || {}) },
    credentials: "same-origin",
  };

  if (body !== undefined) {
    opts.headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(body);
  }

  const res = await fetch(path, opts);
  let data = null;
  try {
    data = await res.json();
  } catch (_) {
    // algumas rotas podem não retornar JSON (não deveria), mas evitamos quebrar
  }

  if (!res.ok) {
    const msg = (data && (data.msg || data.error)) ? (data.msg || data.error) : `Erro (${res.status})`;
    const err = new Error(msg);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

// ---------- Sessão (cache local para UI; sessão real é no servidor) ----------
const SESS_KEY = "avalia_sess"; // sessionStorage
const PERFIL_OK_KEY = "avalia_perfil_ok";

function applyPerfilClasses(perfil) {
  document.body.classList.toggle("is-aluno", perfil === "aluno");
  document.body.classList.toggle("is-professor", perfil === "professor");
  document.body.classList.toggle("is-admin", perfil === "admin");
}

function startPing() {
  if (window._avaliaPingTimer) return;
  window._avaliaPingTimer = setInterval(() => {
    api("/api/ping", { method: "POST" }).catch(() => {});
  }, 60000);
}

function getPerfilOk() {
  return sessionStorage.getItem(PERFIL_OK_KEY) === "1";
}
function setPerfilOk(val) {
  if (val) sessionStorage.setItem(PERFIL_OK_KEY, "1");
  else sessionStorage.removeItem(PERFIL_OK_KEY);
}
function getSessaoCache() {
  try {
    return JSON.parse(sessionStorage.getItem(SESS_KEY) || "null");
  } catch (_) {
    return null;
  }
}
function setSessaoCache(obj) {
  sessionStorage.setItem(SESS_KEY, JSON.stringify(obj));
}
function clearSessaoCache() {
  sessionStorage.removeItem(SESS_KEY);
  sessionStorage.removeItem(PERFIL_OK_KEY);
}


// Busca sessão real no servidor e atualiza cache
  async function ensureSession({ redirect = true } = {}) {
    const me = await api("/api/me");
    if (!me.logged) {
    const p = paginaAtual();
    if (redirect && p !== PUBLIC_HOME && p !== LOGIN_PAGE) {
      window.location.href = LOGIN_PAGE;
    }
    return null;
  }

  // Guarda no cache para renderizar header/fluxo rápido
  const cached = getSessaoCache() || {};
  const anoSel = Number(me.ano || getAnoSelecionado() || new Date().getFullYear());
  setAnoSelecionado(anoSel);
  const novo = {
    matricula: me.user?.matricula,
    nome: me.user?.nome,
    perfil: me.user?.perfil,
    ano: anoSel,
    // primeiroAcesso pode vir do /api/me (recomendado). Se não vier, mantém o que já tinha no cache.
    primeiroAcesso: (me.primeiroAcesso !== undefined) ? !!me.primeiroAcesso : !!cached.primeiroAcesso,
    primeiroAcessoTipo: (me.primeiroAcessoTipo !== undefined)
      ? Number(me.primeiroAcessoTipo || 0)
      : Number(cached.primeiroAcessoTipo || 0),
  };
  setSessaoCache(novo);
  applyPerfilClasses(novo.perfil);
  startPing();
  return novo;
}

function getSessao() {
  return getSessaoCache();
}

function isAdmin() {
  const s = getSessao();
  return s?.perfil === "admin";
}

function isProfessor() {
  const s = getSessao();
  return s?.perfil === "professor";
}

function precisaTrocarSenha(sess) {
  return Number(sess?.primeiroAcessoTipo || 0) > 0;
}

// ---------- Header ----------
function renderHeader(perfil) {
  const header = $("header");
  if (!header) return;

  const s = getSessao() || {};
  const ano = String(anoAtual());

  // "AvaliaCEEP" sempre leva ao menu inicial
  const homeLink = "dashboard.html";

  const isApp = document.body.classList.contains("is-app");
  const desktopLink = (label, href) => `<a href="${href}">${label}</a>`;
  let links = "";
  if (perfil === "admin") {
    links = isApp ? `
      ${navLink("Início", homeLink, "home")}
      ${navLink("Questões", "questoes.html", "evaluations")}
      ${navLink("Usuários", "usuarios-tipos.html", "users")}
      <a href="solicitacoes-senha.html" class="nav-link-badge">
        <span class="nav-link-icon" aria-hidden="true">${iconSvg("requests")}</span>
        <span>Solicitações</span>
        <span class="nav-badge" id="solicitacoesNavCount" style="display:none;">0</span>
      </a>
      <a href="chat-professores.html" class="nav-link-badge">
        <span class="nav-link-icon" aria-hidden="true">${iconSvg("chat")}</span>
        <span>Chat</span>
        <span class="nav-badge" id="chatNavCount" style="display:none;">0</span>
      </a>
      ${navLink("Avaliações", "simulados-criar.html", "evaluations")}
      ${navLink("Resultados", "resultados.html", "results")}
      ${navLink("Gráficos", "graficos.html", "charts")}
      <a href="liberacoes.html" class="nav-link-badge">
        <span class="nav-link-icon" aria-hidden="true">${iconSvg("releases")}</span>
        <span>Liberações</span>
        <span class="nav-badge" id="liberacoesNavCount" style="display:none;">0</span>
      </a>
    ` : `
      ${desktopLink("Início", homeLink)}
      ${desktopLink("Questões", "questoes.html")}
      ${desktopLink("Usuários", "usuarios-tipos.html")}
      <a href="solicitacoes-senha.html" class="nav-link-badge">Solicitações
        <span class="nav-badge" id="solicitacoesNavCount" style="display:none;">0</span>
      </a>
        <a href="chat-professores.html" class="nav-link-badge">Chat
          <span class="nav-badge" id="chatNavCount" style="display:none;">0</span>
        </a>
        ${desktopLink("Correção impressa", "correcao-impressa.html")}
        ${desktopLink("Avaliações", "simulados-criar.html")}
      ${desktopLink("Resultados", "resultados.html")}
      ${desktopLink("Gráficos", "graficos.html")}
      <a href="liberacoes.html" class="nav-link-badge">Liberações
        <span class="nav-badge" id="liberacoesNavCount" style="display:none;">0</span>
      </a>
      ${desktopLink("Perfil", "perfil.html")}
    `;
  } else if (perfil === "professor") {
    links = isApp ? `
      ${navLink("Início", homeLink, "home")}
      ${navLink("Questões", "questoes.html", "evaluations")}
        <a href="chat-professores.html" class="nav-link-badge">
          <span class="nav-link-icon" aria-hidden="true">${iconSvg("chat")}</span>
          <span>Chat</span>
          <span class="nav-badge" id="chatNavCount" style="display:none;">0</span>
        </a>
        ${navLink("Correção impressa", "correcao-impressa.html", "results")}
        ${navLink("Avaliações", "simulados-criar.html", "evaluations")}
      ${navLink("Resultados", "resultados.html", "results")}
      ${navLink("Gráficos", "graficos.html", "charts")}
      ${navLink("Alunos", "alunos.html", "students")}
      <a href="liberacoes.html" class="nav-link-badge">
        <span class="nav-link-icon" aria-hidden="true">${iconSvg("releases")}</span>
        <span>Liberações</span>
        <span class="nav-badge" id="liberacoesNavCount" style="display:none;">0</span>
      </a>
    ` : `
      ${desktopLink("Início", homeLink)}
      ${desktopLink("Questões", "questoes.html")}
        <a href="chat-professores.html" class="nav-link-badge">Chat
          <span class="nav-badge" id="chatNavCount" style="display:none;">0</span>
        </a>
        ${desktopLink("Correção impressa", "correcao-impressa.html")}
        ${desktopLink("Avaliações", "simulados-criar.html")}
      ${desktopLink("Resultados", "resultados.html")}
      ${desktopLink("Gráficos", "graficos.html")}
      ${desktopLink("Alunos", "alunos.html")}
      <a href="liberacoes.html" class="nav-link-badge">Liberações
        <span class="nav-badge" id="liberacoesNavCount" style="display:none;">0</span>
      </a>
      ${desktopLink("Perfil", "perfil.html")}
    `;
  } else {
    links = isApp ? `
      ${navLink("Início", homeLink, "home")}
      ${navLink("Avaliações", "simulados-aluno.html", "evaluations")}
      ${navLink("Resultados", "resultados.html", "results")}
    ` : `
      ${desktopLink("Início", homeLink)}
      ${desktopLink("Avaliações", "simulados-aluno.html")}
      ${desktopLink("Resultados", "resultados.html")}
      ${desktopLink("Perfil", "perfil.html")}
    `;
  }

  const logoutLink = `
    <a href="#" class="nav-logout" onclick="logout()">
      <span class="nav-logout-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <path d="M10 17l5-5-5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M4 12h10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
          <path d="M14 4h6v16h-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </span>
      Sair
    </a>
  `;

  header.innerHTML = `
    <div class="header-left">
      <a href="${homeLink}" class="brand-link">
        <img src="assets/logo-avaliar.svg" alt="Avaliar">
        <span class="brand-text">Avaliar</span>
      </a>
    </div>
    <div class="header-right">
      <button class="nav-logout-top" type="button" aria-label="Sair" onclick="logout()">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M10 17l5-5-5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M4 12h10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
          <path d="M14 4h6v16h-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </button>
      <button class="nav-toggle" type="button" aria-label="Abrir menu">
        <span></span><span></span><span></span>
      </button>
    </div>
    <div class="header-meta">
      Ano: <select id="anoSelectHeader" class="ano-select"></select>
    </div>
    <div class="nav-backdrop"></div>
    <nav>
      ${isApp ? `
      <div class="nav-sheet-header">
        <button class="nav-close" type="button" aria-label="Fechar menu">←</button>
      <div class="nav-sheet-title">Configurações e atividades</div>
      </div>
      <div class="nav-sheet-search">
        <input type="search" class="nav-search-input" placeholder="Pesquisar" aria-label="Pesquisar no menu" />
      </div>
      ` : ``}
      <div class="nav-body">
        <div class="nav-links">
          ${links}
        </div>
        <div class="nav-footer">
          ${logoutLink}
        </div>
      </div>
    </nav>
  `;
  const nav = header.querySelector("nav");
  const toggle = header.querySelector(".nav-toggle");
  const backdrop = header.querySelector(".nav-backdrop");
  const closeBtn = header.querySelector(".nav-close");
  const searchInput = header.querySelector(".nav-search-input");
  const closeNav = () => {
    nav?.classList.remove("open");
    backdrop?.classList.remove("open");
    toggle?.classList.remove("open");
  };
  toggle?.addEventListener("click", () => {
    const isOpen = nav?.classList.toggle("open");
    backdrop?.classList.toggle("open", !!isOpen);
    toggle?.classList.toggle("open", !!isOpen);
  });
  backdrop?.addEventListener("click", closeNav);
  closeBtn?.addEventListener("click", closeNav);
  header.querySelectorAll("nav a").forEach(link => {
    link.addEventListener("click", closeNav);
  });
  if (searchInput) {
    searchInput.addEventListener("input", () => {
      const term = searchInput.value.trim().toLowerCase();
      header.querySelectorAll("nav .nav-links a").forEach(a => {
        const text = (a.textContent || "").toLowerCase();
        a.style.display = !term || text.includes(term) ? "" : "none";
      });
    });
  }
    if (perfil === "admin" || perfil === "professor") {
      atualizarLiberacoesBadge();
      atualizarChatBadge();
    }
    if (perfil === "admin") {
      atualizarSolicitacoesBadge();
    }
    startBadgeRefresh(perfil);
    initAnoSelect(ano);
  }

  async function atualizarLiberacoesBadge() {
    try {
      const r = await api("/api/admin/liberacoes");
      const total = Number((r.rows || []).length);
      const elCard = document.getElementById("liberacoesCount");
      if (elCard) {
        elCard.textContent = String(total);
        elCard.style.display = total > 0 ? "inline-flex" : "none";
      }
      const elNav = document.getElementById("liberacoesNavCount");
      if (elNav) {
        elNav.textContent = String(total);
        elNav.style.display = total > 0 ? "inline-flex" : "none";
      }
    } catch (_) {
      const elCard = document.getElementById("liberacoesCount");
      if (elCard) elCard.style.display = "none";
      const elNav = document.getElementById("liberacoesNavCount");
      if (elNav) elNav.style.display = "none";
    }
  }

  async function atualizarSolicitacoesBadge() {
    try {
      const r = await api("/api/admin/password-requests?status=pendente");
      const total = Number((r.rows || []).length);
      const elCard = document.getElementById("solicitacoesCount");
      if (elCard) {
        elCard.textContent = String(total);
        elCard.style.display = total > 0 ? "inline-flex" : "none";
      }
      const elNav = document.getElementById("solicitacoesNavCount");
      if (elNav) {
        elNav.textContent = String(total);
        elNav.style.display = total > 0 ? "inline-flex" : "none";
      }
    } catch (_) {
      const elCard = document.getElementById("solicitacoesCount");
      if (elCard) elCard.style.display = "none";
      const elNav = document.getElementById("solicitacoesNavCount");
      if (elNav) elNav.style.display = "none";
    }
  }

  async function atualizarChatBadge() {
    try {
      const r = await api("/api/staff-chat/unread");
      const total = Number(r.total || 0);
      const elNav = document.getElementById("chatNavCount");
      if (elNav) {
        elNav.textContent = String(total);
        elNav.style.display = total > 0 ? "inline-flex" : "none";
      }
    } catch (_) {
      const elNav = document.getElementById("chatNavCount");
      if (elNav) elNav.style.display = "none";
    }
  }

  function startBadgeRefresh(perfil) {
    if (window._avaliaBadgeTimer) {
      clearInterval(window._avaliaBadgeTimer);
    }
    window._avaliaBadgeTimer = setInterval(() => {
      if (perfil === "admin" || perfil === "professor") {
        atualizarLiberacoesBadge();
        atualizarChatBadge();
      }
      if (perfil === "admin") {
        atualizarSolicitacoesBadge();
      }
    }, 30000);
  }

  async function initAnoSelect(anoLabel) {
    const selects = [
      document.getElementById("anoSelectHeader")
    ].filter(Boolean);
    if (!selects.length) return;
    selects.forEach(sel => { sel.disabled = true; });
    try {
      const r = await api("/api/anos");
      const lista = Array.isArray(r.anos) ? r.anos.map(Number) : [];
      const atual = Number(anoLabel || getAnoSelecionado() || new Date().getFullYear());
      if (!lista.includes(atual)) lista.push(atual);
      const anos = lista.filter(n => Number.isFinite(n)).sort((a, b) => b - a);
      const options = anos.map(a => `<option value="${a}">${a}</option>`).join("");
      selects.forEach(sel => {
        sel.innerHTML = options;
        sel.value = String(atual);
        sel.disabled = false;
        sel.addEventListener("change", async () => {
          const novo = Number(sel.value);
        if (!Number.isFinite(novo)) return;
          selects.forEach(s => { s.disabled = true; });
          try {
            await api("/api/ano", { method: "PUT", body: { ano: novo } });
            setAnoSelecionado(novo);
            window.location.reload();
          } catch (e) {
            alert(e.message || "Erro ao alterar o ano.");
            selects.forEach(s => { s.disabled = false; });
          }
        });
      });
    } catch (e) {
      selects.forEach(sel => {
        sel.innerHTML = `<option value="${anoLabel}">${anoLabel}</option>`;
        sel.value = String(anoLabel);
        sel.disabled = false;
      });
    }
  }

// ---------- Modal "Esqueci minha senha" (index) ----------
function abrirEsqueciSenha() {
  const modal = $("modalEsqueciSenha");
  if (modal) modal.style.display = "flex";
}
function fecharEsqueciSenha() {
  const modal = $("modalEsqueciSenha");
  if (modal) modal.style.display = "none";
}
window.abrirEsqueciSenha = abrirEsqueciSenha;
window.fecharEsqueciSenha = fecharEsqueciSenha;

function toggleAjudaLogin(e) {
  if (e) e.preventDefault();
  const pop = $("ajudaLoginPop");
  if (!pop) return;
  pop.classList.toggle("show");
}
window.toggleAjudaLogin = toggleAjudaLogin;

// ---------- Login ----------
async function login() {
  const matricula = $("usuario")?.value?.trim();
  const senha = $("senha")?.value?.trim();
  const erro = $("erro");

  if (!matricula || !senha) {
    if (erro) {
      erro.innerText = "Informe matrícula e senha.";
      erro.style.color = "red";
    }
    return;
  }

  try {
    const r = await api("/api/login", { method: "POST", body: { matricula, senha } });

    // cache da sessão para UI
    setSessaoCache({
      matricula: r.user?.matricula,
      nome: r.user?.nome,
      perfil: r.user?.perfil,
      primeiroAcesso: !!r.primeiroAcesso,
      primeiroAcessoTipo: Number(r.primeiroAcessoTipo || (r.primeiroAcesso ? 1 : 0)),
    });
    setPerfilOk(false);

    // regra primeiro acesso
    if (precisaTrocarSenha(getSessao())) {
      const tipo = Number(getSessao()?.primeiroAcessoTipo || 0);
      window.location.href = (tipo === 2) ? "alterar-senha.html" : "perfil.html";
      return;
    }

    window.location.href = "dashboard.html";
  } catch (e) {
    if (erro) {
      erro.innerText = e.message || "Falha no login.";
      erro.style.color = "red";
    }
  }
}
window.login = login;

function toggleSenha(inputId, btn) {
  const input = document.getElementById(inputId);
  if (!input || !btn) return;
  const mostrando = input.type === "text";
  input.type = mostrando ? "password" : "text";
  btn.setAttribute("aria-label", mostrando ? "Mostrar senha" : "Ocultar senha");
}
window.toggleSenha = toggleSenha;

// ---------- Logout ----------
async function logout() {
  try {
    await api("/api/logout", { method: "POST" });
  } catch (_) {
    // mesmo se falhar, limpa cache e volta
  }
  clearSessaoCache();
  window.location.href = PUBLIC_HOME;
}
window.logout = logout;

// ---------- Solicitar redefinição (público) ----------
async function initSolicitarSenha() {
  const form = $("formSolicitarSenha");
  const msg = $("solicitarMsg");
  const btn = $("btnSolicitarSenha");
  const btnHtml = btn ? btn.innerHTML : "";
  if (!form) return;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (msg) { msg.innerText = ""; msg.style.color = ""; }

    const matricula = $("solicMatricula")?.value?.trim();
    const email = $("solicEmail")?.value?.trim();
    const perfil = $("solicPerfil")?.value?.trim();

    if (!matricula || !email) {
      if (msg) { msg.innerText = "Informe matrícula e e-mail."; msg.style.color = "red"; }
      return;
    }

    if (btn) {
      btn.disabled = true;
      btn.innerHTML = 'Verificando... <span class="btn-spinner" aria-hidden="true"></span>';
    }
    if (msg) {
      msg.innerText = "Verificando dados...";
      msg.style.color = "#334155";
    }
    try {
      const r = await api("/api/password-requests", {
        method: "POST",
        body: { matricula, perfil, email }
      });
      if (msg) {
        msg.innerText = r.msg || "Solicitação enviada. Aguarde o atendimento da administração.";
        msg.style.color = "green";
      }
      form.reset();
    } catch (e) {
      if (msg) {
        msg.innerText = e.message || "Erro ao enviar solicitação.";
        msg.style.color = "red";
      }
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = btnHtml;
      }
    }
  });
}

// ---------- Admin: solicitações de redefinição ----------
async function initSolicitacoesSenha() {
  const s = await ensureSession({ redirect: true });
  if (!s) return;
  if (s.perfil !== "admin") {
    alert("Somente ADMIN pode acessar esta página.");
    window.location.href = "dashboard.html";
    return;
  }

  renderHeader(s.perfil);
    renderActionLegend([
      { label: "Abrir", icon: "open" },
      { label: "Imprimir", icon: "print" },
      { label: "Editar", icon: "edit" },
      { label: "Replicar", icon: "copy" },
      { label: "Reaplicar", icon: "reset" },
    { label: "Excluir", icon: "trash" }
  ], document.querySelector(".panel-body"), ".alunos-topbar", "before");
  renderActionLegend([
    { label: "Liberar", icon: "check" }
  ]);
  renderActionLegend([
    { label: "Editar", icon: "edit" },
    { label: "Excluir", icon: "trash" }
  ]);
  renderActionLegend([
    { label: "Abrir", icon: "open" },
    { label: "Editar", icon: "edit" },
    { label: "Replicar", icon: "copy" },
    { label: "Reaplicar", icon: "reset" },
    { label: "Excluir", icon: "trash" }
  ]);
  renderActionLegend([
    { label: "Resetar", icon: "reset" },
    { label: "Concluir", icon: "check" },
    { label: "Recusar", icon: "close" }
  ]);

  const statusSel = $("filtroStatus");
  const tbody = document.querySelector("#tabelaSolicitacoes tbody");
  const info = $("solicitacoesInfo");
  const btnAtualizar = $("btnAtualizarSolicitacoes");

  async function carregar() {
    if (!tbody) return;
    tbody.innerHTML = `<tr><td colspan="7">Carregando...</td></tr>`;
    try {
      const status = String(statusSel?.value || "pendente");
      const qs = status && status !== "todos" ? `?status=${encodeURIComponent(status)}` : "";
      const data = await api(`/api/admin/password-requests${qs}`);
      const rows = data.rows || [];

      if (info) info.textContent = `Total: ${rows.length}`;

      if (!rows.length) {
        tbody.innerHTML = `<tr><td colspan="7">Nenhuma solicitação.</td></tr>`;
        return;
      }

      tbody.innerHTML = rows.map(r => {
        const status = escapeHtml(r.status || "");
        const perfil = escapeHtml(r.perfil || "-");
        const criado = fmtDataHoraBr(r.criado_em);
        const atendido = fmtDataHoraBr(r.atendido_em);
        const btns = (r.status === "pendente")
          ? `
              <div class="acoes-cell">
                ${actionBtn({ label: "Resetar", icon: "reset", cls: "btn-warn", onclick: `resolverSolicitacaoSenha(${r.id}, 'reset')` })}
                ${actionBtn({ label: "Concluir", icon: "check", cls: "btn-success", onclick: `resolverSolicitacaoSenha(${r.id}, 'resolver')` })}
                ${actionBtn({ label: "Recusar", icon: "close", cls: "btn-danger", onclick: `resolverSolicitacaoSenha(${r.id}, 'recusar')` })}
              </div>
            `
          : "-";

        return `
          <tr>
            <td>${escapeHtml(r.nome || "-")}</td>
            <td>${escapeHtml(r.matricula || "-")}</td>
            <td>${perfil}</td>
            <td>${criado}</td>
            <td>${status}</td>
            <td>${atendido}</td>
            <td>${btns}</td>
          </tr>
        `;
      }).join("");
    } catch (e) {
      tbody.innerHTML = `<tr><td colspan="7">${escapeHtml(e.message || "Erro ao carregar")}</td></tr>`;
    }
  }

  if (statusSel) statusSel.addEventListener("change", carregar);
  if (btnAtualizar) btnAtualizar.addEventListener("click", carregar);

  window.resolverSolicitacaoSenha = async (id, action) => {
    if (!id) return;
    const titulo = (action === "reset")
      ? "Resetar senha para a matrícula?"
      : (action === "recusar") ? "Recusar solicitação?" : "Concluir solicitação?";
    if (!confirm(titulo)) return;

    const nota = "";
    try {
      await api(`/api/admin/password-requests/${id}/resolve`, {
        method: "POST",
        body: { action, nota }
      });
      await carregar();
    } catch (e) {
      alert(e.message || "Erro ao atualizar solicitação.");
    }
  };

  await carregar();
}

// ✅ BLOQUEIO: se admin/prof está em primeiro acesso, só pode ficar na tela alterar-senha.html
async function bloquearSePrimeiroAcesso() {
  // index não precisa bloquear
  const p = paginaAtual();
  if (p === PUBLIC_HOME || p === LOGIN_PAGE || p === "solicitar-senha.html") return;

  const s = await ensureSession({ redirect: true });
  if (!s) return;

  const primeiroTipo = Number(s.primeiroAcessoTipo || 0);
  const estaNoPerfil = paginaAtual() === "perfil.html";
  const estaNaTelaTroca = paginaAtual() === "alterar-senha.html";
  if (!precisaTrocarSenha(s)) return;

  if (primeiroTipo === 2) {
    if (!estaNaTelaTroca) {
      window.location.href = "alterar-senha.html";
    }
    return;
  }

  if (!estaNoPerfil && !estaNaTelaTroca) {
    window.location.href = "perfil.html";
    return;
  }
  if (estaNaTelaTroca && !getPerfilOk()) {
    window.location.href = "perfil.html";
  }
}

// ---------- Alterar Senha ----------
async function initAlterarSenha() {
  const s = await ensureSession({ redirect: true });
  if (!s) return;

  renderHeader(s.perfil);
}

async function salvarNovaSenha() {
  const s = await ensureSession({ redirect: true });
  if (!s) return;

  const nova = $("novaSenha")?.value?.trim() || "";
  const conf = $("confirmarSenha")?.value?.trim() || "";
  const msg = $("msg");

  if (nova.length < 4) {
    if (msg) { msg.innerText = "A senha deve ter pelo menos 4 caracteres."; msg.style.color = "red"; }
    return;
  }
  if (nova !== conf) {
    if (msg) { msg.innerText = "As senhas não conferem."; msg.style.color = "red"; }
    return;
  }

  try {
    await api("/api/alterar-senha", { method: "POST", body: { nova } });

    // Atualiza cache para liberar telas
    const cached = getSessao() || {};
    cached.primeiroAcesso = false;
    cached.primeiroAcessoTipo = 0;
    setSessaoCache(cached);
    setPerfilOk(false);

    if (msg) { msg.innerText = "Senha alterada com sucesso!"; msg.style.color = "green"; }
    setTimeout(() => window.location.href = "dashboard.html", 350);
  } catch (e) {
    if (msg) { msg.innerText = e.message || "Erro ao alterar senha."; msg.style.color = "red"; }
  }
}
window.salvarNovaSenha = salvarNovaSenha;

function voltarPainel() {
  const s = getSessao();
  if (precisaTrocarSenha(s)) {
    alert("No primeiro acesso é obrigatório alterar a senha.");
    return;
  }
  window.location.href = "dashboard.html";
}
window.voltarPainel = voltarPainel;

// ---------- Dashboard ----------
async function initDashboard() {
  const s = await ensureSession({ redirect: true });
  if (!s) return;

  renderHeader(s.perfil);

  const panelTitle = $("panelTitle");
  if (panelTitle) {
    panelTitle.innerText =
      (s.perfil === "admin") ? "PAINEL ADMINISTRATIVO" :
      (s.perfil === "professor") ? "PAINEL DO PROFESSOR" :
      "PAINEL DO ALUNO";
  }

  const saudacao = $("saudacao");
  if (saudacao) saudacao.innerText = `Olá, ${s.nome || "usuário"}`;

  const mensagem = $("mensagem");
  if (mensagem) mensagem.innerText = "Selecione uma opção para continuar.";

  const cards = $("cards");
  if (!cards) return;

    if (s.perfil === "admin") {
      cards.innerHTML = `
        <div class="card card--tone-1" onclick="window.location.href='usuarios-tipos.html'">
        <div class="card-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" class="icon">
            <path d="M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0Zm-12 9a6 6 0 0 1 12 0" />
            <path d="M17 13.5a3.5 3.5 0 1 0 0-7" />
            <path d="M19 18.5a4.5 4.5 0 0 0-3-4.2" />
          </svg>
        </div>
        <div class="card-title">Cadastrar usuários</div>
        <div class="card-desc">Administração de contas e acessos</div>
      </div>
        <div class="card card--tone-2" onclick="window.location.href='simulados-criar.html'">
        <div class="card-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" class="icon">
            <path d="M8 4h8a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" />
            <path d="M9 8h6M9 12h6M9 16h4" />
          </svg>
        </div>
        <div class="card-title">Avaliações</div>
        <div class="card-desc">Criar e organizar avaliações</div>
      </div>
        <div class="card card--tone-3" onclick="window.location.href='questoes.html'">
        <div class="card-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" class="icon">
            <path d="M8 4h8a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" />
            <path d="M9 8h6M9 12h6M9 16h4" />
          </svg>
        </div>
        <div class="card-title">Banco de questões</div>
        <div class="card-desc">Cadastrar e organizar questões</div>
      </div>
        <div class="card card--tone-5" onclick="window.location.href='chat-professores.html'">
          <div class="card-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" class="icon">
              <path d="M5 6h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-4 3v-3H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z" />
            </svg>
          </div>
          <div class="card-title">Chat interno</div>
          <div class="card-desc">Trocar informações entre professores</div>
        </div>
        <div class="card card--tone-2" onclick="window.location.href='correcao-impressa.html'">
          <div class="card-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" class="icon">
              <path d="M7 3h10a2 2 0 0 1 2 2v14l-3-2-3 2-3-2-3 2V5a2 2 0 0 1 2-2Z" />
              <path d="M9 8h6M9 12h6" />
            </svg>
          </div>
          <div class="card-title">Correção impressa</div>
          <div class="card-desc">Corrigir prova pelo QR code</div>
        </div>
          <div class="card card--tone-3" onclick="window.location.href='resultados.html'">
          <div class="card-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" class="icon">
              <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
            </svg>
        </div>
        <div class="card-title">Resultados</div>
        <div class="card-desc">Painel de desempenho e relatórios</div>
      </div>
        <div class="card card--tone-5" onclick="window.location.href='graficos.html'">
          <div class="card-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" class="icon">
              <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
            </svg>
          </div>
          <div class="card-title">Gráficos</div>
          <div class="card-desc">Comparativos e ranking por turma</div>
        </div>
        <div class="card card--tone-4" onclick="window.location.href='liberacoes.html'">
          <span class="badge-count" id="liberacoesCount" style="display:none;">0</span>
          <div class="card-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" class="icon">
              <path d="M12 3v6" />
            <path d="M8 7h8" />
            <path d="M6 12h12v7a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-7Z" />
          </svg>
        </div>
          <div class="card-title">Liberações</div>
          <div class="card-desc">Gerenciar bloqueios</div>
        </div>
        <div class="card card--tone-6" onclick="window.location.href='perfil.html'">
          <div class="card-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" class="icon">
              <path d="M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4Z" />
              <path d="M4 20a8 8 0 0 1 16 0" />
            </svg>
          </div>
          <div class="card-title">Perfil</div>
          <div class="card-desc">Atualizar dados pessoais</div>
        </div>
        <div class="card card--tone-2" onclick="window.location.href='solicitacoes-senha.html'">
          <span class="badge-count" id="solicitacoesCount" style="display:none;">0</span>
          <div class="card-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" class="icon">
              <path d="M12 3v6" />
              <path d="M7 13h10" />
              <path d="M5 10h14v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V10Z" />
            </svg>
          </div>
          <div class="card-title">Recuperar senha</div>
          <div class="card-desc">Pedidos de redefinição</div>
        </div>
      `;
    } else if (s.perfil === "professor") {
      cards.innerHTML = `
      <div class="card card--tone-1" onclick="window.location.href='simulados-criar.html'">
        <div class="card-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" class="icon">
            <path d="M8 4h8a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" />
            <path d="M9 8h6M9 12h6M9 16h4" />
          </svg>
        </div>
        <div class="card-title">Avaliações</div>
        <div class="card-desc">Acessar avaliações disponíveis</div>
      </div>
      <div class="card card--tone-3" onclick="window.location.href='questoes.html'">
        <div class="card-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" class="icon">
            <path d="M8 4h8a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" />
            <path d="M9 8h6M9 12h6M9 16h4" />
          </svg>
        </div>
        <div class="card-title">Banco de questões</div>
        <div class="card-desc">Cadastrar e organizar questões</div>
      </div>
        <div class="card card--tone-5" onclick="window.location.href='chat-professores.html'">
          <div class="card-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" class="icon">
              <path d="M5 6h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-4 3v-3H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2Z" />
            </svg>
          </div>
          <div class="card-title">Chat interno</div>
          <div class="card-desc">Trocar informações entre professores</div>
        </div>
        <div class="card card--tone-2" onclick="window.location.href='correcao-impressa.html'">
          <div class="card-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" class="icon">
              <path d="M7 3h10a2 2 0 0 1 2 2v14l-3-2-3 2-3-2-3 2V5a2 2 0 0 1 2-2Z" />
              <path d="M9 8h6M9 12h6" />
            </svg>
          </div>
          <div class="card-title">Correção impressa</div>
          <div class="card-desc">Corrigir prova pelo QR code</div>
        </div>
        <div class="card card--tone-2" onclick="window.location.href='resultados.html'">
          <div class="card-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" class="icon">
              <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
            </svg>
        </div>
        <div class="card-title">Resultados</div>
        <div class="card-desc">Ver resultados de todas as turmas</div>
      </div>
      <div class="card card--tone-5" onclick="window.location.href='graficos.html'">
        <div class="card-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" class="icon">
            <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
          </svg>
        </div>
        <div class="card-title">Gráficos</div>
        <div class="card-desc">Comparativos e ranking por turma</div>
      </div>
      <div class="card card--tone-2" onclick="window.location.href='alunos.html'">
        <div class="card-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" class="icon">
            <path d="M12 4 3 8l9 4 9-4-9-4Z" />
            <path d="M7 12v5a5 5 0 0 0 10 0v-5" />
          </svg>
        </div>
        <div class="card-title">Alunos</div>
        <div class="card-desc">Consultar lista de alunos</div>
      </div>
        <div class="card card--tone-4" onclick="window.location.href='liberacoes.html'">
          <span class="badge-count" id="liberacoesCount" style="display:none;">0</span>
          <div class="card-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" class="icon">
            <path d="M12 3v6" />
            <path d="M8 7h8" />
            <path d="M6 12h12v7a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-7Z" />
          </svg>
        </div>
          <div class="card-title">Liberações</div>
          <div class="card-desc">Gerenciar bloqueios</div>
        </div>
        <div class="card card--tone-6" onclick="window.location.href='perfil.html'">
          <div class="card-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" class="icon">
              <path d="M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4Z" />
              <path d="M4 20a8 8 0 0 1 16 0" />
            </svg>
          </div>
          <div class="card-title">Perfil</div>
          <div class="card-desc">Atualizar dados pessoais</div>
        </div>
      `;
    } else {
      cards.innerHTML = `
      <div class="card card--tone-1" onclick="window.location.href='simulados-aluno.html'">
        <div class="card-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" class="icon">
            <path d="M8 4h8a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z" />
            <path d="M9 8h6M9 12h6M9 16h4" />
          </svg>
        </div>
        <div class="card-title">Avaliações</div>
        <div class="card-desc">Ver provas liberadas</div>
      </div>
        <div class="card card--tone-2" onclick="window.location.href='resultados.html'">
          <span class="badge-count" id="revisoesCount" style="display:none;">0</span>
          <div class="card-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" class="icon">
              <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
            </svg>
          </div>
          <div class="card-title">Meu Resultado</div>
          <div class="card-desc" id="revisoesDesc">Consultar minha nota e revisões</div>
        </div>
        <div class="card card--tone-6" onclick="window.location.href='perfil.html'">
          <div class="card-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" class="icon">
              <path d="M12 12a4 4 0 1 0-4-4 4 4 0 0 0 4 4Z" />
              <path d="M4 20a8 8 0 0 1 16 0" />
            </svg>
          </div>
          <div class="card-title">Perfil</div>
          <div class="card-desc">Atualizar dados pessoais</div>
        </div>
      `;
      await atualizarRevisoesBadgeAluno();
    }

    if (s.perfil === "admin" || s.perfil === "professor") {
      await atualizarLiberacoesBadge();
    }
    if (s.perfil === "admin" || s.perfil === "professor") {
      await renderOnlineAlunos();
      startOnlineAlunosRefresh();
    }
  }

async function initStaffChat() {
  const s = await ensureSession({ redirect: true });
  if (!s) return;
  if (s.perfil !== "admin" && s.perfil !== "professor") {
    return window.location.href = "dashboard.html";
  }

  renderHeader(s.perfil);

  const channelList = $("chatChannels");
  const messagesWrap = $("chatMessages");
  const channelTitle = $("chatChannelTitle");
  const channelDesc = $("chatChannelDesc");
  const presenceList = $("chatPresenceList");
  const presenceSummary = $("chatPresenceSummary");
  const form = $("chatForm");
  const input = $("chatInput");
  const status = $("chatStatus");
  const empty = $("chatEmpty");
  const btnSend = $("chatSend");

  if (!channelList || !messagesWrap || !form || !input) return;

  const state = {
    channel: "geral",
    timer: null,
    sending: false,
  };

  async function marcarChatComoVisto(lastAt) {
    await api("/api/staff-chat/seen", {
      method: "POST",
      body: { seen_at: lastAt || new Date().toISOString() }
    });
    const elNav = document.getElementById("chatNavCount");
    if (elNav) {
      elNav.textContent = "0";
      elNav.style.display = "none";
    }
  }

  function setStatus(msg) {
    if (status) status.textContent = msg || "";
  }

  function formatMessageTime(value) {
    const raw = fmtDataHoraBr(value || "");
    return raw === "-" ? "" : raw;
  }

  function formatPresenceTime(value) {
    const raw = fmtDataHoraBr(value || "");
    return raw === "-" ? "Sem atividade recente" : raw;
  }

  function renderChannels(channels) {
    const rows = Array.isArray(channels) ? channels : [];
    channelList.innerHTML = rows.map((channel) => {
      const active = channel.id === state.channel ? "is-active" : "";
      const lastAt = channel.last_at ? formatMessageTime(channel.last_at) : "Sem mensagens";
      return `
        <button type="button" class="chat-channel ${active}" data-channel="${channel.id}">
          <span class="chat-channel-name">${escapeHtml(channel.nome)}</span>
          <span class="chat-channel-meta">${escapeHtml(channel.descricao || "")}</span>
          <span class="chat-channel-foot">
            <span>${escapeHtml(lastAt)}</span>
            <span class="chat-channel-count">${Number(channel.total || 0)}</span>
          </span>
        </button>
      `;
    }).join("");
  }

  function renderMessages(messages) {
    const rows = Array.isArray(messages) ? messages : [];
    if (!rows.length) {
      messagesWrap.innerHTML = `
        <div class="chat-empty">
          <strong>Nenhuma mensagem ainda.</strong>
          <span>Use o campo abaixo para iniciar a conversa.</span>
        </div>
      `;
      return;
    }
    messagesWrap.innerHTML = rows.map((msg) => {
      const own = String(msg.author_matricula || "").trim() === String(s.matricula || "").trim();
      const canDelete = s.perfil === "admin" || own;
      return `
        <article class="chat-message ${own ? "is-own" : ""}">
          <div class="chat-message-head">
            <div>
              <strong>${escapeHtml(msg.author_nome || msg.author_matricula || "Usuário")}</strong>
              <span class="chat-message-role">${escapeHtml(String(msg.author_perfil || "").toUpperCase())}</span>
            </div>
            <div class="chat-message-tools">
              <time>${escapeHtml(formatMessageTime(msg.created_at))}</time>
              ${canDelete ? `<button type="button" class="btn-sm btn-neutral" data-del-msg="${msg.id}">Excluir</button>` : ""}
            </div>
          </div>
          <div class="chat-message-body">${formatQuestionText(msg.body || "")}</div>
        </article>
      `;
    }).join("");
    messagesWrap.scrollTop = messagesWrap.scrollHeight;
  }

  function renderPresence(rows, minutes) {
    if (!presenceList) return;
    const items = Array.isArray(rows) ? rows : [];
    const onlineCount = items.filter((row) => !!row.online).length;
    const offlineCount = Math.max(0, items.length - onlineCount);
    if (presenceSummary) {
      presenceSummary.textContent = `Online: ${onlineCount} | Offline: ${offlineCount}`;
    }
    if (!items.length) {
      presenceList.innerHTML = `<div class="chat-presence-empty">Nenhum professor ou administrador cadastrado.</div>`;
      return;
    }
    presenceList.innerHTML = items.map((row) => {
      const own = String(row.matricula || "").trim() === String(s.matricula || "").trim();
      const statusClass = row.online ? "is-online" : "is-offline";
      const statusLabel = row.online ? "Online" : "Offline";
      const roleLabel = String(row.perfil || "").trim().toLowerCase() === "admin" ? "ADMIN" : "PROFESSOR";
      const meta = row.online
        ? `Ativo nos últimos ${Number(minutes || 5)} min`
        : `Último acesso: ${escapeHtml(formatPresenceTime(row.last_activity))}`;
      return `
        <article class="chat-presence-item">
          <div class="chat-presence-row">
            <div>
              <div class="chat-presence-name ${own ? "is-self" : ""}">${escapeHtml(row.nome || row.matricula || "Usuário")}</div>
              <div class="chat-presence-role">${roleLabel}</div>
            </div>
            <div class="chat-presence-status ${statusClass}">
              <span class="chat-presence-dot"></span>
              <span>${statusLabel}</span>
            </div>
          </div>
          <div class="chat-presence-meta">${meta}</div>
        </article>
      `;
    }).join("");
  }

  async function carregarCanais() {
    const data = await api("/api/staff-chat/channels");
    const channels = data.channels || [];
    if (!channels.some((item) => item.id === state.channel) && channels[0]) {
      state.channel = channels[0].id;
    }
    const atual = channels.find((item) => item.id === state.channel);
    if (channelTitle) channelTitle.textContent = atual?.nome || "Chat interno";
    if (channelDesc) channelDesc.textContent = atual?.descricao || "";
    renderChannels(channels);
  }

  async function carregarMensagens() {
    const data = await api(`/api/staff-chat/messages?channel=${encodeURIComponent(state.channel)}&limit=80`);
    const messages = data.messages || [];
    renderMessages(messages);
    const lastAt = messages.length ? messages[messages.length - 1].created_at : new Date().toISOString();
    await marcarChatComoVisto(lastAt);
    setStatus(`Atualizado em ${fmtDataHoraBr(new Date().toISOString())}`);
  }

  async function carregarPresenca() {
    const data = await api("/api/staff-chat/staff-presence?minutes=5");
    renderPresence(data.rows || [], data.minutes || 5);
  }

  async function recarregarTudo() {
    await carregarCanais();
    await Promise.all([
      carregarMensagens(),
      carregarPresenca()
    ]);
  }

  async function enviarMensagem(event) {
    event.preventDefault();
    if (state.sending) return;
    const body = String(input.value || "").trim();
    if (!body) return;

    state.sending = true;
    if (btnSend) btnSend.disabled = true;
    try {
      await api("/api/staff-chat/messages", {
        method: "POST",
        body: { channel: state.channel, body }
      });
      input.value = "";
      await recarregarTudo();
      await marcarChatComoVisto(new Date().toISOString());
    } catch (e) {
      alert(e.message || "Erro ao enviar mensagem.");
    } finally {
      state.sending = false;
      if (btnSend) btnSend.disabled = false;
      input.focus();
    }
  }

  channelList.addEventListener("click", async (event) => {
    const btn = event.target.closest("[data-channel]");
    if (!btn) return;
    const nextChannel = String(btn.dataset.channel || "").trim();
    if (!nextChannel || nextChannel === state.channel) return;
    state.channel = nextChannel;
    await recarregarTudo();
  });

  messagesWrap.addEventListener("click", async (event) => {
    const btn = event.target.closest("[data-del-msg]");
    if (!btn) return;
    const id = Number(btn.dataset.delMsg);
    if (!id) return;
    if (!confirm("Excluir esta mensagem do chat?")) return;
    try {
      await api(`/api/staff-chat/messages/${id}`, { method: "DELETE" });
      await recarregarTudo();
    } catch (e) {
      alert(e.message || "Erro ao excluir mensagem.");
    }
  });

  form.addEventListener("submit", enviarMensagem);

  await recarregarTudo();
  state.timer = setInterval(() => {
    recarregarTudo().catch(() => {});
  }, 10000);

  window.addEventListener("beforeunload", () => {
    if (state.timer) clearInterval(state.timer);
  }, { once: true });
}

async function atualizarRevisoesBadgeAluno() {
  const badge = $("revisoesCount");
  const desc = $("revisoesDesc");
  if (!badge && !desc) return;
  try {
    const data = await api("/api/aluno/resultados");
    const liberadas = (data.rows || []).filter(r => !!r.revisao_liberada).length;
    if (badge) {
      if (liberadas > 0) {
        badge.style.display = "inline-flex";
        badge.textContent = String(liberadas);
      } else {
        badge.style.display = "none";
      }
    }
    if (desc) {
      desc.textContent = liberadas > 0
        ? `${liberadas} prova(s) liberada(s) para revisão`
        : "Consultar minha nota e revisões";
    }
  } catch (_) {
    if (badge) badge.style.display = "none";
  }
}

async function renderOnlineAlunos() {
  const card = $("onlineAlunosCard");
  if (!card) return;
  try {
    const [r, all] = await Promise.all([
      api("/api/admin/alunos-online?minutes=5"),
      api("/api/admin/alunos-ano-atual")
    ]);
    const rows = Array.isArray(r.rows) ? r.rows : [];
    const totalAlunos = Array.isArray(all.rows) ? all.rows.length : 0;
    const offline = Math.max(0, totalAlunos - rows.length);
    if (!rows.length) {
      card.innerHTML = `
        <div class="online-card-head">
          <div>
            <div class="online-card-title">Alunos online</div>
            <div class="online-card-sub">Online: ${rows.length} | Offline: ${offline}</div>
          </div>
          <div class="online-count">0</div>
        </div>
        <div class="online-empty">Nenhum aluno online no momento.</div>
      `;
      card.style.display = "block";
      return;
    }
    const list = rows.map(row => `
      <div class="online-item">
        <span class="status-dot status-dot--on" aria-hidden="true"></span>
        <div class="online-name">${escapeHtml(row.nome || "-")}</div>
        <div class="online-serie">${escapeHtml(row.serie || "-")}</div>
        <div class="online-time">${fmtDataHoraBr(row.last_activity)}</div>
      </div>
    `).join("");
    card.innerHTML = `
      <div class="online-card-head">
        <div>
          <div class="online-card-title">Alunos online</div>
          <div class="online-card-sub">Online: ${rows.length} | Offline: ${offline}</div>
        </div>
        <div class="online-count">${rows.length}</div>
      </div>
      <div class="online-list">${list}</div>
    `;
    card.style.display = "block";
  } catch (_) {
    card.style.display = "none";
  }
}

function startOnlineAlunosRefresh() {
  if (window._avaliaOnlineTimer) return;
  window._avaliaOnlineTimer = setInterval(() => {
    renderOnlineAlunos();
  }, 30000);
}

  async function initPerfilForm(sess) {
    const card = $("perfilCard");
    if (!card) return;

    const nome = $("perfilNome");
    const nascimento = $("perfilNascimento");
    const idadeWrap = $("perfilIdadeWrap");
    const idade = $("perfilIdade");
    const email = $("perfilEmail");
    const telefone = $("perfilTelefone");
    const estado = $("perfilEstado");
    const cidade = $("perfilCidade");
    const endereco = $("perfilEndereco");
    const msg = $("perfilMsg");
    const btnSalvar = $("btnSalvarPerfil");
    const btnTrocarSenha = $("btnTrocarSenhaPerfil");

    if (nome) nome.value = sess?.nome || "";
    if (Number(sess?.primeiroAcessoTipo || 0) === 1 && msg) {
      msg.textContent = "Primeiro acesso: preencha seu perfil e clique em Salvar para continuar.";
      msg.style.color = "#1E3A8A";
    }
    if (btnTrocarSenha && Number(sess?.primeiroAcessoTipo || 0) === 1 && !getPerfilOk()) {
      btnTrocarSenha.style.display = "none";
    }
    if (sess?.perfil === "aluno") {
      if (idadeWrap) idadeWrap.style.display = "block";
    } else if (idadeWrap) {
      idadeWrap.style.display = "none";
    }

    try {
      const r = await api("/api/perfil");
      const p = r.perfil || {};

      if (nome && p.nome) nome.value = p.nome;
      if (nascimento && p.data_nascimento) nascimento.value = String(p.data_nascimento).slice(0, 10);
      if (sess?.perfil === "aluno") {
        atualizarIdade();
      }
      if (email) email.value = p.email || "";
      if (telefone) telefone.value = p.telefone || "";
      if (estado) estado.value = p.estado || "";
      if (cidade) cidade.value = p.cidade || "";
      if (endereco) endereco.value = p.endereco || "";
    } catch (e) {
      if (msg) {
        msg.textContent = e.message || "Erro ao carregar perfil.";
        msg.style.color = "#B91C1C";
      }
    }

    if (nascimento) {
      nascimento.addEventListener("change", () => {
        if (sess?.perfil === "aluno") atualizarIdade();
      });
    }

    if (btnSalvar) {
      btnSalvar.addEventListener("click", async () => {
        if (msg) {
          msg.textContent = "Salvando...";
          msg.style.color = "#1E3A8A";
        }
        const dataNascimento = String(nascimento?.value || "").trim();
        const emailVal = String(email?.value || "").trim();
        const telefoneVal = String(telefone?.value || "").trim();
        const estadoVal = String(estado?.value || "").trim();
        const cidadeVal = String(cidade?.value || "").trim();
        const enderecoVal = String(endereco?.value || "").trim();
        if (!dataNascimento || !emailVal || !telefoneVal || !estadoVal || !cidadeVal || !enderecoVal) {
          if (msg) {
            msg.textContent = "Preencha todos os campos obrigatórios antes de salvar.";
            msg.style.color = "#B91C1C";
          }
          return;
        }
        try {
          await api("/api/perfil", {
            method: "PUT",
            body: {
              data_nascimento: dataNascimento,
              email: emailVal,
              telefone: telefoneVal,
              estado: estadoVal,
              cidade: cidadeVal,
              endereco: enderecoVal,
            }
          });
          if (msg) {
            msg.textContent = "Dados atualizados com sucesso.";
            msg.style.color = "#15803D";
          }
          if (Number(sess?.primeiroAcessoTipo || 0) === 1) {
            setPerfilOk(true);
            if (btnTrocarSenha) btnTrocarSenha.style.display = "";
            setTimeout(() => window.location.href = "alterar-senha.html", 400);
          }
        } catch (e) {
          if (msg) {
            msg.textContent = e.message || "Erro ao salvar perfil.";
            msg.style.color = "#B91C1C";
          }
        }
      });
    }

    function atualizarIdade() {
      if (!idade) return;
      const val = String(nascimento?.value || "").trim();
      if (!val) {
        idade.value = "-";
        return;
      }
      const [y, m, d] = val.split("-").map(Number);
      if (!y || !m || !d) {
        idade.value = "-";
        return;
      }
      const hoje = new Date();
      let anos = hoje.getFullYear() - y;
      const mdiff = hoje.getMonth() + 1 - m;
      if (mdiff < 0 || (mdiff === 0 && hoje.getDate() < d)) anos -= 1;
      idade.value = `${Math.max(0, anos)} anos`;
    }
  }

  async function initPerfilPage() {
    const s = await ensureSession({ redirect: true });
    if (!s) return;
    renderHeader(s.perfil);
    await initPerfilForm(s);
  }

// ---------- Tela de escolha do tipo de usuário (admin) ----------
async function initUsuariosTipos() {
  const s = await ensureSession({ redirect: true });
  if (!s) return;

  const podeEditar = s.perfil === "admin";
  if (s.perfil !== "admin" && s.perfil !== "professor") {
    window.location.href = "dashboard.html";
    return;
  }

  renderHeader(s.perfil);


  const cards = $("cardsTipos");
  if (!cards) return;

  cards.innerHTML = `
    <div class="card card--tone-1" onclick="window.location.href='usuarios.html'">
      <div class="card-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" class="icon">
          <path d="M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0Z" />
          <path d="M4 20a6 6 0 0 1 12 0" />
          <path d="M17 9.5a3.5 3.5 0 1 0-2.3-6.1" />
        </svg>
      </div>
      <div class="card-title">Cadastrar professor</div>
      <div class="card-desc">Gerenciar acesso de docentes</div>
    </div>
    <div class="card card--tone-2" onclick="window.location.href='alunos.html'">
      <div class="card-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" class="icon">
          <path d="M12 4 3 8l9 4 9-4-9-4Z" />
          <path d="M7 12v5a5 5 0 0 0 10 0v-5" />
        </svg>
      </div>
      <div class="card-title">Cadastrar alunos</div>
      <div class="card-desc">Adicionar ou importar turmas</div>
    </div>
   
  `;
}

// ---------- Usuários (Admin/Professor) ----------
async function initUsuarios() {
  const s = await ensureSession({ redirect: true });
  if (!s) return;

  if (s.perfil !== "admin") {
    window.location.href = "dashboard.html";
    return;
  }

  renderHeader(s.perfil);
  renderActionLegend([
    { label: "Editar", icon: "edit" },
    { label: "Resetar senha", icon: "reset" },
    { label: "Remover", icon: "trash" }
  ]);

  const tbody = document.querySelector("#tabelaUsuarios tbody");
  if (!tbody) return;

  // Modal (mantém estilo e lógica que já funcionava)
  function garantirModal() {
    if ($("modalBackdrop")) return;

    const backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop";
    backdrop.id = "modalBackdrop";
    backdrop.innerHTML = `
      <div class="modal">
        <div class="modal-header">
          <span id="modalTitulo">Novo Usuário</span>
          <button class="btn-sm" id="btnFecharModal" type="button">X</button>
        </div>
        <div class="modal-body">
          <div class="form-grid">
            <div class="field">
              <label>Matrícula (Login)</label>
              <input id="mMatricula" placeholder="Ex: 20260001" />
            </div>
            <div class="field">
              <label>Perfil</label>
              <select id="mPerfil">
                <option value="admin">admin</option>
                <option value="professor">professor</option>
              </select>
            </div>
            <div class="field" style="grid-column: 1 / -1;">
              <label>Nome</label>
              <input id="mNome" placeholder="Nome completo" />
            </div>
          </div>

          <div class="modal-actions">
            <button class="btn btn-secondary" id="btnCancelar" type="button">Cancelar</button>
            <button class="btn" id="btnSalvar" type="button">Salvar</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    $("btnFecharModal").addEventListener("click", fecharModal);
    $("btnCancelar").addEventListener("click", fecharModal);
    $("btnSalvar").addEventListener("click", salvarModal);
  }

  let editMat = null;

  function abrirModal(titulo) {
    garantirModal();
    $("modalTitulo").innerText = titulo;
    $("modalBackdrop").style.display = "flex";
  }

  function fecharModal() {
    $("modalBackdrop").style.display = "none";
    $("mMatricula").value = "";
    $("mNome").value = "";
    $("mPerfil").value = "professor";
    editMat = null;
  }

  async function carregarLista() {
    const r = await api("/api/admin/users-admin-prof");
    return r.rows || [];
  }

  async function renderTabela() {
    const usuarios = await carregarLista();
    tbody.innerHTML = "";

    usuarios.forEach((u) => {
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${u.matricula}</td>
        <td>${u.nome}</td>
        <td>${u.perfil}</td>
        <td>${u.primeiro_acesso ? "Sim" : "Não"}</td>
        <td>
          <div class="acoes-cell">
            ${actionBtn({ label: "Editar", icon: "edit", cls: "btn-neutral", onclick: `editarUsuario('${u.matricula}')` })}
            ${actionBtn({ label: "Resetar senha", icon: "reset", cls: "btn-warn", onclick: `resetarSenha('${u.matricula}')` })}
            ${actionBtn({ label: "Remover", icon: "trash", cls: "btn-danger", onclick: `removerUsuario('${u.matricula}')` })}
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    });
  }

  async function salvarModal() {
    const matricula = $("mMatricula").value.trim();
    const nome = $("mNome").value.trim();
    const perfil = $("mPerfil").value;

    if (!matricula || !nome) return alert("Preencha matrícula e nome.");
    if (perfil !== "admin" && perfil !== "professor") return alert("Perfil inválido.");

    try {
      if (!editMat) {
        // criar
        await api("/api/admin/users-admin-prof", {
          method: "POST",
          body: { matricula, nome, perfil },
        });
      } else {
        // editar
        await api(`/api/admin/users-admin-prof/${encodeURIComponent(editMat)}`, {
          method: "PUT",
          body: { matricula, nome, perfil },
        });

        // se você editou o próprio admin logado, atualiza cache
        const cache = getSessao();
        if (cache?.matricula === editMat) {
          cache.matricula = matricula;
          cache.nome = nome;
          cache.perfil = perfil;
          setSessaoCache(cache);
          renderHeader(cache.perfil);
        }
      }

      fecharModal();
      await renderTabela();
    } catch (e) {
      alert(e.message || "Erro ao salvar usuário.");
    }
  }

  // Expor ações globais (para onclick do HTML)
  window.editarUsuario = async (mat) => {
    garantirModal();
    try {
      const lista = await carregarLista();
      const u = lista.find(x => x.matricula === mat);
      if (!u) return;

      editMat = u.matricula;
      $("mMatricula").value = u.matricula;
      $("mNome").value = u.nome;
      $("mPerfil").value = u.perfil;

      abrirModal("Editar Usuário");
    } catch (e) {
      alert(e.message || "Erro ao carregar usuário.");
    }
  };

  window.resetarSenha = async (mat) => {
    if (!confirm("Resetar a senha para a matrícula e obrigar 1º acesso?")) return;
    try {
      await api("/api/admin/reset-senha", { method: "POST", body: { matricula: mat } });
      alert("Senha resetada! Agora a senha é a matrícula.");
      await renderTabela();
    } catch (e) {
      alert(e.message || "Erro ao resetar senha.");
    }
  };

  window.removerUsuario = async (mat) => {
    if (!confirm("Remover usuário?")) return;
    try {
      await api(`/api/admin/users-admin-prof/${encodeURIComponent(mat)}`, { method: "DELETE" });
      await renderTabela();
    } catch (e) {
      alert(e.message || "Erro ao remover usuário.");
    }
  };

  // Botão Novo
  $("btnNovoUsuario")?.addEventListener("click", () => abrirModal("Novo Usuário"));

  await renderTabela();
}

// ---------- Importação de alunos (CSV do Excel) ----------
function detectarSeparador(csvText) {
  const primeira = (csvText.split(/\r?\n/)[0] || "");
  const nPV = (primeira.match(/;/g) || []).length;
  const nV = (primeira.match(/,/g) || []).length;
  return (nPV > nV) ? ";" : ",";
}

function parseCSVAlunos(csvText) {
  const sep = detectarSeparador(csvText);
  const linhas = csvText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (linhas.length < 2) return [];

  const header = linhas[0].split(sep).map(h => h.trim().toLowerCase());
  const idxMat = header.indexOf("matricula");
  const idxNome = header.indexOf("nome");
  const idxSerie = header.indexOf("serie");

  if (idxMat === -1 || idxNome === -1 || idxSerie === -1) {
    alert("CSV inválido. Use as colunas: matricula, nome, serie");
    return [];
  }

  const dados = [];
  for (let i = 1; i < linhas.length; i++) {
    const cols = linhas[i].split(sep).map(c => c.trim());
    const matricula = (cols[idxMat] || "");
    const nome = (cols[idxNome] || "");
    const serie = (cols[idxSerie] || "");
    if (!matricula || !nome || !serie) continue;
    dados.push({ matricula, nome, serie });
  }
  return dados;
}

async function importarAlunosCSV(csvText) {
  const alunos = parseCSVAlunos(csvText);
  if (alunos.length === 0) return null;

  const r = await api("/api/admin/importar-alunos", {
    method: "POST",
    body: { alunos },
  });

  alert(`Importação concluída (${r.ano}): ${r.novos} novos, ${r.atualizados} atualizados.`);
  return r;
}

// ---------- Alunos (Admin/Professor) ----------
async function initAlunos() {
  const s = await ensureSession({ redirect: true });
  if (!s) return;

  const podeEditar = s.perfil === "admin";
  if (s.perfil !== "admin" && s.perfil !== "professor") {
    window.location.href = "dashboard.html";
    return;
  }

  renderHeader(s.perfil);
  renderActionLegend([
    { label: "Ver perfil", icon: "view" },
    { label: "Editar", icon: "edit" },
    { label: "Resetar senha", icon: "reset" },
    { label: "Remover", icon: "trash" }
  ]);

  const ano = anoAtual();

  const panelTitle = $("panelTitle");
  if (panelTitle) panelTitle.innerText = `ALUNOS (ANO ${ano})`;

  const tbody = document.querySelector("#tabelaAlunos tbody");
  if (!tbody) return;
  const modalImportar = $("modalImportarAlunos");

  function abrirModalImportarAlunos() {
    if (modalImportar) modalImportar.style.display = "flex";
  }

  function fecharModalImportarAlunos() {
    if (modalImportar) modalImportar.style.display = "none";
  }

  function baixarModeloCSVAlunos() {
    const conteudo = "matricula,nome,serie\n2026001,João da Silva,INFO I\n2026002,Maria Souza,INFO II\n";
    const blob = new Blob([conteudo], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "modelo-importacao-alunos.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  // ---------- BUSCA + PAGINAÇÃO ----------
  let alunosCache = [];          // lista completa vinda da API
  let alunosFiltrados = [];      // lista após aplicar busca
  let pagina = 1;
  let porPagina = Number(document.getElementById("selectPorPagina")?.value || 20);
  let termoBusca = "";
  let onlineMap = new Map();

  function normalizar(str) {
    return String(str || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  async function carregarAlunosDaApi() {
    const [r, online] = await Promise.all([
      api("/api/admin/alunos-ano-atual"),
      api("/api/admin/alunos-online?minutes=5").catch(() => ({ rows: [] }))
    ]);
    alunosCache = r.rows || [];
    onlineMap = new Map();
    (online.rows || []).forEach(o => {
      onlineMap.set(String(o.matricula), o);
    });
    aplicarFiltro(); // já recalcula filtrados e renderiza
  }

  function aplicarFiltro() {
    const t = normalizar(termoBusca);

    if (!t) {
      alunosFiltrados = [...alunosCache];
    } else {
      alunosFiltrados = alunosCache.filter(a => {
        const mat = normalizar(a.matricula);
        const nome = normalizar(a.nome);
        const serie = normalizar(a.serie);
        return mat.includes(t) || nome.includes(t) || serie.includes(t);
      });
    }

    pagina = 1; // sempre que filtrar, volta para primeira página
    atualizarInfoTotal();
    renderTabela();
  }

  function atualizarInfoTotal() {
    const el = document.getElementById("infoTotalAlunos");
    if (el) el.innerText = `Total: ${alunosFiltrados.length}`;
  }

  function totalPaginas() {
    return Math.max(1, Math.ceil(alunosFiltrados.length / porPagina));
  }

  function atualizarPaginacaoUI() {
    const total = totalPaginas();

    // corrige pagina caso o total mude
    if (pagina > total) pagina = total;
    if (pagina < 1) pagina = 1;

    const info = document.getElementById("infoPagina");
    if (info) info.innerText = `Página ${pagina} de ${total}`;

    const btnPrimeira = document.getElementById("btnPrimeira");
    const btnPrev = document.getElementById("btnPrev");
    const btnNext = document.getElementById("btnNext");
    const btnUltima = document.getElementById("btnUltima");

    if (btnPrimeira) btnPrimeira.disabled = pagina === 1;
    if (btnPrev) btnPrev.disabled = pagina === 1;
    if (btnNext) btnNext.disabled = pagina === total;
    if (btnUltima) btnUltima.disabled = pagina === total;
  }

  function renderTabela() {
    tbody.innerHTML = "";

    const inicio = (pagina - 1) * porPagina;
    const fim = inicio + porPagina;
    const paginaItens = alunosFiltrados.slice(inicio, fim);

    paginaItens.forEach(a => {
      const online = onlineMap.get(String(a.matricula));
      const status = online ? "Online" : "Offline";
      const tr = document.createElement("tr");
      const acoesExtras = podeEditar ? `
          ${actionBtn({ label: "Editar", icon: "edit", cls: "btn-neutral", onclick: `editarAluno('${a.matricula}')` })}
          ${actionBtn({ label: "Resetar senha", icon: "reset", cls: "btn-warn", onclick: `resetarSenhaAluno('${a.matricula}')` })}
          ${actionBtn({ label: "Remover", icon: "trash", cls: "btn-danger", onclick: `removerAluno('${a.matricula}')` })}
        ` : "";
      tr.innerHTML = `
        <td>${a.matricula}</td>
        <td>${a.nome}</td>
        <td>${a.serie}</td>
        <td>${a.ano}</td>
        <td>
          <span class="status-dot ${online ? "status-dot--on" : "status-dot--off"}"></span>
          <span class="status-text">${status}</span>
        </td>
        <td>
          <div class="acoes-cell">
            ${actionBtn({ label: "Ver perfil", icon: "view", cls: "btn-neutral", onclick: `verPerfilAluno('${a.matricula}')` })}
            ${acoesExtras}
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    });

    atualizarPaginacaoUI();
  }

  // ---------- Modal do aluno (mantém seu padrão) ----------
  function garantirModalAluno() {
    if ($("modalBackdropAluno")) return;

    const backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop";
    backdrop.id = "modalBackdropAluno";
    backdrop.innerHTML = `
      <div class="modal">
        <div class="modal-header">
          <span id="modalTituloAluno">Editar Aluno</span>
          <button class="btn-sm" id="btnFecharModalAluno" type="button">X</button>
        </div>
        <div class="modal-body">
          <div class="form-grid">
            <div class="field">
              <label>Matrícula</label>
              <input id="aMatricula" />
            </div>
            <div class="field">
              <label>Ano</label>
              <input id="aAno" readonly />
            </div>
            <div class="field" style="grid-column: 1 / -1;">
              <label>Nome</label>
              <input id="aNome" placeholder="Nome completo" />
            </div>
            <div class="field" style="grid-column: 1 / -1;">
              <label>Série (Ano Atual)</label>
              <input id="aSerie" placeholder="Ex: 3º INFO B" />
            </div>
          </div>

          <div class="modal-actions">
            <button class="btn btn-secondary" id="btnCancelarAluno" type="button">Cancelar</button>
            <button class="btn" id="btnSalvarAluno" type="button">Salvar</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    $("btnFecharModalAluno").addEventListener("click", fecharModalAluno);
    $("btnCancelarAluno").addEventListener("click", fecharModalAluno);
    $("btnSalvarAluno").addEventListener("click", salvarAlunoModal);
  }

  function garantirModalPerfilAluno() {
    if ($("modalBackdropPerfilAluno")) return;

    const backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop";
    backdrop.id = "modalBackdropPerfilAluno";
    backdrop.innerHTML = `
      <div class="modal">
        <div class="modal-header">
          <span>Perfil do aluno</span>
          <button class="btn-sm" id="btnFecharPerfilAluno" type="button">X</button>
        </div>
        <div class="modal-body">
          <div class="form-grid">
            <div class="field">
              <label>Matrícula</label>
              <input id="pMatricula" readonly />
            </div>
            <div class="field">
              <label>Ano</label>
              <input id="pAno" readonly />
            </div>
            <div class="field" style="grid-column: 1 / -1;">
              <label>Nome</label>
              <input id="pNome" readonly />
            </div>
            <div class="field">
              <label>Turma</label>
              <input id="pTurma" readonly />
            </div>
            <div class="field">
              <label>Data de nascimento</label>
              <input id="pNascimento" readonly />
            </div>
            <div class="field">
              <label>Idade</label>
              <input id="pIdade" readonly />
            </div>
            <div class="field">
              <label>Email</label>
              <input id="pEmail" readonly />
            </div>
            <div class="field">
              <label>Telefone</label>
              <input id="pTelefone" readonly />
            </div>
            <div class="field">
              <label>Estado</label>
              <input id="pEstado" readonly />
            </div>
            <div class="field">
              <label>Cidade</label>
              <input id="pCidade" readonly />
            </div>
            <div class="field" style="grid-column: 1 / -1;">
              <label>Endereço</label>
              <input id="pEndereco" readonly />
            </div>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);
    $("btnFecharPerfilAluno").addEventListener("click", () => {
      $("modalBackdropPerfilAluno").style.display = "none";
    });
  }

  function abrirModalAluno() {
    garantirModalAluno();
    $("aAno").value = String(ano);
    $("modalBackdropAluno").style.display = "flex";
  }

  function fecharModalAluno() {
    $("modalBackdropAluno").style.display = "none";
  }

  let modoEdicaoMatricula = null;

  async function salvarAlunoModal() {
    const matricula = $("aMatricula").value.trim();
    const nome = $("aNome").value.trim();
    const serie = $("aSerie").value.trim();

    if (!matricula) return alert("Preencha a matrícula.");
    if (!nome || !serie) return alert("Preencha nome e série.");

    try {
      if (!modoEdicaoMatricula) {
        // NOVO ALUNO: usa sua rota de importação (1 registro)
        await api("/api/admin/importar-alunos", {
          method: "POST",
          body: { alunos: [{ matricula, nome, serie }] },
        });
      } else {
        // EDITAR: mantém matrícula travada, mas atualiza nome/série
        await api(`/api/admin/alunos/${encodeURIComponent(modoEdicaoMatricula)}`, {
          method: "PUT",
          body: { nome, serie },
        });
      }

      fecharModalAluno();
      await carregarAlunosDaApi();

      // reaplica busca atual (mantém filtro do usuário)
      aplicarFiltro();
    } catch (e) {
      alert(e.message || "Erro ao salvar aluno.");
    }
  }

  // Expor ações globais
  window.editarAluno = (mat) => {
    if (!podeEditar) return alert("Somente ADMIN pode editar alunos.");
    garantirModalAluno();

    const a = alunosCache.find(x => x.matricula === mat);
    if (!a) return;

    modoEdicaoMatricula = a.matricula;

    $("aMatricula").readOnly = true;     // trava matrícula no editar
    $("aMatricula").value = a.matricula;
    $("aNome").value = a.nome;
    $("aSerie").value = a.serie;

    $("modalTituloAluno").innerText = "Editar Aluno";
    abrirModalAluno();
  };

  window.resetarSenhaAluno = async (mat) => {
    if (!podeEditar) return alert("Somente ADMIN pode resetar senha.");
    if (!confirm("Resetar senha do aluno para matrícula?")) return;
    try {
      await api("/api/admin/reset-senha", { method: "POST", body: { matricula: mat } });
      alert("Senha resetada!");
    } catch (e) {
      alert(e.message || "Erro ao resetar senha.");
    }
  };

  window.removerAluno = async (mat) => {
    if (!podeEditar) return alert("Somente ADMIN pode remover alunos.");
    if (!confirm("Remover aluno?")) return;
    try {
      await api(`/api/admin/alunos/${encodeURIComponent(mat)}`, { method: "DELETE" });

      // remove do cache sem depender da API novamente (mais rápido)
      alunosCache = alunosCache.filter(a => a.matricula !== mat);
      aplicarFiltro(); // mantém busca/página consistentes
    } catch (e) {
      alert(e.message || "Erro ao remover aluno.");
    }
  };

  window.verPerfilAluno = async (mat) => {
    garantirModalPerfilAluno();
    try {
      const r = await api(`/api/admin/alunos/${encodeURIComponent(mat)}/perfil`);
      const p = r.perfil || {};
      $("pMatricula").value = p.matricula || "-";
      $("pAno").value = p.ano || anoAtual();
      $("pNome").value = p.nome || "-";
      $("pTurma").value = p.turma || "-";
      $("pNascimento").value = p.data_nascimento ? fmtDataBr(p.data_nascimento) : "-";
      $("pIdade").value = calcIdade(p.data_nascimento);
      $("pEmail").value = p.email || "-";
      $("pTelefone").value = p.telefone || "-";
      $("pEstado").value = p.estado || "-";
      $("pCidade").value = p.cidade || "-";
      $("pEndereco").value = p.endereco || "-";
      $("modalBackdropPerfilAluno").style.display = "flex";
    } catch (e) {
      alert(e.message || "Erro ao carregar perfil.");
    }
  };

  function calcIdade(dataStr) {
    if (!dataStr) return "-";
    const s = String(dataStr).slice(0, 10);
    const parts = s.split("-").map(Number);
    if (parts.length !== 3 || parts.some(n => Number.isNaN(n))) return "-";
    const [y, m, d] = parts;
    const hoje = new Date();
    let anos = hoje.getFullYear() - y;
    const mdiff = (hoje.getMonth() + 1) - m;
    if (mdiff < 0 || (mdiff === 0 && hoje.getDate() < d)) anos -= 1;
    return `${Math.max(0, anos)} anos`;
  }

  if (podeEditar) {
    // Botão Novo aluno
    $("btnNovoAluno")?.addEventListener("click", () => {
      garantirModalAluno();
      modoEdicaoMatricula = null;

      $("aMatricula").readOnly = false;   // libera matrícula no novo
      $("aMatricula").value = "";
      $("aNome").value = "";
      $("aSerie").value = "";
      $("modalTituloAluno").innerText = "Novo Aluno";

      abrirModalAluno();
      setTimeout(() => $("aMatricula")?.focus(), 0);
    });

    // Importar CSV
    $("btnImportarCSV")?.addEventListener("click", abrirModalImportarAlunos);
    $("btnFecharImportarAlunos")?.addEventListener("click", fecharModalImportarAlunos);
    $("btnSelecionarCSV")?.addEventListener("click", () => {
      fecharModalImportarAlunos();
      $("fileCSV")?.click();
    });
    $("btnBaixarModeloCSV")?.addEventListener("click", baixarModeloCSVAlunos);
    modalImportar?.addEventListener("click", (e) => {
      if (e.target === modalImportar) fecharModalImportarAlunos();
    });
    $("fileCSV")?.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;

      try {
        const csvText = await file.text();
        await importarAlunosCSV(csvText);
        await carregarAlunosDaApi();
        aplicarFiltro();
      } catch (err) {
        alert(err.message || "Falha na importação.");
      } finally {
        e.target.value = "";
      }
    });
  } else {
    $("btnNovoAluno")?.setAttribute("style", "display:none;");
    $("btnImportarCSV")?.setAttribute("style", "display:none;");
    $("fileCSV")?.setAttribute("style", "display:none;");
  }

  // BUSCA (com debounce)
  const inputBusca = document.getElementById("buscaAluno");
  let tmr = null;
  inputBusca?.addEventListener("input", () => {
    clearTimeout(tmr);
    tmr = setTimeout(() => {
      termoBusca = inputBusca.value || "";
      aplicarFiltro();
    }, 200);
  });

  // Itens por página
  document.getElementById("selectPorPagina")?.addEventListener("change", (e) => {
    porPagina = Number(e.target.value || 20);
    pagina = 1;
    renderTabela();
  });

  // Paginação
  document.getElementById("btnPrimeira")?.addEventListener("click", () => {
    pagina = 1;
    renderTabela();
  });
  document.getElementById("btnPrev")?.addEventListener("click", () => {
    pagina--;
    renderTabela();
  });
  document.getElementById("btnNext")?.addEventListener("click", () => {
    pagina++;
    renderTabela();
  });
  document.getElementById("btnUltima")?.addEventListener("click", () => {
    pagina = totalPaginas();
    renderTabela();
  });

  // Inicializa
  await carregarAlunosDaApi();
}


// ---------- Init por página ----------
document.addEventListener("DOMContentLoaded", () => {
  (async () => {
    // aplica bloqueio do primeiro acesso antes de inicializar telas
    await bloquearSePrimeiroAcesso();

    const p = paginaAtual();
  if (p === "dashboard.html") await initDashboard();
  if (p === "perfil.html") await initPerfilPage();
  if (p === "graficos.html") await initGraficos();
    if (p === "usuarios-tipos.html") await initUsuariosTipos();
    if (p === "usuarios.html") await initUsuarios();
    if (p === "alunos.html") await initAlunos();
    if (p === "alterar-senha.html") await initAlterarSenha();
    if (p === "resultados.html") await initResultados();
  if (p === "questoes.html") await initQuestoes();
  if (p === "simulados-criar.html") await initSimulados();
  if (p === "simulado-detalhe.html") await initSimuladoDetalhe();
  if (p === "simulados-aluno.html") await initSimuladosAluno();
  if (p === "simulado-revisao.html") await initSimuladoRevisao();
  if (p === "chat-professores.html") await initStaffChat();
  if (p === "correcao-impressa.html") await initCorrecaoImpressa();
  if (p === "liberacoes.html") await initLiberacoes();
  if (p === "simulado-realizar.html") await initSimuladoRealizar();
  if (p === "solicitar-senha.html") await initSolicitarSenha();
  if (p === "solicitacoes-senha.html") await initSolicitacoesSenha();
  })();

  enableMobileTables();

  async function initResultados(){
  const s = await ensureSession({ redirect:true });
  if (!s) return;

  renderHeader(s.perfil);

  // ------------------------------
  // ALUNO — MINHAS NOTAS
  // ------------------------------
  const alunoWrap = document.getElementById("resultadosAlunoWrap");
  const adminWrap = document.getElementById("resultadosAdminWrap");

  if (s.perfil === "aluno"){
    if (alunoWrap) alunoWrap.style.display = "block";
    if (adminWrap) adminWrap.style.display = "none";

    const tabelaAluno = document.getElementById("tabelaResultadosAluno");
    if (tabelaAluno) tabelaAluno.classList.add("table-mobile");

    const tbody = document.querySelector("#tabelaResultadosAluno tbody");
    const info = document.getElementById("infoTotalResultadosAluno");
    const infoAno = document.getElementById("infoAnoResultadosAluno");
    if (!tbody) return;

    async function carregar(){
      tbody.innerHTML = `<tr><td colspan="7">Carregando...</td></tr>`;
      try{
        const data = await api("/api/aluno/resultados");
        const rows = data.rows || [];

        if (info) info.textContent = `Total: ${rows.length}`;
        if (infoAno) infoAno.textContent = data.ano ? `Ano: ${data.ano}` : "";

        if (!rows.length){
          tbody.innerHTML = `<tr><td colspan="7">Nenhum resultado encontrado.</td></tr>`;
          return;
        }

        tbody.innerHTML = rows.map(r => {
          const dt = r.realizado_em ? String(r.realizado_em).replace("T"," ").slice(0,16) : "-";
          const ac = (r.acertos ?? 0);
          const tot = (r.total ?? 0);
          const nota = Number(r.nota ?? 0).toFixed(1).replace(".", ",");
          const revisaoLabel = r.revisao_liberada
            ? "Disponível"
            : `Liberada em ${fmtDataHoraBr(r.revisao_liberada_em)}`;
          const revisaoClass = r.revisao_liberada ? "status-pill status-pill-done" : "status-pill status-pill-soon";
          const btnRevisao = r.revisao_liberada
            ? `<a class="btn btn-secondary" style="text-decoration:none;" href="simulado-revisao.html?tentativa=${encodeURIComponent(r.id)}">Ver prova</a>`
            : `<button class="btn btn-secondary" disabled title="Disponível 10 dias após a realização">Aguardando</button>`;
          return `
            <tr>
              <td data-label="Avaliação">${escapeHtml(r.titulo)}</td>
              <td data-label="Unidade">${escapeHtml(r.unidade)}</td>
              <td data-label="Data realizada">${escapeHtml(dt)}</td>
              <td data-label="Acertos">${escapeHtml(ac)}/${escapeHtml(tot)}</td>
              <td data-label="Nota">${escapeHtml(nota)}</td>
              <td data-label="Revisão"><span class="${revisaoClass}">${escapeHtml(revisaoLabel)}</span></td>
              <td data-label="Ação">${btnRevisao}</td>
            </tr>
          `;
        }).join("");
      }catch(e){
        tbody.innerHTML = `<tr><td colspan="7">${escapeHtml(e.message || "Erro ao carregar")}</td></tr>`;
      }
    }

    await carregar();
    return;
  }

  // ------------------------------
  // ADMIN/PROF — RELATÓRIOS
  // ------------------------------
  if (alunoWrap) alunoWrap.style.display = "none";
  if (adminWrap) adminWrap.style.display = "block";

  const selUnidade = document.getElementById("fRelUnidade");
  const selTurma = document.getElementById("fRelTurma");
  const selSimulado = document.getElementById("fRelSimulado");
  const resumo = document.getElementById("relResumo");
  const btnPdf = document.getElementById("btnExportarPdf");
  const printHeader = document.getElementById("relatorioPrintHeader");
  const printSim = document.getElementById("relPrintSimulado");
  const printTurma = document.getElementById("relPrintTurma");
  const printData = document.getElementById("relPrintData");
  const printRealizaram = document.getElementById("relPrintRealizaram");
  const printNaoRealizaram = document.getElementById("relPrintNaoRealizaram");

  const tbody = document.querySelector("#tabelaRelatorio tbody");
  const tabelaRelatorio = document.getElementById("tabelaRelatorio");
  if (tabelaRelatorio) tabelaRelatorio.classList.add("table-mobile");
  const grafico = document.getElementById("graficoSerie");
  const tabBtns = Array.from(document.querySelectorAll(".tab-btn"));
  const tbodyRanking = document.getElementById("tbodyRanking");
  const relColspan = 4;
  const selDiscUnidade = document.getElementById("fDiscUnidade");
    const selDiscTurma = document.getElementById("fDiscTurma");
    const selDiscDisciplina = document.getElementById("fDiscDisciplina");
    const tbodyDiscAlunos = document.querySelector("#tabelaDisciplinaAlunos tbody");
    const tabelaDisc = document.getElementById("tabelaDisciplinaAlunos");
    if (tabelaDisc) tabelaDisc.classList.add("table-mobile");
    const btnDiscPdf = document.getElementById("btnExportarDiscPdf");
    const relatorioPrint = document.getElementById("relatorioPrint");
    const relatorioDiscPrint = document.getElementById("relatorioDiscPrint");
    const relDiscPrintUnidade = document.getElementById("relDiscPrintUnidade");
    const relDiscPrintTurma = document.getElementById("relDiscPrintTurma");
    const relDiscPrintDisciplina = document.getElementById("relDiscPrintDisciplina");

  const ano = anoAtual();

  function setLoadingSelect(sel, msg){
    if (!sel) return;
    sel.innerHTML = `<option value="">${msg || "Carregando..."}</option>`;
  }

  function setEmptyTable(msg){
    if (!tbody) return;
    tbody.innerHTML = `<tr><td colspan="${relColspan}">${escapeHtml(msg || "Sem dados.")}</td></tr>`;
  }

  function setEmptyTableDiscAlunos(msg){
    if (!tbodyDiscAlunos) return;
    tbodyDiscAlunos.innerHTML = `<tr><td colspan="4">${escapeHtml(msg || "Sem dados.")}</td></tr>`;
  }

  function fmtData(dt){
    if (!dt) return "-";
    const s = String(dt).replace("T"," ");
    return s.slice(0,16);
  }

  function fmtDataBr(dataStr){
    if (!dataStr) return "-";
    const s = String(dataStr).slice(0,10);
    if (s.length !== 10 || s.indexOf("-") === -1) return s;
    return `${s.slice(8,10)}/${s.slice(5,7)}/${s.slice(0,4)}`;
  }

  function fmtDataHoraBr(dtStr){
    if (!dtStr) return "-";
    const s = String(dtStr).replace("T"," ");
    const [d, t] = s.split(" ");
    if (!d) return "-";
    const data = fmtDataBr(d);
    const hora = (t || "").slice(0,5);
    return hora ? `${data} ${hora}` : data;
  }

  function fmtNota(n){
    const v = Number(n || 0);
    return v.toFixed(1).replace(".", ",");
  }

  let printMode = "";
  function setPrintTarget(mode){
    if (relatorioPrint) relatorioPrint.removeAttribute("data-print");
    if (relatorioDiscPrint) relatorioDiscPrint.removeAttribute("data-print");
    if (mode === "print-relatorio" && relatorioPrint) {
      relatorioPrint.setAttribute("data-print", "on");
    }
    if (mode === "print-disciplina" && relatorioDiscPrint) {
      relatorioDiscPrint.setAttribute("data-print", "on");
    }
  }
  function applyPrintMode(mode){
    document.body.classList.remove("print-relatorio", "print-disciplina");
    if (mode) document.body.classList.add(mode);
    printMode = mode || "";
    setPrintTarget(printMode);
  }
  function doPrint(mode){
    applyPrintMode(mode);
    // garante o repaint antes do print
    requestAnimationFrame(() => {
      requestAnimationFrame(() => window.print());
    });
  }
  function openPrintWindow(el, title){
    if (!el) return;
    const clone = el.cloneNode(true);
    clone.querySelectorAll(".no-print, .relatorios-filtros").forEach(n => n.remove());
    clone.querySelectorAll(".print-only").forEach(n => { n.style.display = "block"; });
    const ph = clone.querySelector(".relatorio-print-header");
    if (ph) ph.style.display = "block";

    const headerLines = (() => {
      const ph = clone.querySelector(".relatorio-print-header");
      if (!ph) return [];
      const lines = [];
      ph.querySelectorAll(".print-row").forEach(row => {
        const text = row.textContent.replace(/\s+/g, " ").trim();
        if (text) lines.push(text);
      });
      return lines;
    })();

    // remove elementos que não devem aparecer no PDF
    clone.querySelectorAll(".relatorios-header, .relatorios-sub, .relatorios-title, .relatorios-filtros, .print-footer, .relatorio-print-header")
      .forEach(n => n.remove());

    const card = clone.querySelector(".relatorios-card");
    const contentHtml = card ? card.innerHTML : clone.innerHTML;
    const html = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title || "Relatório")}</title>
  <style>
    body{ font-family: Arial, sans-serif; padding:16px; color:#111; }
    .print-header{
      margin:2px 0 8px 0;
      font-size:11px;
      font-weight:700;
    }
    .print-header .header-line{
      display:block;
    }
    .print-box{
      border:2px solid #111;
      border-radius:8px;
      padding:8px 10px 6px;
    }
    .relatorios-card{ border:none; padding:0; border-radius:0; }
    .relatorio-print-header{ margin:8px 0; font-size:11px; }
    .relatorio-print-header .print-row{ display:flex; gap:12px; flex-wrap:wrap; }
    table{ width:100%; border-collapse:collapse; font-size:11px; }
    th, td{ border-bottom:1px solid #ddd; padding:6px 8px; text-align:left; }
    thead th{ border-bottom:1px solid #999; }
    .inner-footer{
      margin-top:8px;
      text-align:center;
      font-size:11px;
      font-weight:700;
    }
    @media print{
      body{ padding:0; }
    }
  </style>
</head>
<body>
    <div class="print-box">
      <div class="print-header">
      ${headerLines.map(l => `<div class="header-line">${escapeHtml(l)}</div>`).join("")}
      </div>
    ${contentHtml}
    <div class="inner-footer">Avaliar</div>
    </div>
</body>
</html>`;

    const w = window.open("", "_blank");
    if (!w) return;
    w.document.open();
    w.document.write(html);
    w.document.close();
    w.onload = () => {
      w.focus();
      w.print();
      setTimeout(() => w.close(), 400);
    };
  }
  // alguns navegadores disparam afterprint cedo demais; usa matchMedia para limpar
  const mqPrint = window.matchMedia ? window.matchMedia("print") : null;
  if (mqPrint && mqPrint.addEventListener) {
    mqPrint.addEventListener("change", (e) => {
      if (!e.matches) applyPrintMode("");
    });
  }
  window.addEventListener("beforeprint", () => {
    if (printMode) applyPrintMode(printMode);
  });

  function setPrintHeader(sim, stats){
    if (!printHeader) return;
    if (!sim) {
      printHeader.style.display = "none";
      return;
    }

    const dataSim = sim.inicio_em ? String(sim.inicio_em).slice(0,10) : "-";
    if (printSim) printSim.textContent = sim.titulo || "-";
    if (printTurma) printTurma.textContent = sim.turma || "-";
    if (printData) printData.textContent = fmtDataBr(dataSim);
    if (printRealizaram) printRealizaram.textContent = String(stats?.realizaram ?? 0);
    if (printNaoRealizaram) printNaoRealizaram.textContent = String(stats?.nao_realizaram ?? 0);

    printHeader.style.display = "block";
  }

  async function carregarUnidades(){
    setLoadingSelect(selUnidade, "Carregando...");
    if (selTurma){ selTurma.disabled = true; selTurma.innerHTML = `<option value="">Selecione a unidade</option>`; }
    if (selSimulado){ selSimulado.disabled = true; selSimulado.innerHTML = `<option value="">Selecione a turma</option>`; }
    setEmptyTable("Selecione um simulado para visualizar.");
    if (resumo) resumo.style.display = "none";

    try{
      const r = await api(`/api/admin/relatorios/unidades?ano=${encodeURIComponent(ano)}`);
      const unidades = r.unidades || [];
      selUnidade.innerHTML = `<option value="">Selecione...</option>` + unidades.map(u => `<option value="${escapeHtml(u)}">${escapeHtml(u)}</option>`).join("");
    }catch(e){
      selUnidade.innerHTML = `<option value="">Erro ao carregar</option>`;
    }
  }

  async function carregarDisciplinasRelatorioAlunos(){
    if (!selDiscDisciplina) return;
    selDiscDisciplina.innerHTML = `<option value="">Selecione...</option>`;
    try{
      const r = await api(`/api/disciplinas`);
      const list = (r && Array.isArray(r.disciplinas)) ? r.disciplinas : [];
      list.forEach(d => {
        const opt = document.createElement("option");
        opt.value = String(d.id);
        opt.textContent = d.nome;
        selDiscDisciplina.appendChild(opt);
      });
    }catch(e){
      // mantém apenas o placeholder
    }
  }

  async function carregarUnidadesRelatorioAlunos(){
    if (!selDiscUnidade) return;
    selDiscUnidade.innerHTML = `<option value="">Selecione...</option>`;
    try{
      const r = await api(`/api/admin/relatorios/unidades?ano=${encodeURIComponent(ano)}`);
      const unidades = r.unidades || [];
      selDiscUnidade.innerHTML = `<option value="">Selecione...</option>` +
        unidades.map(u => `<option value="${escapeHtml(u)}">${escapeHtml(u)}</option>`).join("");
    }catch(e){
      selDiscUnidade.innerHTML = `<option value="">Erro ao carregar</option>`;
    }
  }

  async function carregarTurmasRelatorioAlunos(){
    if (!selDiscTurma) return;
    const unidade = String(selDiscUnidade?.value || "").trim();
    if (!unidade){
      selDiscTurma.disabled = true;
      selDiscTurma.innerHTML = `<option value="">Selecione...</option>`;
      setEmptyTableDiscAlunos("Selecione Unidade, Turma e Disciplina.");
      return;
    }
    selDiscTurma.disabled = true;
    selDiscTurma.innerHTML = `<option value="">Carregando...</option>`;
    try{
      const r = await api(`/api/admin/relatorios/turmas?ano=${encodeURIComponent(ano)}&unidade=${encodeURIComponent(unidade)}`);
      const turmas = r.turmas || [];
      selDiscTurma.innerHTML = `<option value="">Selecione...</option>` + turmas.map(t => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join("");
      selDiscTurma.disabled = false;
    }catch(e){
      selDiscTurma.innerHTML = `<option value="">Erro ao carregar</option>`;
      selDiscTurma.disabled = true;
    }
  }

  async function carregarDesempenhoDisciplinaAlunos(){
    if (!tbodyDiscAlunos) return;
    const unidade = String(selDiscUnidade?.value || "").trim();
    const turma = String(selDiscTurma?.value || "").trim();
    const disciplinaId = String(selDiscDisciplina?.value || "").trim();

    if (!unidade || !turma || !disciplinaId){
      setEmptyTableDiscAlunos("Selecione Unidade, Turma e Disciplina.");
      return;
    }

    setEmptyTableDiscAlunos("Carregando...");
    if (relDiscPrintUnidade) relDiscPrintUnidade.textContent = unidade || "-";
    if (relDiscPrintTurma) relDiscPrintTurma.textContent = turma || "-";
    if (relDiscPrintDisciplina) {
      const selText = selDiscDisciplina?.options?.[selDiscDisciplina.selectedIndex]?.textContent || "-";
      relDiscPrintDisciplina.textContent = selText;
    }
    const qs = new URLSearchParams({
      ano: String(ano),
      unidade,
      turma,
      disciplina_id: disciplinaId
    });
    try{
      const r = await api(`/api/admin/relatorios/desempenho-disciplina-alunos?${qs.toString()}`);
      const rows = r.rows || [];
      if (!rows.length){
        setEmptyTableDiscAlunos("Nenhum dado encontrado.");
        return;
      }
      tbodyDiscAlunos.innerHTML = rows.map(x => `
        <tr>
          <td data-label="Aluno">${escapeHtml(x.aluno || "-")}</td>
          <td data-label="Acertos">${escapeHtml(x.acertos ?? 0)}</td>
          <td data-label="Total">${escapeHtml(x.total ?? 0)}</td>
          <td data-label="Aproveitamento">${escapeHtml(String(x.aproveitamento ?? 0).replace(".", ","))}%</td>
        </tr>
      `).join("");
    }catch(e){
      setEmptyTableDiscAlunos(e.message || "Erro ao carregar.");
    }
  }
  async function carregarTurmas(){
    const unidade = String(selUnidade?.value || "").trim();
    if (!unidade){
      if (selTurma){ selTurma.disabled = true; selTurma.innerHTML = `<option value="">Selecione a unidade</option>`; }
      if (selSimulado){ selSimulado.disabled = true; selSimulado.innerHTML = `<option value="">Selecione a turma</option>`; }
      setEmptyTable("Selecione um simulado para visualizar.");
      if (resumo) resumo.style.display = "none";
      if (grafico || tbodyRanking) {
        await carregarComparativo(); // ainda permite comparar "todas" sem unidade
        await carregarRanking();
      }
      return;
    }

    setLoadingSelect(selTurma, "Carregando...");
    if (selTurma) selTurma.disabled = true;
    if (selSimulado){ selSimulado.disabled = true; selSimulado.innerHTML = `<option value="">Selecione a turma</option>`; }
    setEmptyTable("Selecione um simulado para visualizar.");
    if (resumo) resumo.style.display = "none";

    try{
      const r = await api(`/api/admin/relatorios/turmas?ano=${encodeURIComponent(ano)}&unidade=${encodeURIComponent(unidade)}`);
      const turmas = r.turmas || [];
      if (selTurma){
        selTurma.innerHTML = `<option value="">Selecione...</option>` + turmas.map(t => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join("");
        selTurma.disabled = false;
      }
    }catch(e){
      if (selTurma){
        selTurma.innerHTML = `<option value="">Erro ao carregar</option>`;
        selTurma.disabled = true;
      }
    }

    if (grafico || tbodyRanking) {
      await carregarComparativo();
      await carregarRanking();
    }
  }

  async function carregarSimulados(){
    const unidade = String(selUnidade?.value || "").trim();
    const turma = String(selTurma?.value || "").trim();

    if (!unidade || !turma){
      if (selSimulado){ selSimulado.disabled = true; selSimulado.innerHTML = `<option value="">Selecione a turma</option>`; }
      setEmptyTable("Selecione um simulado para visualizar.");
      if (resumo) resumo.style.display = "none";
      return;
    }

    setLoadingSelect(selSimulado, "Carregando...");
    if (selSimulado) selSimulado.disabled = true;
    setEmptyTable("Selecione um simulado para visualizar.");
    if (resumo) resumo.style.display = "none";

    try{
      const r = await api(`/api/admin/relatorios/simulados?ano=${encodeURIComponent(ano)}&unidade=${encodeURIComponent(unidade)}&turma=${encodeURIComponent(turma)}`);
      const sims = r.simulados || [];
      if (selSimulado){
        selSimulado.innerHTML = `<option value="">Selecione...</option>` + sims.map(sm => {
          const data = sm.inicio_em ? fmtDataBr(sm.inicio_em) : "";
          return `<option value="${sm.id}">${escapeHtml(sm.titulo)}${data ? " — " + escapeHtml(data) : ""}</option>`;
        }).join("");
        selSimulado.disabled = false;
      }
    }catch(e){
      if (selSimulado){
        selSimulado.innerHTML = `<option value="">Erro ao carregar</option>`;
        selSimulado.disabled = true;
      }
    }
  }

  async function carregarRelatorio(){
    const id = Number(selSimulado?.value || 0);
    if (!id){
      setEmptyTable("Selecione um simulado para visualizar.");
      if (resumo) resumo.style.display = "none";
      setPrintHeader(null, null);
      return;
    }

    tbody.innerHTML = `<tr><td colspan="${relColspan}">Carregando...</td></tr>`;
    if (resumo) resumo.style.display = "none";

    try{
      const r = await api(`/api/admin/relatorios/simulado/${id}`);
      const rows = r.rows || [];
      const sim = r.simulado || {};
      const rz = r.resumo || {};
      const totalAlunos = Number(rz.total_alunos ?? rows.length ?? 0);
      const realizaram = Number(rz.realizaram ?? rz.realizados ?? rows.filter(x => x.status === "Realizou").length);
      const naoRealizaram = Number(rz.nao_realizaram ?? rz.nao_realizou ?? (totalAlunos - realizaram));
      const emAndamento = Number(rz.em_andamento ?? 0);
      const mediaNota = (() => {
        if (rz.media_nota !== undefined) return Number(rz.media_nota || 0);
        const notas = rows.map(x => Number(x.nota)).filter(n => !Number.isNaN(n));
        if (!notas.length) return 0;
        return notas.reduce((a, b) => a + b, 0) / notas.length;
      })();
      setPrintHeader(sim, { realizaram, nao_realizaram: naoRealizaram });

      if (resumo){
        resumo.style.display = "flex";
        resumo.innerHTML = `
          <div class="pill">Avaliação: <b>${escapeHtml(sim.titulo || "-")}</b></div>
          <div class="pill">Turma: <b>${escapeHtml(sim.turma || "-")}</b></div>
          <div class="pill">Realizaram: <b>${escapeHtml(realizaram)}</b></div>
          <div class="pill">Não realizaram: <b>${escapeHtml(naoRealizaram)}</b></div>
          <div class="pill">Em andamento: <b>${escapeHtml(emAndamento)}</b></div>
          <div class="pill">Média: <b>${escapeHtml(fmtNota(mediaNota))}</b></div>
        `;
      }

      if (!rows.length){
        setEmptyTable("Nenhum aluno encontrado para esta turma/ano.");
        return;
      }

      const totalQuestoes = Number(sim.num_questoes || 0);
      tbody.innerHTML = rows.map(x => {
        const st = x.status || "Não realizou";
        const fez = st === "Realizou" || st === "Enviado";
        const ac = fez ? `${x.acertos ?? 0}/${totalQuestoes}` : "-";
        const nota = fez ? fmtNota(x.nota) : "-";
        const dataRealizada = fez ? fmtDataHoraBr(x.data_realizada) : "-";
        const tempo = fez && x.tempo_gasto_min !== null && x.tempo_gasto_min !== undefined
          ? `${x.tempo_gasto_min} min`
          : "-";
        return `
          <tr>
            <td data-label="Aluno">${escapeHtml(x.nome || x.aluno_nome || "-")}</td>
            <td data-label="Acertos">${escapeHtml(ac)}</td>
            <td data-label="Nota">${escapeHtml(nota)}</td>
            <td data-label="Data">${escapeHtml(dataRealizada)}</td>
            <td data-label="Tempo">${escapeHtml(tempo)}</td>
            <td data-label="Status">${escapeHtml(st)}</td>
          </tr>
        `;
      }).join("");
    }catch(e){
      setEmptyTable(e.message || "Erro ao carregar relatório.");
      setPrintHeader(null, null);
    }
  }

  // ------------------------------
  // Gráfico (sem biblioteca externa)
  // ------------------------------
  let serieAtual = "";

  function setTabAtivo(val){
    tabBtns.forEach(b => b.classList.toggle("ativo", b.dataset.serie === val));
  }

  function renderGrafico(rows){
    if (!grafico) return;
    if (!rows || !rows.length){
      grafico.innerHTML = `<div class="grafico-empty">Sem dados para exibir.</div>`;
      return;
    }

    // escala: barra baseada no maior valor
    const max = Math.max(...rows.map(r => Number(r.media_nota ?? r.media ?? 0)), 0.01);
    const cores = [
      "#1E3A8A",
      "#0F766E",
      "#B45309",
      "#7C3AED",
      "#BE185D",
      "#15803D",
      "#B91C1C",
      "#0369A1",
    ];

    grafico.innerHTML = rows.map((r, idx) => {
      const pct = Math.max(0, Math.min(100, (Number(r.media_nota ?? r.media ?? 0) / max) * 100));
      const cor = cores[idx % cores.length];
      return `
        <div class="bar-row">
          <div class="bar-label">${escapeHtml(r.turma || "-")}</div>
          <div class="bar-track"><div class="bar-fill" style="width:${pct}%; background:${cor};"></div></div>
          <div class="bar-value">${escapeHtml(fmtNota(r.media_nota ?? r.media))}</div>
        </div>
      `;
    }).join("");
  }

  async function carregarComparativo(){
    if (!grafico) return;
    grafico.innerHTML = `<div class="grafico-empty">Carregando...</div>`;

    const unidade = String(selUnidade?.value || "").trim();
    const qs = new URLSearchParams({ ano: String(ano), serie: serieAtual });
    if (unidade) qs.set("unidade", unidade);

    try{
      const r = await api(`/api/admin/relatorios/comparativo-series?${qs.toString()}`);
      renderGrafico((r.rows || []).slice(0, 60)); // evita lista gigante
    }catch(e){
      grafico.innerHTML = `<div class="grafico-empty">${escapeHtml(e.message || "Erro ao carregar gráfico.")}</div>`;
    }
  }

  async function carregarRanking(){
    if (!tbodyRanking) return;
    tbodyRanking.innerHTML = `<tr><td colspan="4">Carregando...</td></tr>`;

    const unidade = String(selUnidade?.value || "").trim();
    const qs = new URLSearchParams({ ano: String(ano), serie: serieAtual });
    if (unidade) qs.set("unidade", unidade);

    try{
      const r = await api(`/api/admin/relatorios/ranking?${qs.toString()}`);
      const rows = r.rows || [];
      if (!rows.length){
        tbodyRanking.innerHTML = `<tr><td colspan="4">Sem dados.</td></tr>`;
        return;
      }
      tbodyRanking.innerHTML = rows.map(x => `
        <tr>
          <td>${escapeHtml(x.nome || "-")}</td>
          <td>${escapeHtml(x.turma || "-")}</td>
          <td>${escapeHtml(x.curso || "-")}</td>
          <td>${escapeHtml(fmtNota(x.media))}</td>
        </tr>
      `).join("");
    }catch(e){
      tbodyRanking.innerHTML = `<tr><td colspan="4">${escapeHtml(e.message || "Erro ao carregar ranking.")}</td></tr>`;
    }
  }

  // binds
  selUnidade?.addEventListener("change", async () => {
    await carregarTurmas();
  });
  selTurma?.addEventListener("change", async () => {
    await carregarSimulados();
  });
  selSimulado?.addEventListener("change", async () => {
    await carregarRelatorio();
  });
  selDiscUnidade?.addEventListener("change", async () => {
    await carregarTurmasRelatorioAlunos();
    await carregarDesempenhoDisciplinaAlunos();
  });
  selDiscTurma?.addEventListener("change", async () => {
    await carregarDesempenhoDisciplinaAlunos();
  });
  selDiscDisciplina?.addEventListener("change", async () => {
    await carregarDesempenhoDisciplinaAlunos();
  });

    if (btnDiscPdf) {
      btnDiscPdf.addEventListener("click", async () => {
        const unidade = String(selDiscUnidade?.value || "").trim();
        const turma = String(selDiscTurma?.value || "").trim();
        const disciplinaId = String(selDiscDisciplina?.value || "").trim();
        if (!unidade || !turma || !disciplinaId) {
          alert("Selecione Unidade, Turma e Disciplina para exportar.");
          return;
        }
        await carregarDesempenhoDisciplinaAlunos();
        if (relatorioDiscPrint) {
          openPrintWindow(relatorioDiscPrint, "Desempenho por disciplina");
        } else {
          doPrint("print-disciplina");
        }
      });
    }

  if (tabBtns.length) {
    tabBtns.forEach(btn => {
      btn.addEventListener("click", async () => {
        serieAtual = btn.dataset.serie || "";
        setTabAtivo(serieAtual);
        await carregarComparativo();
        await carregarRanking();
      });
    });
  }

    if (btnPdf) {
      btnPdf.addEventListener("click", () => {
        const id = Number(selSimulado?.value || 0);
        if (!id) {
          alert("Selecione um simulado para exportar.");
          return;
        }
        if (relatorioPrint) {
          openPrintWindow(relatorioPrint, "Relatório");
        } else {
          doPrint("print-relatorio");
        }
      });
    }

  // init
  setTabAtivo("");
  await carregarUnidades();
  if (grafico || tbodyRanking) {
    await carregarComparativo();
    await carregarRanking();
  }
  await carregarUnidadesRelatorioAlunos();
  await carregarDisciplinasRelatorioAlunos();
  await carregarTurmasRelatorioAlunos();
  await carregarDesempenhoDisciplinaAlunos();
}

  // ==============================
  // ALUNO — LISTA DE SIMULADOS
  // ==============================
async function initSimuladosAluno(){
    const s = await ensureSession({ redirect:true });
    if (!s) return;
    if (s.perfil !== "aluno") return window.location.href = "dashboard.html";

    renderHeader(s.perfil);

    const tbody = document.querySelector("#tabelaSimuladosAluno tbody");
    const tabelaSimuladosAluno = document.getElementById("tabelaSimuladosAluno");
    if (tabelaSimuladosAluno) tabelaSimuladosAluno.classList.add("table-mobile");
    const infoTurma = document.getElementById("infoTurmaAluno");
    if (!tbody) return;

    async function carregar(){
      tbody.innerHTML = `<tr><td colspan="9">Carregando...</td></tr>`;
      try{
        const data = await api("/api/aluno/simulados");
        const rows = data.rows || [];
        if (infoTurma) infoTurma.textContent = data.turma ? `Turma: ${data.turma}` : "Turma: -";

        if (!rows.length){
          tbody.innerHTML = `<tr><td colspan="9">Nenhum simulado disponível.</td></tr>`;
          return;
        }

        tbody.innerHTML = rows.map(r => {
          const status = r.status_simulado || "Agendado";
          const statusClass = status === "Em andamento"
            ? "status-pill status-pill-live"
            : (status === "Finalizado"
              ? "status-pill status-pill-done"
              : (status === "Concluído"
                ? "status-pill status-pill-done"
                : (status === "Bloqueado" ? "status-pill status-pill-blocked" : "status-pill status-pill-soon")));
          const podeIniciar = !!r.pode_iniciar || (r.acao === "continuar");
          const acaoLabel = status === "Bloqueado"
            ? "Bloqueado"
            : (status === "Concluído"
              ? "Concluído"
              : (r.acao === "continuar" ? "Continuar" : "Iniciar"));
          const btnDisabled = podeIniciar ? "" : "disabled";
          const btnTitle = podeIniciar ? "" : (status === "Bloqueado" ? " title=\"Bloqueado\"" : " title=\"Fora do horario\"");
          const tentativaId = r.tentativa?.id || "";
          return `
            <tr>
              <td data-label="Avaliação">${escapeHtml(r.titulo)}</td>
              <td data-label="Unidade">${escapeHtml(r.unidade)}</td>
              <td data-label="Início">${escapeHtml(fmtDataHoraBr(r.inicio_em))}</td>
              <td data-label="Fim">${escapeHtml(fmtDataHoraBr(r.fim_em))}</td>
              <td data-label="Duração">${escapeHtml(r.duracao_min || 90)} min</td>
              <td data-label="Questões">${escapeHtml(r.num_questoes)}</td>
              <td data-label="Nota">${escapeHtml(r.valor_total)}</td>
              <td data-label="Status"><span class="${statusClass}">${escapeHtml(status)}</span></td>
              <td>
                <button class="btn" data-simulado="${r.id}" data-tentativa="${tentativaId}" ${btnDisabled}${btnTitle}>${acaoLabel}</button>
              </td>
            </tr>
          `;
        }).join("");

        // binds
        tbody.querySelectorAll("button[data-simulado]").forEach(btn => {
          if (btn.disabled) return;
          btn.addEventListener("click", async () => {
            const simuladoId = btn.getAttribute("data-simulado");
            try{
              const r = await api(`/api/aluno/simulados/${simuladoId}/iniciar`, { method:"POST" });
              if (r.finalizado){
                alert("Este simulado já foi finalizado.");
                await carregar();
                return;
              }
              const tentativaId = r.tentativaId;
              window.location.href = `simulado-realizar.html?tentativa=${encodeURIComponent(tentativaId)}`;
            }catch(e){
              alert(e.message || "Não foi possível iniciar.");
              await carregar();
            }
          });
        });
      }catch(e){
        tbody.innerHTML = `<tr><td colspan="8">${escapeHtml(e.message || "Erro ao carregar")}</td></tr>`;
      }
    }

    await carregar();
  }

  // ==============================
  // ALUNO — REALIZAR SIMULADO
  // ==============================
  async function initSimuladoRealizar(){
    const s = await ensureSession({ redirect:true });
    if (!s) return;
    if (s.perfil !== "aluno") return window.location.href = "dashboard.html";
    renderHeader(s.perfil);

    const params = new URLSearchParams(window.location.search);
    const tentativaId = params.get("tentativa");
    if (!tentativaId) return window.location.href = "simulados-aluno.html";

    const elTitulo = document.getElementById("simTitulo");
    const elUnidade = document.getElementById("simUnidade");
    const elTempo = document.getElementById("simTempo");
    const elAvisos = document.getElementById("simAvisos");
    const elProg = document.getElementById("simProgresso");
    const elQuestao = document.getElementById("boxQuestao");
    const elStart = document.getElementById("startOverlay");
    const elNav = document.getElementById("nav-botoes");

    let total = 0;
    let atual = 1;
    let timerInt = null;
    let iniciou = false;
    let bloqueioAviso = false;
    let bloqueioAntiFuga = false;
    let avisoEncerrado = false;

    function fmtNotaLocal(n){
      const v = Number(n || 0);
      return v.toFixed(1).replace(".", ",");
    }

    function fmt2(n){ return String(n).padStart(2,"0"); }
    function setProgresso(){
      if (!elProg) return;
      elProg.textContent = `${fmt2(atual)}/${fmt2(total)}`;
    }

    async function registrarAviso(motivo){
      if (bloqueioAviso || bloqueioAntiFuga) return;
      bloqueioAviso = true;
      try{
        const r = await api(`/api/aluno/tentativas/${tentativaId}/aviso`, { method:"POST", body:{ motivo } });
        const avisos = r.avisos ?? r.tentativa?.avisos;
        if (elAvisos) elAvisos.textContent = `Avisos: ${avisos}/3`;

        if (r.encerrado){
          finalizarTela(r.tentativa || r.tentativa?.tentativa || r.tentativa);
          if (!avisoEncerrado) {
            avisoEncerrado = true;
            alert("Avaliação encerrado por 3 avisos.");
          }
          return;
        }

        alert(`Atenção! Não saia do simulado. Aviso ${avisos}/3.`);
      }catch(e){
        // silencioso
      }finally{
        setTimeout(()=>{ bloqueioAviso = false; }, 800);
      }
    }

    function bindAntiFuga(){
      document.addEventListener("visibilitychange", () => {
        if (!iniciou) return;
        if (document.hidden) registrarAviso("troca_aba");
      });
      window.addEventListener("blur", () => {
        if (!iniciou) return;
        registrarAviso("perdeu_foco");
      });
      window.addEventListener("pagehide", () => {
        if (!iniciou) return;
        registrarAviso("saiu_pagina");
      });
      document.addEventListener("fullscreenchange", () => {
        if (!iniciou) return;
        if (!document.fullscreenElement) registrarAviso("saiu_tela_cheia");
      });
      window.addEventListener("beforeunload", (e) => {
        if (!iniciou) return;
        e.preventDefault();
        e.returnValue = "";
      });
    }

    function startTimer(terminaEm){
      if (!elTempo) return;
      const end = new Date(terminaEm.replace(" ","T"));
      if (Number.isNaN(end.getTime())) return;

      if (timerInt) clearInterval(timerInt);
      function tick(){
        const now = new Date();
        const diff = Math.floor((end - now) / 1000);
        if (diff <= 0){
          elTempo.textContent = "00:00";
          clearInterval(timerInt);
          timerInt = null;
          // força envio por tempo
          enviar("tempo");
          return;
        }
        const mm = Math.floor(diff / 60);
        const ss = diff % 60;
        elTempo.textContent = `${fmt2(mm)}:${fmt2(ss)}`;
      }

      tick();
      timerInt = setInterval(tick, 1000);
    }

    async function carregarInfo(){
      const r = await api(`/api/aluno/tentativas/${tentativaId}`);
      const t = r.tentativa;
      if (r.finalizado){
        finalizarTela(r.tentativa || r.tentativa?.tentativa || r.tentativa);
        return null;
      }
      total = t.total;
      if (elTitulo) elTitulo.textContent = t.titulo || "Avaliação";
      if (elUnidade) elUnidade.textContent = t.unidade || "";
      if (elAvisos) elAvisos.textContent = `Avisos: ${t.avisos}/3`;
      setProgresso();
      return t;
    }

    function finalizarTela(tent){
      const sess = getSessao() || {};
      bloqueioAntiFuga = true;
      if (timerInt) {
        clearInterval(timerInt);
        timerInt = null;
      }
      // tent pode vir de diferentes formatos
      const acertos = tent?.acertos ?? tent?.tentativa?.acertos;
      const nota = tent?.nota ?? tent?.tentativa?.nota;
      const status = tent?.status ?? tent?.tentativa?.status;
      const totalNum = Number(total || 0);
      const acertosNum = Number(acertos || 0);
      const pct = totalNum > 0 ? (acertosNum / totalNum) : 0;
      const mensagens = {
        perfeito: [
          "Resultado perfeito! Mantenha o foco e continue assim.",
          "Parabéns! Você dominou todo o conteúdo.",
          "Excelente desempenho! Continue nesse ritmo.",
          "Você acertou tudo! Orgulho total.",
          "Top demais! Continue buscando a excelência.",
        ],
        feliz: [
          "Boa! Você está no caminho certo. Continue evoluindo.",
          "Muito bem! Com um pouco mais de treino, você chega ao topo.",
          "Ótimo resultado! Continue praticando para melhorar ainda mais.",
          "Belo desempenho! Mantenha a constância.",
          "Você foi bem! Foque nos pontos que errou.",
        ],
        triste: [
          "Resultado de hoje é aprendizado para amanhã. Bora estudar mais e subir esse desempenho!",
          "Ainda não foi o resultado ideal, mas dá pra virar o jogo! Foco nos estudos que a melhora vem.",
          "Não desanime! Cada erro é uma chance de aprender. Estude mais um pouco e você vai evoluir na próxima avaliação.",
          "Use esse resultado como impulso pra crescer. A próxima avaliação é sua chance de mostrar evolução!",
          "Não foi como você esperava, mas faz parte do processo! Estudando um pouco mais, o resultado melhora rapidinho.",
        ],
      };
      const nivel = (totalNum > 0 && acertosNum === totalNum) ? "perfeito" : (pct >= 0.5 ? "feliz" : "triste");
      const emojis = { perfeito: "🎉", feliz: "😊", triste: "😕" };
      const titulos = { perfeito: "Excelente!", feliz: "Boa!", triste: "Vamos melhorar!" };
      const lista = mensagens[nivel] || mensagens.triste;
      const msg = lista[Math.floor(Math.random() * lista.length)];

      const box = document.getElementById("finalBox");
      if (box){
        box.style.display = "block";
        box.innerHTML = `
          <div class="sim-final-card">
            <div class="sim-final-head">
              <div class="sim-final-title">Resultado da avaliação</div>
              <div class="sim-final-sub">Avaliação: <b>${escapeHtml(document.getElementById("simTitulo")?.textContent || "-")}</b></div>
              <div class="sim-final-sub">Aluno: <b>${escapeHtml(sess.nome || "-")}</b></div>
              <div class="sim-final-status">Status: <b>${escapeHtml(status || "-")}</b></div>
            </div>

            <div class="sim-final-metrics">
              <div class="sim-final-box">
                <div class="sim-final-label">Acertos</div>
                <div class="sim-final-value">${escapeHtml(acertos ?? 0)}/${escapeHtml(total)}</div>
              </div>
              <div class="sim-final-box sim-final-box--nota">
                <div class="sim-final-label">Nota Final</div>
                <div class="sim-final-value">${escapeHtml(fmtNotaLocal(nota ?? 0))}</div>
              </div>
            </div>

            <div class="sim-final-motivation sim-final-motivation--${nivel}">
              <div class="sim-final-motivation-emoji">${emojis[nivel]}</div>
              <div>
                <div class="sim-final-motivation-title">${titulos[nivel]}</div>
                <div class="sim-final-motivation-text">${escapeHtml(msg)}</div>
              </div>
            </div>

            <div class="sim-final-disc" id="simFinalDisc"></div>

            <div class="sim-final-actions">
              <div class="sim-final-release">
                Sua prova ficará disponível para revisão 10 dias após a realização.
              </div>
              <a class="btn btn-secondary" href="simulados-aluno.html" style="text-decoration:none;">Voltar aos simulados</a>
              <a class="btn" href="dashboard.html" style="text-decoration:none;">Início</a>
            </div>
          </div>
        `;
      }
      if (elQuestao) elQuestao.style.display = "none";
      if (elNav) elNav.style.display = "none";
      document.getElementById("btnPrevQ")?.setAttribute("disabled","disabled");
      document.getElementById("btnNextQ")?.setAttribute("disabled","disabled");
      document.getElementById("btnEnviar")?.setAttribute("disabled","disabled");
      if (elStart) elStart.style.display = "none";
      carregarAcertosPorDisciplina();
    }

    async function carregarAcertosPorDisciplina(){
      const box = document.getElementById("simFinalDisc");
      if (!box) return;
      try{
        const r = await api(`/api/aluno/tentativas/${tentativaId}/disciplinas`);
        const rows = r.rows || [];
        if (!rows.length){
          box.innerHTML = "";
          return;
        }
        box.innerHTML = `
          <div class="sim-final-disc-title">Acertos por disciplina</div>
          <div class="sim-final-disc-list">
            ${rows.map(x => `
              <div class="sim-final-disc-item">
                <span class="sim-final-disc-name">${escapeHtml(x.disciplina || "-")}</span>
                <span class="sim-final-disc-value">${escapeHtml(x.acertos ?? 0)}/${escapeHtml(x.total ?? 0)}</span>
              </div>
            `).join("")}
          </div>
        `;
      }catch(e){
        box.innerHTML = "";
      }
    }

    async function carregarQuestao(n){
      const r = await api(`/api/aluno/tentativas/${tentativaId}/questoes/${n}`);
      if (r.finalizado){
        finalizarTela(r.tentativa);
        return;
      }

      total = r.progresso.total;
      atual = r.progresso.atual;
      setProgresso();
      const btnEnviar = document.getElementById("btnEnviar");
      const btnNext = document.getElementById("btnNextQ");
      if (btnEnviar) {
        btnEnviar.style.display = (atual === total) ? "inline-flex" : "none";
      }
      if (btnNext) {
        btnNext.style.display = (atual === total) ? "none" : "inline-flex";
      }

      const q = r.questao;
      const disc = q.disciplina_nome || q.materia || "";
      const discHtml = disc ? `<div class="q-meta">Disciplina: <b>${escapeHtml(disc)}</b></div>` : "";
      const imagemUrl = normalizeImageUrl(q.imagem_url);
      const img = imagemUrl ? `<div class="q-img"><img src="${escapeHtml(imagemUrl)}" alt="Imagem da questão" onerror="this.closest('.q-img')?.remove()" /></div>` : "";

      elQuestao.innerHTML = `
        ${discHtml}
        <div class="q-enunciado">${formatQuestionText(q.enunciado)}</div>
        ${img}
        <div class="q-opcoes">
          ${renderOpcao(q, 'A', q.alternativa_a)}
          ${renderOpcao(q, 'B', q.alternativa_b)}
          ${renderOpcao(q, 'C', q.alternativa_c)}
          ${renderOpcao(q, 'D', q.alternativa_d)}
          ${q.alternativa_e ? renderOpcao(q, 'E', q.alternativa_e) : ''}
        </div>
      `;

      elQuestao.querySelectorAll("input[name='opt']").forEach(inp => {
        inp.addEventListener("change", async () => {
          const marcada = inp.value;
          try{
            await api(`/api/aluno/tentativas/${tentativaId}/responder`, {
              method:"POST",
              body:{ questao_id: q.id, marcada }
            });
          }catch(e){
            alert(e.message || "Erro ao salvar resposta");
          }
        });
      });
    }

    function renderOpcao(q, letra, texto){
      const checked = q.marcada === letra ? "checked" : "";
      return `
        <label class="q-opt">
          <input type="radio" name="opt" value="${letra}" ${checked} />
          <span><b>${letra})</b> ${escapeHtml(texto)}</span>
        </label>
      `;
    }

    async function enviar(motivo){
      if (!confirm("Deseja enviar o simulado agora?")) {
        if (motivo === "tempo") {
          // se acabou o tempo, envia sem confirmação
        } else {
          return;
        }
      }
      try{
        bloqueioAntiFuga = true;
        if (timerInt) {
          clearInterval(timerInt);
          timerInt = null;
        }
        const r = await api(`/api/aluno/tentativas/${tentativaId}/enviar`, { method:"POST" });
        finalizarTela(r.tentativa);
      }catch(e){
        alert(e.message || "Erro ao enviar");
      }
    }

    // Botões navegação
    document.getElementById("btnPrevQ")?.addEventListener("click", async () => {
      if (atual > 1) {
        atual -= 1;
        await carregarQuestao(atual);
      }
    });
    document.getElementById("btnNextQ")?.addEventListener("click", async () => {
      if (atual < total) {
        atual += 1;
        await carregarQuestao(atual);
      }
    });
    document.getElementById("btnEnviar")?.addEventListener("click", async () => {
      await enviar("manual");
    });

    // Overlay iniciar (tela cheia)
    document.getElementById("btnStart")?.addEventListener("click", async () => {
      try{
        if (document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
        }
      }catch(_){ /* navegador pode bloquear */ }
      iniciou = true;
      if (elStart) elStart.style.display = "none";
      if (elQuestao) elQuestao.style.display = "block";
      if (elNav) elNav.style.display = "flex";

      const info = await carregarInfo();
      if (!info) return;
      startTimer(info.termina_em);
      bindAntiFuga();
      document.getElementById("btnPrevQ")?.removeAttribute("disabled");
      document.getElementById("btnNextQ")?.removeAttribute("disabled");
      document.getElementById("btnEnviar")?.removeAttribute("disabled");
      await carregarQuestao(1);
    });

    // Carrega informações iniciais (sem iniciar)
    await carregarInfo();
    setProgresso();
    if (elNav) elNav.style.display = "none";
    document.getElementById("btnPrevQ")?.setAttribute("disabled","disabled");
    document.getElementById("btnNextQ")?.setAttribute("disabled","disabled");
    document.getElementById("btnEnviar")?.setAttribute("disabled","disabled");
  }
  async function initSimuladoRevisao(){
    const s = await ensureSession({ redirect:true });
    if (!s) return;
    if (s.perfil !== "aluno") return window.location.href = "dashboard.html";

    renderHeader(s.perfil);

    const params = new URLSearchParams(window.location.search);
    const tentativaId = params.get("tentativa");
    if (!tentativaId) {
      window.location.href = "resultados.html";
      return;
    }

    const meta = document.getElementById("revisaoMeta");
    const questoesWrap = document.getElementById("revisaoQuestoes");
    if (!meta || !questoesWrap) return;

    function escapeAttrLocal(str) {
      return String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
    }

    function renderAlternativa(q, letra, texto){
      if (!String(texto || "").trim()) return "";
      const marcada = String(q.marcada || "").toUpperCase() === letra;
      const correta = String(q.correta || "").toUpperCase() === letra;
      const classes = [
        "rev-option",
        marcada ? "is-marked" : "",
        correta ? "is-correct" : ""
      ].filter(Boolean).join(" ");
      const badges = [
        marcada ? `<span class="rev-badge rev-badge-marked">Sua resposta</span>` : "",
        correta ? `<span class="rev-badge rev-badge-correct">Gabarito</span>` : ""
      ].join("");
      return `
        <div class="${classes}">
          <div class="rev-option-head">
            <b>${letra})</b>
            <span>${badges}</span>
          </div>
          <div>${escapeHtml(texto)}</div>
        </div>
      `;
    }

    function montarHtmlImpressaoRevisao(tentativa, questoes){
      return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(tentativa?.titulo || "Minha prova")}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: Arial, sans-serif; color:#111827; margin:0; padding:24px; }
    .wrap { max-width: 920px; margin: 0 auto; }
    .head { border:1px solid #cbd5e1; border-radius:14px; padding:18px; margin-bottom:18px; }
    .head h1 { margin:0 0 10px 0; font-size:24px; }
    .meta { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px 14px; font-size:14px; }
    .q { page-break-inside: avoid; border:1px solid #e5e7eb; border-radius:12px; padding:16px; margin-bottom:16px; }
    .q-title { font-size:16px; font-weight:700; line-height:1.5; margin-bottom:8px; }
    .q-disc { font-size:12px; text-transform:uppercase; color:#64748b; margin-bottom:8px; }
    .q-img img { max-width:100%; max-height:320px; object-fit:contain; margin:8px 0 12px; }
    .opt { border:1px solid #cbd5e1; border-radius:10px; padding:10px 12px; margin-bottom:8px; }
    .opt.marked { border-color:#2563eb; background:#eff6ff; }
    .opt.correct { border-color:#16a34a; background:#f0fdf4; }
    .badges { margin-left:10px; }
    .badge { display:inline-block; padding:2px 8px; border-radius:999px; font-size:11px; font-weight:700; margin-left:6px; }
    .badge.marked { background:#dbeafe; color:#1d4ed8; }
    .badge.correct { background:#dcfce7; color:#166534; }
    .result { margin-top:10px; font-size:13px; font-weight:700; }
    .result.ok { color:#166534; }
    .result.no { color:#b91c1c; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="head">
      <h1>${escapeHtml(tentativa?.titulo || "Minha prova")}</h1>
      <div class="meta">
        <div><b>Aluno:</b> ${escapeHtml(getSessao()?.nome || "-")}</div>
        <div><b>Turma:</b> ${escapeHtml(tentativa?.turma || "-")}</div>
        <div><b>Unidade:</b> ${escapeHtml(tentativa?.unidade || "-")}</div>
        <div><b>Data:</b> ${escapeHtml(fmtDataHoraBr(tentativa?.realizado_em || ""))}</div>
        <div><b>Acertos:</b> ${escapeHtml(tentativa?.acertos ?? 0)}/${escapeHtml(tentativa?.total ?? 0)}</div>
        <div><b>Nota:</b> ${escapeHtml(Number(tentativa?.nota ?? 0).toFixed(1).replace(".", ","))}</div>
      </div>
    </div>
    ${questoes.map((q) => `
      <div class="q">
        <div class="q-title">${q.ordem}. ${formatQuestionText(q.enunciado || "")}</div>
        ${(q.disciplina_nome || q.materia) ? `<div class="q-disc">${escapeHtml(q.disciplina_nome || q.materia || "")}</div>` : ""}
        ${(() => {
          const imagemUrl = normalizeImageUrl(q.imagem_url);
          return imagemUrl ? `<div class="q-img"><img src="${escapeAttrLocal(imagemUrl)}" alt="Imagem da questão ${q.ordem}" onerror="this.closest('.q-img')?.remove()" /></div>` : "";
        })()}
        ${[
          ["A", q.alternativa_a],
          ["B", q.alternativa_b],
          ["C", q.alternativa_c],
          ["D", q.alternativa_d],
          ["E", q.alternativa_e]
        ].filter(([, texto]) => String(texto || "").trim()).map(([letra, texto]) => {
          const marcada = String(q.marcada || "").toUpperCase() === letra;
          const correta = String(q.correta || "").toUpperCase() === letra;
          return `
            <div class="opt ${marcada ? "marked" : ""} ${correta ? "correct" : ""}">
              <b>${letra})</b> ${escapeHtml(texto)}
              <span class="badges">
                ${marcada ? `<span class="badge marked">Sua resposta</span>` : ""}
                ${correta ? `<span class="badge correct">Gabarito</span>` : ""}
              </span>
            </div>
          `;
        }).join("")}
        <div class="result ${Number(q.acertou) ? "ok" : "no"}">${Number(q.acertou) ? "Acertou" : "Errou"}</div>
      </div>
    `).join("")}
  </div>
</body>
</html>`;
    }

    try{
      const data = await api(`/api/aluno/tentativas/${tentativaId}/revisao`);
      const tent = data.tentativa || {};
      const questoes = data.questoes || [];
      const nota = Number(tent.nota ?? 0).toFixed(1).replace(".", ",");

      meta.innerHTML = `
        <div class="rev-head">
          <div>
            <div class="rev-title">${escapeHtml(tent.titulo || "Minha prova")}</div>
            <div class="rev-sub">Revisão liberada em ${escapeHtml(fmtDataHoraBr(tent.revisao_liberada_em || ""))}</div>
          </div>
          <div class="rev-actions">
            <button class="btn btn-secondary" id="btnImprimirRevisao" type="button">Imprimir / PDF</button>
            <a class="btn" href="resultados.html" style="text-decoration:none;">Voltar</a>
          </div>
        </div>
        <div class="rev-summary">
          <div class="rev-summary-card"><span>Aluno</span><b>${escapeHtml(s.nome || "-")}</b></div>
          <div class="rev-summary-card"><span>Turma</span><b>${escapeHtml(tent.turma || "-")}</b></div>
          <div class="rev-summary-card"><span>Unidade</span><b>${escapeHtml(tent.unidade || "-")}</b></div>
          <div class="rev-summary-card"><span>Realizada em</span><b>${escapeHtml(fmtDataHoraBr(tent.realizado_em || ""))}</b></div>
          <div class="rev-summary-card"><span>Acertos</span><b>${escapeHtml(tent.acertos ?? 0)}/${escapeHtml(tent.total ?? 0)}</b></div>
          <div class="rev-summary-card"><span>Nota</span><b>${escapeHtml(nota)}</b></div>
        </div>
      `;

      questoesWrap.innerHTML = questoes.map((q) => {
        const resultadoClass = Number(q.acertou) ? "is-correct" : "is-wrong";
        const resultadoText = Number(q.acertou) ? "Acertou" : "Errou";
        return `
          <article class="rev-question">
            <div class="rev-question-top">
              <div class="rev-question-title">${q.ordem}. ${formatQuestionText(q.enunciado || "")}</div>
              <span class="rev-result ${resultadoClass}">${resultadoText}</span>
            </div>
            ${(q.disciplina_nome || q.materia) ? `<div class="rev-question-disc">${escapeHtml(q.disciplina_nome || q.materia || "")}</div>` : ""}
            ${(() => {
              const imagemUrl = normalizeImageUrl(q.imagem_url);
              return imagemUrl ? `<div class="rev-question-image"><img src="${escapeAttrLocal(imagemUrl)}" alt="Imagem da questão ${q.ordem}" onerror="this.closest('.rev-question-image')?.remove()" /></div>` : "";
            })()}
            <div class="rev-options">
              ${renderAlternativa(q, "A", q.alternativa_a)}
              ${renderAlternativa(q, "B", q.alternativa_b)}
              ${renderAlternativa(q, "C", q.alternativa_c)}
              ${renderAlternativa(q, "D", q.alternativa_d)}
              ${renderAlternativa(q, "E", q.alternativa_e)}
            </div>
          </article>
        `;
      }).join("");

      document.getElementById("btnImprimirRevisao")?.addEventListener("click", () => {
        const html = montarHtmlImpressaoRevisao(tent, questoes);
        const w = window.open("", "_blank");
        if (!w) {
          alert("Não foi possível abrir a janela de impressão.");
          return;
        }
        w.document.open();
        w.document.write(html);
        w.document.close();
        w.onload = () => {
          w.focus();
          w.print();
        };
      });
    }catch(e){
      const liberacao = e?.data?.revisao_liberada_em
        ? `Liberação prevista para ${fmtDataHoraBr(e.data.revisao_liberada_em)}.`
        : "";
      meta.innerHTML = `
        <div class="notice">
          <strong>Revisão indisponível.</strong><br>
          ${escapeHtml(e.message || "Não foi possível carregar sua prova.")}
          ${liberacao ? `<br>${escapeHtml(liberacao)}` : ""}
        </div>
        <div style="margin-top:12px;">
          <a class="btn" href="resultados.html" style="text-decoration:none;">Voltar aos resultados</a>
        </div>
      `;
      questoesWrap.innerHTML = "";
    }
  }
async function initQuestoes(){
  const s = await ensureSession({ redirect:true });
  if (!s) return;
  if (s.perfil !== "admin" && s.perfil !== "professor") return window.location.href="dashboard.html";

  renderHeader(s.perfil);

  const tbody = document.querySelector("#tabelaQuestoes tbody");
  if (!tbody) return;
function limparPrefixoAlternativa(txt){
  return (txt || "").replace(/^\s*[A-E]\s*[\)\.\:\-]\s*/i, "").trim();
}
function aplicarAlternativasColadas(texto){
  const linhasBrutas = (texto || "").split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (!linhasBrutas.length) return { ok:false, msg:"Cole A, B, C, D (e opcionalmente E)." };
  const porLetra = {};
  const emOrdem = [];
  linhasBrutas.forEach(l => {
    const m = l.match(/^\s*([A-Ea-e])\s*[\)\.\:\-]\s*(.+)$/);
    if (m) {
      porLetra[m[1].toUpperCase()] = m[2].trim();
    } else {
      emOrdem.push(limparPrefixoAlternativa(l));
    }
  });
  const a = porLetra.A || emOrdem[0] || "";
  const b = porLetra.B || emOrdem[1] || "";
  const c = porLetra.C || emOrdem[2] || "";
  const d = porLetra.D || emOrdem[3] || "";
  const e = porLetra.E || emOrdem[4] || "";
  if (!a || !b || !c || !d) {
    return { ok:false, msg:"Cole no formato:\nA) ...\nB) ...\nC) ...\nD) ...\nE) ..." };
  }
  return { ok:true, a, b, c, d, e };
}
function formatarNomeCurto(nome){
  const partes = String(nome || "").trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return "-";
  if (partes.length === 1) return partes[0];
  return `${partes[0]} ${partes[1]}`;
}
let disciplinasModalCache = [];
function normalizarNomeDisciplina(nome){
  return (nome || "")
    .toString()
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function garantirModalQuestao(){
  if (document.getElementById("modalBackdropQuestao")) return;

  const backdrop = document.createElement("div");
  backdrop.className = "modal-backdrop";
  backdrop.id = "modalBackdropQuestao";
  backdrop.innerHTML = `
    <div class="modal" style="max-width:880px;">
      <div class="modal-header">
        <span id="tituloModalQuestao">Nova Questão</span>
        <button class="btn-sm" id="fecharModalQuestao" type="button">X</button>
      </div>

      <div class="modal-body">
        <div class="form-grid">
          <div class="field" style="grid-column:1/-1;">
            <label>Enunciado</label>
            <textarea id="qEnunciado" rows="4" placeholder="Digite o enunciado..."></textarea>
          </div>

          <div class="field" style="grid-column:1/-1;">
            <label>Imagem (opcional)</label>
            <input type="file" id="qImagem" accept="image/*" />
            <div id="qPreviewWrap" class="cq-preview-wrap">
              <img id="qPreview" class="cq-thumb" alt="Pré-visualização da imagem" />
              <div style="font-size:12px;opacity:.85;margin-top:6px;">Clique na imagem para ampliar</div>
            </div>
          </div>

          <div class="field" style="grid-column:1/-1;">
            <label>Disciplina</label>
            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
              <select id="qDisciplinaModal" style="flex:1; min-width:240px;">
                <option value="">Carregando...</option>
              </select>
              <button type="button" class="btn-sm" id="qCadastrarDisciplina">Cadastrar</button>
            </div>
            <small style="opacity:.8;">Se não existir na lista, clique em no botão Cadastrar.</small>
          </div>

          <div class="field">
            <label>Curso</label>
            <select id="qCursoModal">
              <option value="">Selecione...</option>
              <option value="AGRONEGOCIO">AGRONEGOCIO</option>
              <option value="AGROPECUARIA">AGROPECUARIA</option>
              <option value="AGROECOLOGIA">AGROECOLOGIA</option>
              <option value="ADMINISTRAÇÃO">ADMINISTRAÇÃO</option>
              <option value="INFORMATICA">INFORMATICA</option>
              <option value="MARLKENTIG">MARLKENTIG</option>
              <option value="REDES DE COMPUTADORES">REDES DE COMPUTADORES</option>
            </select>
          </div>

          <div class="field">
            <label>Série</label>
            <select id="qSerieModal">
              <option value="">Carregando...</option>
            </select>
          </div>

          <div class="field">
            <label>Unidade</label>
            <select id="qUnidadeModal">
              <option value="">Carregando...</option>
            </select>
          </div>

          <div class="field" style="grid-column:1/-1;">
            <label><b>Colar alternativas (opcional)</b></label>
            <textarea id="qColarAlternativas" rows="4" placeholder="Cole A, B, C, D, E de uma vez..."></textarea>
            <div style="display:flex; gap:10px; justify-content:flex-end; margin-top:8px;">
              <button type="button" class="btn-sm" id="qAplicarAlternativas">Aplicar</button>
              <button type="button" class="btn-sm" id="qLimparAlternativas">Limpar</button>
            </div>
          </div>

          <div class="field">
            <label>Alternativa A</label>
            <input id="qA" />
          </div>
          <div class="field">
            <label>Alternativa B</label>
            <input id="qB" />
          </div>
          <div class="field">
            <label>Alternativa C</label>
            <input id="qC" />
          </div>
          <div class="field">
            <label>Alternativa D</label>
            <input id="qD" />
          </div>
          <div class="field">
            <label>Alternativa E (opcional)</label>
            <input id="qE" />
          </div>

          <div class="field">
            <label>Correta</label>
            <select id="qCorreta">
              <option value="A">A</option>
              <option value="B">B</option>
              <option value="C">C</option>
              <option value="D">D</option>
              <option value="E">E</option>
            </select>
          </div>

          <div class="field">
            <label>Ano</label>
            <input id="qAno" readonly />
          </div>
        </div>

        <div class="modal-actions">
          <button class="btn btn-secondary" id="cancelarModalQuestao" type="button">Cancelar</button>
          <button class="btn" id="salvarModalQuestao" type="button">Salvar</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(backdrop);

  document.getElementById("fecharModalQuestao").onclick = fecharModalQuestao;
  document.getElementById("cancelarModalQuestao").onclick = fecharModalQuestao;
  document.getElementById("salvarModalQuestao").onclick = salvarQuestaoModal;
  document.getElementById("qCadastrarDisciplina").onclick = cadastrarDisciplinaModal;
  document.getElementById("qAplicarAlternativas").onclick = () => {
    const texto = document.getElementById("qColarAlternativas").value || "";
    const res = aplicarAlternativasColadas(texto);
    if (!res.ok) return alert(res.msg);
    document.getElementById("qA").value = res.a;
    document.getElementById("qB").value = res.b;
    document.getElementById("qC").value = res.c;
    document.getElementById("qD").value = res.d;
    document.getElementById("qE").value = res.e || "";
  };
  document.getElementById("qLimparAlternativas").onclick = () => {
    document.getElementById("qColarAlternativas").value = "";
    ["qA","qB","qC","qD","qE"].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.value = "";
    });
  };
  const qImagem = document.getElementById("qImagem");
  const qPreview = document.getElementById("qPreview");
  const qPreviewWrap = document.getElementById("qPreviewWrap");
  if (qPreviewWrap) qPreviewWrap.style.display = "none";
  if (qImagem) {
    qImagem.addEventListener("change", () => {
      const file = qImagem.files?.[0];
      if (!file) {
        if (qPreviewWrap) qPreviewWrap.style.display = "none";
        if (qPreview) qPreview.src = "";
        return;
      }
      const url = URL.createObjectURL(file);
      if (qPreview) qPreview.src = url;
      if (qPreviewWrap) qPreviewWrap.style.display = "block";
    });
  }
  carregarDisciplinasModal();
  carregarSeriesModal();
  carregarUnidadesModal();
}

function abrirModalQuestao(titulo){
  garantirModalQuestao();
  document.getElementById("tituloModalQuestao").innerText = titulo;
  document.getElementById("modalBackdropQuestao").style.display = "flex";
}

function fecharModalQuestao(){
  const bd = document.getElementById("modalBackdropQuestao");
  if (bd) bd.style.display = "none";
}
let editQuestaoId = null;

async function carregarDisciplinasModal(){
  const sel = document.getElementById("qDisciplinaModal");
  if (!sel) return;
  sel.innerHTML = `<option value="">Carregando...</option>`;
  try{
    const r = await api("/api/disciplinas");
    const list = (r && Array.isArray(r.disciplinas)) ? r.disciplinas : [];
    disciplinasModalCache = list;
    if (!list.length){
      sel.innerHTML = `<option value="">Nenhuma cadastrada</option>`;
      return;
    }
    sel.innerHTML = `<option value="">Selecione...</option>` +
      list.map(d => `<option value="${d.id}">${escapeHtml(d.nome)}</option>`).join("");
  }catch(e){
    sel.innerHTML = `<option value="">Erro ao carregar</option>`;
  }
}

async function cadastrarDisciplinaModal(){
  const nome = prompt("Nome da disciplina:");
  if (!nome) return;
  const nomeLimpo = nome.trim();
  if (!nomeLimpo) return;

  const sel = document.getElementById("qDisciplinaModal");
  const alvo = normalizarNomeDisciplina(nomeLimpo);
  const existente = (disciplinasModalCache || []).find(d => normalizarNomeDisciplina(d.nome) === alvo);
  if (existente){
    alert("Disciplina já cadastrada.");
    if (sel) sel.value = String(existente.id);
    return;
  }

  try{
    const r = await api("/api/disciplinas", { method:"POST", body:{ nome: nomeLimpo } });
    const novoId = r?.id || r?.disciplina_id || r?.disciplina?.id;
    await carregarDisciplinasModal();
    if (sel && novoId) sel.value = String(novoId);
  }catch(e){
    alert(e.message || "Erro ao cadastrar disciplina.");
  }
}

async function carregarSeriesModal(){
  const sel = document.getElementById("qSerieModal");
  if (!sel) return;
  sel.innerHTML = `<option value="">Carregando...</option>`;
  try{
    const r = await api("/api/admin/turmas-ano-atual");
    const turmas = r.turmas || [];
    if (!turmas.length){
      sel.innerHTML = `<option value="">Nenhuma turma</option>`;
      return;
    }
    sel.innerHTML = `<option value="">Selecione...</option>` +
      turmas.map(t => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join("");
  }catch(e){
    sel.innerHTML = `<option value="">Erro ao carregar</option>`;
  }
}

async function carregarUnidadesModal(){
  const sel = document.getElementById("qUnidadeModal");
  if (!sel) return;
  sel.innerHTML = `<option value="">Carregando...</option>`;
  try{
    const ano = Number(document.getElementById("qAno")?.value || anoAtual());
    const r = await api(`/api/admin/relatorios/unidades?ano=${encodeURIComponent(ano)}`);
    const unidades = r.unidades || [];
    if (!unidades.length){
      sel.innerHTML = `<option value="">Nenhuma unidade</option>`;
      return;
    }
    sel.innerHTML = `<option value="">Selecione...</option>` +
      unidades.map(u => `<option value="${escapeHtml(u)}">${escapeHtml(u)}</option>`).join("");
  }catch(e){
    sel.innerHTML = `<option value="">Erro ao carregar</option>`;
  }
}

function preencherQuestaoForm(q){
  document.getElementById("qAno").value = String(q.ano || anoAtual());
  document.getElementById("qEnunciado").value = q.enunciado || "";
  const qImagem = document.getElementById("qImagem");
  const qPreview = document.getElementById("qPreview");
  const qPreviewWrap = document.getElementById("qPreviewWrap");
  if (qImagem) qImagem.value = "";
  const imagemAtual = normalizeImageUrl(q.imagem_url, { allowObjectUrl: true });
  if (qPreview) qPreview.src = imagemAtual;
  if (qPreviewWrap) qPreviewWrap.style.display = imagemAtual ? "block" : "none";
  const qColar = document.getElementById("qColarAlternativas");
  if (qColar) qColar.value = "";
  const selDisc = document.getElementById("qDisciplinaModal");
  if (selDisc) selDisc.value = q.disciplina_id ? String(q.disciplina_id) : "";
  const elCurso = document.getElementById("qCursoModal");
  if (elCurso) elCurso.value = q.curso || "";
  const elSerie = document.getElementById("qSerieModal");
  if (elSerie) elSerie.value = q.serie || "";
  const elUnidade = document.getElementById("qUnidadeModal");
  if (elUnidade) elUnidade.value = q.unidade || "";
  document.getElementById("qA").value = q.alternativa_a || "";
  document.getElementById("qB").value = q.alternativa_b || "";
  document.getElementById("qC").value = q.alternativa_c || "";
  document.getElementById("qD").value = q.alternativa_d || "";
  document.getElementById("qE").value = q.alternativa_e || "";
  document.getElementById("qCorreta").value = (q.correta || "A").toUpperCase();
}

async function salvarQuestaoModal(){
  const ano = Number(document.getElementById("qAno").value || anoAtual());
  const enunciado = document.getElementById("qEnunciado").value.trim();
  const disciplina_id = String(document.getElementById("qDisciplinaModal")?.value || "").trim();
  const curso = String(document.getElementById("qCursoModal")?.value || "").trim();
  const serie = String(document.getElementById("qSerieModal")?.value || "").trim();
  const unidade = String(document.getElementById("qUnidadeModal")?.value || "").trim();

  const alternativa_a = document.getElementById("qA").value.trim();
  const alternativa_b = document.getElementById("qB").value.trim();
  const alternativa_c = document.getElementById("qC").value.trim();
  const alternativa_d = document.getElementById("qD").value.trim();
  const alternativa_e = document.getElementById("qE").value.trim();
  const correta = document.getElementById("qCorreta").value;

  if (!enunciado) {
    alert("Informe o enunciado da questão.");
    document.getElementById("qEnunciado")?.focus();
    return;
  }
  if (!disciplina_id) {
    alert("Selecione a disciplina antes de salvar a questão.");
    document.getElementById("qDisciplinaModal")?.focus();
    return;
  }
  if (!curso) {
    alert("Selecione o curso da questão.");
    document.getElementById("qCursoModal")?.focus();
    return;
  }
  if (!alternativa_a || !alternativa_b || !alternativa_c || !alternativa_d) {
    alert("Preencha as alternativas A, B, C e D.");
    (!alternativa_a ? document.getElementById("qA")
      : !alternativa_b ? document.getElementById("qB")
      : !alternativa_c ? document.getElementById("qC")
      : document.getElementById("qD"))?.focus();
    return;
  }
  if (!correta) {
    alert("Selecione a alternativa correta.");
    document.getElementById("qCorreta")?.focus();
    return;
  }

  // upload de imagem (opcional)
  let imagem_url = null;
  const qPreview = document.getElementById("qPreview");
  if (qPreview?.src) imagem_url = normalizeImageUrl(qPreview.src);
  const file = document.getElementById("qImagem")?.files?.[0];
  if (file) {
    const fd = new FormData();
    fd.append("imagem", file);
    try{
      const up = await fetch("/api/upload/questao-imagem", { method: "POST", body: fd });
      const data = await up.json().catch(() => ({}));
      if (!up.ok || !data.ok || !data.url) {
        alert(data.msg || data.erro || "Falha no upload da imagem.");
        return;
      }
      imagem_url = data.url;
    }catch(e){
      alert(e.message || "Erro ao enviar imagem.");
      return;
    }
  }

  const payload = {
    ano,
    enunciado,
    alternativa_a, alternativa_b, alternativa_c, alternativa_d,
    alternativa_e: alternativa_e || null,
    correta,
    disciplina_id: disciplina_id || null,
    materia: null,
    tags: null,
    curso: curso || null,
    serie: serie || null,
    unidade: unidade || null,
    imagem_url: imagem_url || null
  };

  try{
    if (!editQuestaoId) {
      await api("/api/questoes", { method:"POST", body: payload });
    } else {
      await api(`/api/questoes/${editQuestaoId}`, { method:"PUT", body: payload });
    }
    fecharModalQuestao();
    page = 1;
    await carregar();
  } catch(e){
    alert(e.message || "Erro ao salvar questão.");
  }
}

  let page = 1;
  let limit = Number(document.getElementById("selectPorPaginaQ")?.value || 20);
  let lastTotalQ = 0;
  let search = "";
  const ano = anoAtual();

  async function carregar(){
    const qs = new URLSearchParams({
      ano: String(ano),
      all_anos: "1",
      search,
      page: String(page),
      limit: String(limit)
    });
    const r = await api(`/api/questoes?${qs.toString()}`);
    lastTotalQ = Number(r.total || 0);
    const totalEl = document.getElementById("infoTotalQuestoes");
    if (totalEl) totalEl.innerText = `Total: ${lastTotalQ}`;
    renderTabela(r.rows || []);
    atualizarPaginacao(r.total);
  }

  function renderTabela(rows){
    tbody.innerHTML = "";
    rows.forEach(q=>{
      const podeExcluirQuestao = s.perfil === "admin" || String(q.criada_por_matricula || "").trim() === String(s.matricula || "").trim();
      const tr = document.createElement("tr");
      const tabelaQ = document.getElementById("tabelaQuestoes");
      if (tabelaQ) tabelaQ.classList.add("table-mobile");
      tr.innerHTML = `
        <td data-label="Enunciado">${(q.enunciado||"").slice(0,80)}${(q.enunciado||"").length>80?"...":""}</td>
        <td data-label="Correta">${q.correta}</td>
        <td data-label="Matéria">${q.disciplina_nome || q.materia || ""}</td>
        <td data-label="Cadastrada por">${escapeHtml(formatarNomeCurto(q.professor_nome))}</td>
        <td>
          <div class="acoes-cell">
            ${actionBtn({ label: "Editar", icon: "edit", cls: "btn-neutral", onclick: `editarQuestao(${q.id})` })}
            ${podeExcluirQuestao ? actionBtn({ label: "Excluir", icon: "trash", cls: "btn-danger", onclick: `excluirQuestao(${q.id})` }) : ""}
          </div>
        </td>
      `;
      tbody.appendChild(tr);
    });
  }

  function atualizarPaginacao(total){
    const totalPaginas = Math.max(1, Math.ceil(total/limit));
    document.getElementById("infoPaginaQ").innerText = `Página ${page} de ${totalPaginas}`;
    document.getElementById("btnPrevQ").disabled = page<=1;
    document.getElementById("btnPrimeiraQ").disabled = page<=1;
    document.getElementById("btnNextQ").disabled = page>=totalPaginas;
    document.getElementById("btnUltimaQ").disabled = page>=totalPaginas;
  }

  // busca
  let tmr=null;
  document.getElementById("buscaQuestao")?.addEventListener("input", (e)=>{
    clearTimeout(tmr);
    tmr=setTimeout(()=>{
      search = e.target.value || "";
      page = 1;
      carregar();
    },200);
  });


  // paginação
  document.getElementById("selectPorPaginaQ")?.addEventListener("change",(e)=>{
    limit = Number(e.target.value||20);
    page=1;
    carregar();
  });
  document.getElementById("btnPrimeiraQ")?.addEventListener("click",()=>{ page=1; carregar(); });
  document.getElementById("btnPrevQ")?.addEventListener("click",()=>{ page--; carregar(); });
  document.getElementById("btnNextQ")?.addEventListener("click",()=>{ page++; carregar(); });
  document.getElementById("btnUltimaQ")?.addEventListener("click",()=>{
    const totalPaginas = Math.max(1, Math.ceil(lastTotalQ / limit));
    page = totalPaginas;
    carregar();
  });

  // placeholders (na próxima mensagem eu te mando o modal completo)
  window.editarQuestao = async (id) => {
  try{
    const r = await api(`/api/questoes/${id}`);
    editQuestaoId = id;
    abrirModalQuestao("Editar Questão"); // cria o modal primeiro
preencherQuestaoForm(r.questao);
  } catch(e){
    alert(e.message || "Erro ao abrir questão.");
  }
};
  window.excluirQuestao = async (id)=> {
    if(!confirm("Excluir questão?")) return;
    try{
      await api(`/api/questoes/${id}`, { method:"DELETE" });
      carregar();
    }catch(e){
      alert(e.message || "Você não pode apagar questões de outro professor.");
    }
  };

  document.getElementById("btnNovaQuestao")?.addEventListener("click", ()=>{
  editQuestaoId = null;
  abrirModalQuestao("Nova Questão"); // cria o modal primeiro
  preencherQuestaoForm({ ano: anoAtual(), correta: "A" });
});

  await carregar();
}

// ==============================
// LIBERACOES (ADMIN / PROFESSOR)
// ==============================
async function initLiberacoes(){
  const s = await ensureSession({ redirect:true });
  if (!s) return;
  if (s.perfil !== "admin" && s.perfil !== "professor") {
    return window.location.href = "dashboard.html";
  }

  renderHeader(s.perfil);

  const tbody = document.querySelector("#tabelaLiberacoes tbody");
  if (!tbody) return;

  function motivoLabel(m){
    if (m === "avisos") return "Avisos";
    if (m === "tempo") return "Tempo";
    return m || "-";
  }

  async function carregar(){
    tbody.innerHTML = `<tr><td colspan="7">Carregando...</td></tr>`;
    try{
      const r = await api("/api/admin/liberacoes");
      const rows = r.rows || [];
      if (!rows.length){
        tbody.innerHTML = `<tr><td colspan="7">Nenhuma liberação pendente.</td></tr>`;
        return;
      }

      tbody.innerHTML = rows.map(x => `
        <tr>
          <td data-label="Aluno">${escapeHtml(x.aluno_nome || "-")}</td>
          <td data-label="Matricula">${escapeHtml(x.aluno_matricula || "-")}</td>
          <td data-label="Avaliação">${escapeHtml(x.titulo || "-")}</td>
          <td data-label="Turma">${escapeHtml(x.turma || "-")}</td>
          <td data-label="Motivo">${escapeHtml(motivoLabel(x.bloqueado_motivo))}</td>
          <td data-label="Bloqueado em">${escapeHtml(fmtDataHoraBr(x.bloqueado_em))}</td>
          <td data-label="Acoes">
            ${actionBtn({ label: "Liberar", icon: "check", cls: "btn-success", attrs: `data-id="${x.id}"` })}
          </td>
        </tr>
      `).join("");

      tbody.querySelectorAll("button[data-id]").forEach(btn => {
        btn.addEventListener("click", async () => {
          const id = btn.getAttribute("data-id");
          if (!id) return;
          if (!confirm("Liberar este aluno para refazer o simulado?")) return;
          try{
            await api(`/api/admin/liberacoes/${id}/liberar`, { method:"POST" });
            await carregar();
          }catch(e){
            alert(e.message || "Erro ao liberar.");
          }
        });
      });
    }catch(e){
      tbody.innerHTML = `<tr><td colspan="7">${escapeHtml(e.message || "Erro ao carregar")}</td></tr>`;
    }
  }

  await carregar();
}

// ==============================
// GRAFICOS (ADMIN / PROFESSOR)
// ==============================
async function initGraficos(){
  const s = await ensureSession({ redirect:true });
  if (!s) return;
  if (s.perfil !== "admin" && s.perfil !== "professor") {
    return window.location.href = "dashboard.html";
  }

  renderHeader(s.perfil);

  const grafico = document.getElementById("graficoSerie");
  const tabsWrap = document.getElementById("grafSeriesTabs");
  const tbodyRanking = document.getElementById("tbodyRanking");
  const selUnidade = document.getElementById("fGrafUnidade");
  const ano = anoAtual();
  let serieAtual = "";

  function setTabAtivo(val){
    Array.from(tabsWrap?.querySelectorAll(".tab-btn") || []).forEach((b) => {
      b.classList.toggle("ativo", b.dataset.serie === val);
    });
  }

  function fmtNota(n){
    const v = Number(n || 0);
    return v.toFixed(1).replace(".", ",");
  }

  function renderGrafico(rows){
    if (!grafico) return;
    if (!rows || !rows.length){
      grafico.innerHTML = `<div class="grafico-empty">Sem dados para exibir.</div>`;
      return;
    }

    const max = Math.max(...rows.map(r => Number(r.media_nota ?? r.media ?? 0)), 0.01);
    const cores = [
      "#1E3A8A",
      "#0F766E",
      "#B45309",
      "#7C3AED",
      "#BE185D",
      "#15803D",
      "#B91C1C",
      "#0369A1",
    ];

    grafico.innerHTML = rows.map((r, idx) => {
      const pct = Math.max(0, Math.min(100, (Number(r.media_nota ?? r.media ?? 0) / max) * 100));
      const cor = cores[idx % cores.length];
      return `
        <div class="bar-row">
          <div class="bar-label">${escapeHtml(r.turma || "-")}</div>
          <div class="bar-track"><div class="bar-fill" style="width:${pct}%; background:${cor};"></div></div>
          <div class="bar-value">${escapeHtml(fmtNota(r.media_nota ?? r.media))}</div>
        </div>
      `;
    }).join("");
  }

  async function carregarComparativo(){
    if (!grafico) return;
    grafico.innerHTML = `<div class="grafico-empty">Carregando...</div>`;

    const unidade = String(selUnidade?.value || "").trim();
    const qs = new URLSearchParams({ ano: String(ano), serie: serieAtual });
    if (unidade) qs.set("unidade", unidade);

    try{
      const r = await api(`/api/admin/relatorios/comparativo-series?${qs.toString()}`);
      renderGrafico((r.rows || []).slice(0, 60));
    }catch(e){
      grafico.innerHTML = `<div class="grafico-empty">${escapeHtml(e.message || "Erro ao carregar gráfico.")}</div>`;
    }
  }

  async function carregarRanking(){
    if (!tbodyRanking) return;
    tbodyRanking.innerHTML = `<tr><td colspan="4">Carregando...</td></tr>`;

    const unidade = String(selUnidade?.value || "").trim();
    const qs = new URLSearchParams({ ano: String(ano), serie: serieAtual });
    if (unidade) qs.set("unidade", unidade);

    try{
      const r = await api(`/api/admin/relatorios/ranking?${qs.toString()}`);
      const rows = r.rows || [];
      if (!rows.length){
        tbodyRanking.innerHTML = `<tr><td colspan="4">Sem dados.</td></tr>`;
        return;
      }
      tbodyRanking.innerHTML = rows.map(x => `
        <tr>
          <td>${escapeHtml(x.nome || "-")}</td>
          <td>${escapeHtml(x.turma || "-")}</td>
          <td>${escapeHtml(x.curso || "-")}</td>
          <td>${escapeHtml(fmtNota(x.media))}</td>
        </tr>
      `).join("");
    }catch(e){
      tbodyRanking.innerHTML = `<tr><td colspan="4">${escapeHtml(e.message || "Erro ao carregar ranking.")}</td></tr>`;
    }
  }

  async function carregarUnidades(){
    if (!selUnidade) return;
    selUnidade.innerHTML = `<option value="">Carregando...</option>`;
    try{
      const r = await api(`/api/admin/relatorios/unidades?ano=${encodeURIComponent(ano)}`);
      const unidades = r.unidades || [];
      selUnidade.innerHTML = `<option value="">Todas</option>` +
        unidades.map(u => `<option value="${escapeHtml(u)}">${escapeHtml(u)}</option>`).join("");
    }catch(e){
      selUnidade.innerHTML = `<option value="">Erro ao carregar</option>`;
    }
  }

  async function carregarSeriesTabs(){
    if (!tabsWrap) return;
    tabsWrap.innerHTML = `<button class="tab-btn ativo" data-serie="">Todas</button>`;
    try{
      const r = await api(`/api/admin/turmas-ano-atual`);
      const turmas = Array.isArray(r.turmas) ? r.turmas.map(t => String(t || "").trim()).filter(Boolean) : [];
      tabsWrap.innerHTML =
        `<button class="tab-btn ativo" data-serie="">Todas</button>` +
        turmas.map(t => `<button class="tab-btn" data-serie="${escapeAttr(t)}">${escapeHtml(t)}</button>`).join("");
      setTabAtivo(serieAtual);
    }catch(_){
      tabsWrap.innerHTML = `<button class="tab-btn ativo" data-serie="">Todas</button>`;
    }
  }

  selUnidade?.addEventListener("change", async () => {
    await carregarComparativo();
    await carregarRanking();
  });

  tabsWrap?.addEventListener("click", async (e) => {
    const btn = e.target.closest(".tab-btn");
    if (!btn) return;
    serieAtual = btn.dataset.serie || "";
    setTabAtivo(serieAtual);
    await carregarComparativo();
    await carregarRanking();
  });

  setTabAtivo("");
  await carregarUnidades();
  await carregarSeriesTabs();
  await carregarComparativo();
  await carregarRanking();
}
async function initSimulados(){
  const s = await ensureSession({ redirect:true });
  if (!s) return;

  if (s.perfil !== "admin" && s.perfil !== "professor") {
    window.location.href = "dashboard.html";
    return;
  }

  renderHeader(s.perfil);
  renderActionLegend([
    { label: "Abrir", icon: "open" },
    { label: "Editar", icon: "edit" },
    { label: "Replicar", icon: "copy" },
    { label: "Reaplicar", icon: "reset" },
    { label: "Excluir", icon: "trash" }
  ], document.querySelector(".panel-body"), ".alunos-topbar", "before");

  const tbody = document.querySelector("#tabelaSimulados tbody");
  if (!tbody) return;

  // cache da lista (pra editar sem rota GET por id)
  let simuladosCache = [];

  // ---------- Replicar (modal) ----------
  function ensureModalReplicar(){
    if (document.getElementById("modalBackdropReplicar")) return;

    const backdrop = document.createElement("div");
    backdrop.id = "modalBackdropReplicar";
    backdrop.className = "modal-backdrop";
    backdrop.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true">
        <div class="modal-header">
          <span>REPLICAR SIMULADO</span>
          <button class="btn-close" id="btnFecharReplicar" type="button" aria-label="Fechar">X</button>
        </div>
        <div class="modal-body">
          <div id="replicarErro" style="display:none; padding:10px; border-radius:10px; background:#FEE2E2; border:1px solid #FCA5A5; color:#991B1B; font-weight:800; margin-bottom:12px;"></div>

          <div style="padding:10px; border-radius:10px; background:#EEF2FF; border:1px solid #D6E0FF; margin-bottom:12px;">
            <div><b>Avaliação:</b> <span id="replicarTitulo"></span></div>
            <div><b>Turma atual:</b> <span id="replicarTurmaAtual"></span></div>
          </div>

          <div class="field">
            <label for="replicarTurma">Selecione a nova turma</label>
            <select id="replicarTurma" style="width:100%; padding:10px; border-radius:10px; border:1px solid #D6E0FF;"></select>
            <small style="display:block; margin-top:6px; opacity:.85;">
              As turmas são buscadas automaticamente do cadastro de alunos (ano atual).
            </small>
          </div>

          <div style="display:flex; gap:10px; justify-content:flex-end; margin-top:16px;">
            <button class="btn-sm" id="btnCancelarReplicar">Cancelar</button>
            <button class="btn-sm" id="btnConfirmarReplicar" style="background:#1E3A8A;color:#fff;border:1px solid #1E3A8A;">Replicar</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    function fechar(){
      backdrop.style.display = "none";
    }
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) fechar();
    });
    backdrop.querySelector("#btnFecharReplicar").addEventListener("click", fechar);
    backdrop.querySelector("#btnCancelarReplicar").addEventListener("click", fechar);
  }

  async function abrirModalReplicar(simuladoId){
    ensureModalReplicar();

    const backdrop = document.getElementById("modalBackdropReplicar");
    const elErro = document.getElementById("replicarErro");
    const elTitulo = document.getElementById("replicarTitulo");
    const elTurmaAtual = document.getElementById("replicarTurmaAtual");
    const selTurma = document.getElementById("replicarTurma");
    const btnOk = document.getElementById("btnConfirmarReplicar");

    // reset UI
    elErro.style.display = "none";
    elErro.textContent = "";
    selTurma.innerHTML = `<option value="">Carregando...</option>`;
    btnOk.disabled = true;

    const sm = simuladosCache.find(x => Number(x.id) === Number(simuladoId));
    elTitulo.textContent = sm ? sm.titulo : `#${simuladoId}`;
    elTurmaAtual.textContent = sm ? (sm.turma || "-") : "-";

    backdrop.style.display = "flex";

    try{
      const r = await api("/api/admin/turmas-ano-atual");
      const turmas = (r.turmas || []).map(t => String(t).trim()).filter(Boolean);

      const atual = sm ? String(sm.turma || "").trim() : "";
      const options = turmas
        .filter(t => t !== atual)
        .map(t => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`)
        .join("");

      selTurma.innerHTML = `<option value="">Selecione...</option>` + (options || "");
      btnOk.disabled = false;

    }catch(e){
      elErro.style.display = "block";
      elErro.textContent = e.message || "Erro ao carregar turmas.";
      selTurma.innerHTML = `<option value="">Erro ao carregar</option>`;
      btnOk.disabled = true;
      return;
    }

    btnOk.onclick = async () => {
      const novaTurma = String(selTurma.value || "").trim();
      if (!novaTurma){
        elErro.style.display = "block";
        elErro.textContent = "Selecione a nova turma.";
        return;
      }

      elErro.style.display = "none";
      elErro.textContent = "";
      btnOk.disabled = true;

      try{
        await api(`/api/admin/simulados/${simuladoId}/replicar`, {
          method: "POST",
          body: { turma: novaTurma }
        });

        backdrop.style.display = "none";
        page = 1;
        await carregar();
      }catch(e){
        elErro.style.display = "block";
        elErro.textContent = e.message || "Erro ao replicar simulado.";
        btnOk.disabled = false;
      }
    };
  }

  // expõe implementação real para o handler global do botão
  window.__replicarSimuladoImpl = (id) => abrirModalReplicar(id);


  // paginação/busca no front (server atual não pagina)
  let page = 1;
  let limit = Number(document.getElementById("selectPorPaginaS")?.value || 5);
  let search = "";
  let lastTotalS = 0;

  // ---------- utils ----------
  function isoParaInputs(dt){
    if (!dt) return { d:"", t:"" };
    const ss = String(dt).replace("T"," ");
    const [datePart, timePart] = ss.split(" ");
    return { d: datePart || "", t: (timePart || "").slice(0,5) };
  }

  // ---------- modal ----------
  async function carregarTurmasNoModal(){
    const r = await api("/api/admin/turmas-ano-atual");
    const sel = document.getElementById("sTurma");
    if (!sel) return;
    if (sel.tagName !== "SELECT") return;

    const atual = sel.value;

    sel.innerHTML = "";
    const op0 = document.createElement("option");
    op0.value = "";
    op0.textContent = "Selecione...";
    sel.appendChild(op0);

    (r.turmas || []).forEach(t => {
      const op = document.createElement("option");
      op.value = t;
      op.textContent = t;
      sel.appendChild(op);
    });

    // tenta manter seleção
    if (atual) sel.value = atual;
  }

  // ✅ função global (de verdade) para fechar modal
  window.fecharModalSimulado = function(){
    const bd = document.getElementById("modalBackdropSimulado");
    if (bd) bd.style.display = "none";
  };

  function garantirModalSimulado(){
    if (document.getElementById("modalBackdropSimulado")) return;

    const bd = document.createElement("div");
    bd.className = "modal-backdrop";
    bd.id = "modalBackdropSimulado";
    bd.innerHTML = `
      <div class="modal" style="max-width:900px;">
        <div class="modal-header">
          <span id="tituloModalSimulado">Novo Avaliação</span>
          <button class="btn-sm" id="fecharModalSimuladoBtn" type="button">X</button>
        </div>

        <div class="modal-body">
          <div class="form-grid">
            <div class="field" style="grid-column:1/-1;">
              <label>Título</label>
              <input id="sTitulo" placeholder="Ex: Avaliação 1 - Redes" />
            </div>

            <div class="field">
              <label>Unidade</label>
              <select id="sUnidade">
                <option value="I UNIDADE">I UNIDADE</option>
                <option value="II UNIDADE">II UNIDADE</option>
                <option value="III UNIDADE">III UNIDADE</option>
                <option value="RECUPERAÇÃO">RECUPERAÇÃO</option>
              </select>
            </div>

            <div class="field">
              <label>Curso</label>
              <select id="sCurso">
                <option value="">Selecione...</option>
                <option value="AGRONEGOCIO">AGRONEGOCIO</option>
                <option value="AGROPECUARIA">AGROPECUARIA</option>
                <option value="AGROECOLOGIA">AGROECOLOGIA</option>
                <option value="ADMINISTRAÇÃO">ADMINISTRAÇÃO</option>
                <option value="INFORMATICA">INFORMATICA</option>
                <option value="MARLKENTIG">MARLKENTIG</option>
                <option value="REDES DE COMPUTADORES">REDES DE COMPUTADORES</option>
              </select>
            </div>

            <div class="field">
              <label>Turma (Série do ano)</label>
              <select id="sTurma"></select>
            </div>

            <div class="field">
              <label>Data de aplicação</label>
              <input id="sDataIni" type="date" />
            </div>

            <div class="field">
              <label>Hora de aplicação</label>
              <input id="sHoraIni" type="time" />
            </div>

            <div class="field">
              <label>Duração (minutos)</label>
              <input id="sDuracao" type="number" min="10" step="5" value="90" />
            </div>

            <div class="field">
              <label>Nº questões</label>
              <input id="sNum" type="number" min="1" />
            </div>

            <div class="field">
              <label>Nota total</label>
              <input id="sValor" type="number" min="0.1" step="0.1" />
            </div>

            <div class="field" style="grid-column:1/-1;">
              <small id="sInfoCalc" style="opacity:.9;"></small>
            </div>
          </div>

          <div class="modal-actions">
            <button class="btn btn-secondary" id="cancelarModalSimulado" type="button">Cancelar</button>
            <button class="btn" id="salvarModalSimulado" type="button">Salvar</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(bd);

    document.getElementById("fecharModalSimuladoBtn").onclick = window.fecharModalSimulado;
    document.getElementById("cancelarModalSimulado").onclick = window.fecharModalSimulado;
    document.getElementById("salvarModalSimulado").onclick = salvarSimuladoModal;

    // cálculo automático: nota / questões
    const atualizarCalc = () => {
      const n = Number(document.getElementById("sNum").value || 0);
      const v = Number(document.getElementById("sValor").value || 0);
      const info = document.getElementById("sInfoCalc");
      if (!info) return;
      if (n > 0 && v > 0) {
        const porQ = v / n;
        info.innerText = `Cada questão vale: ${porQ.toFixed(2)} ponto(s). (${v} / ${n})`;
      } else {
        info.innerText = "";
      }
    };

    document.getElementById("sNum").addEventListener("input", atualizarCalc);
    document.getElementById("sValor").addEventListener("input", atualizarCalc);
  }

  async function abrirModalSimulado(titulo){
    garantirModalSimulado();
    document.getElementById("tituloModalSimulado").innerText = titulo;
    document.getElementById("modalBackdropSimulado").style.display = "flex";
    await carregarTurmasNoModal();
  }

  let editSimuladoId = null;

  function preencherSimuladoForm(sx){
    document.getElementById("sTitulo").value = sx.titulo || "";
    document.getElementById("sUnidade").value = sx.unidade || "I UNIDADE";
    document.getElementById("sCurso").value = sx.curso || "";
    document.getElementById("sTurma").value = sx.turma || "";

    const ini = isoParaInputs(sx.inicio_em);
    document.getElementById("sDataIni").value = ini.d || "";
    document.getElementById("sHoraIni").value = ini.t || "";

    document.getElementById("sDuracao").value = String(sx.duracao_min || 90);

    document.getElementById("sNum").value =
      (sx.num_questoes !== undefined && sx.num_questoes !== null) ? String(sx.num_questoes) : "";

    document.getElementById("sValor").value =
      (sx.valor_total !== undefined && sx.valor_total !== null) ? String(sx.valor_total) : "";

    document.getElementById("sNum").dispatchEvent(new Event("input"));
  }

  async function salvarSimuladoModal(){
    const titulo = document.getElementById("sTitulo").value.trim();
    const unidade = document.getElementById("sUnidade").value;
    const curso = document.getElementById("sCurso").value;
    const turma = String(document.getElementById("sTurma").value || "").trim();

    const data = document.getElementById("sDataIni").value;
    const hora = document.getElementById("sHoraIni").value;

    const duracao_min = Number(document.getElementById("sDuracao").value || 90);
    const num_questoes = Number(document.getElementById("sNum").value || 0);
    const valor_total  = Number(document.getElementById("sValor").value || 0);

    if (!titulo || !unidade || !turma) return alert("Preencha título, unidade e turma.");
    if (!curso) return alert("Selecione o curso.");
    if (!data) return alert("Preencha a data de aplicação.");
    if (!hora) return alert("Preencha a hora de aplicação.");
    if (!(duracao_min > 0)) return alert("Informe a duração (minutos).");
    if (!(num_questoes > 0)) return alert("Número de questões deve ser > 0.");
    if (!(valor_total > 0)) return alert("Nota total deve ser > 0.");

    const inicio_em = `${data} ${hora}:00`;

    const dtIni = new Date(`${data}T${hora}:00`);
    dtIni.setMinutes(dtIni.getMinutes() + duracao_min);

    const pad = (n) => String(n).padStart(2, "0");
    const fim_em = `${dtIni.getFullYear()}-${pad(dtIni.getMonth()+1)}-${pad(dtIni.getDate())} ${pad(dtIni.getHours())}:${pad(dtIni.getMinutes())}:00`;

    const payload = {
      ano: anoAtual(),
      titulo,
      unidade,
      curso,
      turma,
      inicio_em,
      fim_em,
      duracao_min,
      num_questoes,
      valor_total
    };

    try {
      if (!editSimuladoId) {
        await api("/api/admin/simulados", { method:"POST", body: payload });
      } else {
        await api(`/api/admin/simulados/${editSimuladoId}`, { method:"PUT", body: payload });
      }

      window.fecharModalSimulado();
      page = 1;
      await carregar();
    } catch (e) {
      alert(e.message || "Erro ao salvar simulado.");
    }
  }

  // ---------- listagem ----------
  function atualizarPag(total){
    const totalPaginas = Math.max(1, Math.ceil(total / limit));
    const info = document.getElementById("infoPaginaS");
    if (info) info.innerText = `Página ${page} de ${totalPaginas}`;

    const bPrev = document.getElementById("btnPrevS");
    const bPri  = document.getElementById("btnPrimeiraS");
    const bNext = document.getElementById("btnNextS");
    const bUlt  = document.getElementById("btnUltimaS");

    if (bPrev) bPrev.disabled = page <= 1;
    if (bPri)  bPri.disabled  = page <= 1;
    if (bNext) bNext.disabled = page >= totalPaginas;
    if (bUlt)  bUlt.disabled  = page >= totalPaginas;
  }

  function statusDoSimulado(inicio_em, fim_em){
  if (!inicio_em || !fim_em) return "Agendado";

  // inicio_em e fim_em: "YYYY-MM-DD HH:MM:SS"
  const ini = new Date(String(inicio_em).replace(" ", "T"));
  const fim = new Date(String(fim_em).replace(" ", "T"));
  const agora = new Date();

  if (Number.isNaN(ini.getTime()) || Number.isNaN(fim.getTime())) return "Agendado";

  if (agora < ini) return "Agendado";
  if (agora >= ini && agora <= fim) return "Em andamento";
  return "Finalizado";
}

  function dataHoraFormat(inicio_em, fim_em){
  const ini = String(inicio_em || "");
  const fim = String(fim_em || "");

  // Data (usa a data do início)
  const data = ini ? ini.slice(0, 10) : "";

  // Horário (HH:MM - HH:MM)
  const hIni = ini ? ini.slice(11, 16) : "";
  const hFim = fim ? fim.slice(11, 16) : "";
  const horario = (hIni && hFim) ? `${hIni} - ${hFim}` : (hIni || "");

  return { data, horario };
}

function escapeAttr(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function renderQuestaoImpressao(q, index){
  const alternativas = [
    ["A", q.alternativa_a],
    ["B", q.alternativa_b],
    ["C", q.alternativa_c],
    ["D", q.alternativa_d],
    ["E", q.alternativa_e]
  ].filter(([, texto]) => String(texto || "").trim());

  const disciplina = q.disciplina_nome || q.materia || "";
    const imagemUrl = normalizeImageUrl(q.imagem_url);
    const imagem = imagemUrl
      ? `<div class="print-question-image"><img src="${escapeAttr(imagemUrl)}" alt="Imagem da questão ${index}" onerror="this.closest('.print-question-image')?.remove()" /></div>`
      : "";

  return `
    <section class="print-question">
        <div class="print-question-number">${index}. ${formatQuestionText(q.enunciado || "")}</div>
      ${disciplina ? `<div class="print-question-discipline">Disciplina: ${escapeHtml(disciplina)}</div>` : ""}
      ${imagem}
      <div class="print-options">
        ${alternativas.map(([letra, texto]) => `
          <div class="print-option"><span class="print-bullet"></span><span><b>${letra})</b> ${escapeHtml(texto)}</span></div>
        `).join("")}
      </div>
    </section>
  `;
}

function renderGabaritoImpressao(totalQuestoes, simulado){
  const total = Math.max(0, Number(totalQuestoes || 0));
  if (!total) return "";

  const { data, horario } = dataHoraFormat(simulado?.inicio_em, simulado?.fim_em);

  return `
    <section class="print-answer-sheet">
      <div class="print-answer-title">Folha de respostas</div>
      <div class="print-answer-head">
        <div><b>Avaliação:</b> ${escapeHtml(simulado?.titulo || "-")}</div>
        <div><b>Turma:</b> ${escapeHtml(simulado?.turma || "-")}</div>
        <div><b>Unidade:</b> ${escapeHtml(simulado?.unidade || "-")}</div>
        <div><b>Data:</b> ${escapeHtml(fmtDataBr(data) || "-")}</div>
        <div><b>Horário:</b> ${escapeHtml(horario || "-")}</div>
      </div>
      <div class="print-answer-student">
        <div><b>Nome do aluno(a):</b> <span class="print-line"></span></div>
        <div><b>Assinatura:</b> <span class="print-line"></span></div>
      </div>
      <div class="print-answer-subtitle">Preencha uma alternativa por questão.</div>
      <table class="print-answer-table">
        <thead>
          <tr>
            <th>Questão</th>
            <th>A</th>
            <th>B</th>
            <th>C</th>
            <th>D</th>
            <th>E</th>
          </tr>
        </thead>
        <tbody>
          ${Array.from({ length: total }, (_, index) => `
            <tr>
              <td>${index + 1}</td>
              <td><span class="answer-bubble"></span></td>
              <td><span class="answer-bubble"></span></td>
              <td><span class="answer-bubble"></span></td>
              <td><span class="answer-bubble"></span></td>
              <td><span class="answer-bubble"></span></td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </section>
  `;
}

function renderGabaritoProfessorImpressao(questoes){
  const rows = Array.isArray(questoes) ? questoes : [];
  if (!rows.length) return "";

  return `
    <section class="print-teacher-key">
      <div class="print-answer-title">Gabarito do professor</div>
      <div class="print-answer-subtitle">Distribuição em duas colunas para conferência rápida da avaliação impressa.</div>
      <div class="print-key-grid">
        ${rows.map((q, index) => `
          <div class="print-key-item">
            <span class="print-key-number">Questão ${index + 1}</span>
            <span class="print-key-answer">${escapeHtml((q.correta || "-").toUpperCase())}</span>
          </div>
        `).join("")}
      </div>
    </section>
  `;
}

function renderCabecalhoImpressaoSimulado(simulado, aluno, colegioNome, totalQuestoes, data) {
  const nomeAluno = String(aluno?.nome || "").trim();
  const matriculaAluno = String(aluno?.matricula || "").trim();
  const curso = String(simulado?.curso || "").trim();
  const turma = String(simulado?.turma || "").trim();
  const unidade = String(simulado?.unidade || "").trim();
  const valorAvaliacao = Number(simulado?.valor_total ?? 0);
  const notaTexto = Number.isFinite(valorAvaliacao)
    ? String(valorAvaliacao).replace(".", ",")
    : "-";
  const infoEsquerda = [
    curso ? ["Curso", curso] : null,
    turma ? ["Turma", turma] : null,
    unidade ? ["Unidade", unidade] : null,
    nomeAluno ? ["Aluno", nomeAluno] : null,
    matriculaAluno ? ["Matrícula", matriculaAluno] : null,
  ].filter(Boolean);
  const instrucoes = [
    "Leia atentamente as questões antes de respondê-las.",
    "O uso de quaisquer equipamentos ou material só será permitido com a autorização do professor.",
    "O aluno que utilizar de meios ilícitos para realização da avaliação, terá a mesma zerada ou anulada.",
    "Quaisquer dúvida contactar o professor aplicador.",
  ];
  return `
      <header class="print-header">
        <div class="print-header-top">
          <div class="print-school-full">${escapeHtml(colegioNome || "")}</div>
          <div class="print-header-meta">
            <span><b>Data:</b> ${escapeHtml(fmtDataBr(data) || "-")}</span>
            <span><b>Questões:</b> ${escapeHtml(totalQuestoes)}</span>
            <span><b>Nota:</b> ${escapeHtml(notaTexto)}</span>
          </div>
        </div>
        <div class="print-sim-title">${escapeHtml(simulado?.titulo || "Avaliação")}</div>
        ${infoEsquerda.length ? `
        <div class="print-header-lines">
          ${infoEsquerda.map(([label, value]) => `
            <div class="print-header-line"><span class="print-label">${escapeHtml(label)}</span><span class="print-value">${escapeHtml(value)}</span></div>
          `).join("")}
        </div>` : ""}
        <div class="print-instructions">
          <div class="print-instructions-title">Instruções</div>
          <div class="print-instructions-list">
            ${instrucoes.map((item) => `<div class="print-instruction-item">${escapeHtml(item)}</div>`).join("")}
          </div>
        </div>
        <div class="print-signature-wrap">
          <div class="print-signature-line"></div>
          <div class="print-signature-label">ASSINATURA DO ALUNO</div>
        </div>
      </header>
  `;
}

function renderFolhaRespostasImpressao(simulado, aluno, totalQuestoes, data, horario, colegioNome) {
  const total = Math.max(0, Number(totalQuestoes || 0));
  if (!total) return "";
  const letras = ["A", "B", "C", "D", "E"];
  const rowsPerColumn = Math.ceil(total / 2);
  const nomeAluno = String(aluno?.nome || "").trim() || "________________________________";
  const matriculaAluno = String(aluno?.matricula || "").trim() || "________________";
  const instrucoesCartao = [
    "Use caneta esferográfica azul ou preta.",
    "Marque apenas uma alternativa por questão.",
    "Evite rasuras e não dobre o cartão-resposta.",
  ];
  const renderAnswerColumn = (start, end) => `
    <div class="answer-column">
      <div class="answer-column-head">
        <span class="answer-column-head-number">Questão</span>
        <div class="answer-column-head-options">
          ${letras.map((letra) => `<span>${letra}</span>`).join("")}
        </div>
      </div>
      <div class="answer-column-body">
        ${Array.from({ length: Math.max(0, end - start + 1) }, (_, idx) => {
          const numero = start + idx;
          return `
            <div class="answer-row">
              <div class="answer-row-number">${String(numero).padStart(2, "0")}</div>
              <div class="answer-row-options">
                ${letras.map((letra) => `
                  <span class="answer-choice" aria-label="Questão ${numero} alternativa ${letra}">
                    <span class="answer-choice-bubble"></span>
                  </span>
                `).join("")}
              </div>
            </div>
          `;
        }).join("")}
      </div>
    </div>
  `;
  return `
      <section class="print-answer-sheet">
        <div class="print-answer-title">Cartão-resposta</div>
        <div class="print-answer-subtitle">Confira os dados do candidato e marque as respostas com preenchimento firme dentro do círculo.</div>
        <div class="print-answer-card">
          <div class="print-answer-banner">
            <div class="print-answer-banner-left">
              <div class="print-answer-school">${escapeHtml(colegioNome || "")}</div>
            </div>
            <div class="print-answer-meta">
              <span><b>Data:</b> ${escapeHtml(fmtDataBr(data) || "-")}</span>
              <span><b>Horário:</b> ${escapeHtml(horario || "-")}</span>
              <span><b>Questões:</b> ${escapeHtml(total)}</span>
            </div>
          </div>
          <div class="print-answer-rules">
            ${instrucoesCartao.map((item) => `<div class="print-answer-rule">${escapeHtml(item)}</div>`).join("")}
          </div>
          <div class="print-answer-student-grid">
            <div class="print-answer-field print-answer-field--wide">
              <span class="print-label">Nome do candidato</span>
              <span class="print-value">${escapeHtml(nomeAluno)}</span>
            </div>
            <div class="print-answer-field">
              <span class="print-label">Inscrição / matrícula</span>
              <span class="print-value">${escapeHtml(matriculaAluno)}</span>
            </div>
            <div class="print-answer-field">
              <span class="print-label">Turma</span>
              <span class="print-value">${escapeHtml(simulado?.turma || "-")}</span>
            </div>
            <div class="print-answer-field">
              <span class="print-label">Sala / unidade</span>
              <span class="print-value">${escapeHtml(simulado?.unidade || "-")}</span>
            </div>
          </div>
          <div class="print-answer-sign-row">
            <div class="print-answer-sign-field">
              <span class="print-label">Assinatura do aluno(a)</span>
              <span class="print-answer-sign-line"></span>
            </div>
          </div>
        </div>
        <div class="answer-sheet-grid">
          ${renderAnswerColumn(1, rowsPerColumn)}
          ${renderAnswerColumn(rowsPerColumn + 1, total)}
        </div>
      </section>
    `;
}

function renderCopiaAlunoImpressao(simulado, questoes, aluno, colegioNome, data, horario) {
  const listaQuestoes = Array.isArray(questoes) ? questoes : [];
  return `
    <section class="print-copy">
      ${renderCabecalhoImpressaoSimulado(simulado, aluno, colegioNome, listaQuestoes.length, data)}
      <section class="print-booklet">
        <div class="print-booklet-intro">Leia cada questão com atenção e marque apenas uma alternativa correta.</div>
        <div class="print-questions-list">
          ${listaQuestoes.map((q, index) => renderQuestaoImpressao(q, index + 1)).join("")}
        </div>
      </section>
      ${renderFolhaRespostasImpressao(simulado, aluno, listaQuestoes.length, data, horario, colegioNome)}
    </section>
  `;
}

function getPrintedOmrLayout(totalQuestoes) {
  const total = Math.max(1, Number(totalQuestoes || 0));
  const rowsPerCol = Math.ceil(total / 2);
  const bubbleDiameterMm = 6.8;
  const leftQuestionLeftMm = 10;
  const bubbleStepMm = 14;
  const firstLeftBubbleCenterMm = 28;
  const leftBubbleCentersMm = Array.from({ length: 5 }, (_, index) => firstLeftBubbleCenterMm + (index * bubbleStepMm));
  const leftContentRightEdgeMm = leftBubbleCentersMm[leftBubbleCentersMm.length - 1] + (bubbleDiameterMm / 2);
  const rightContentLeftEdgeMm = 180 - leftContentRightEdgeMm;
  const rightBubbleCentersMm = [...leftBubbleCentersMm]
    .reverse()
    .map((center) => 180 - center)
    .reverse();
  const rightQuestionLeftMm = rightContentLeftEdgeMm;
  return {
    total,
    rowsPerCol,
    sheetWidthMm: 180,
    markerOffsetMm: 4,
    markerSizeMm: 5,
    markerCenterMm: 6.5,
    legendTopMm: 10,
    gridStartYMm: 20,
    rowHeightMm: 8.8,
    bubbleDiameterMm,
    col1QuestionLeftMm: leftQuestionLeftMm,
    col2QuestionLeftMm: rightQuestionLeftMm,
    sheetHeightMm: 24 + (rowsPerCol * 8.8) + 14,
    col1BubbleCentersMm: leftBubbleCentersMm,
    col2BubbleCentersMm: rightBubbleCentersMm,
  };
}

async function initCorrecaoImpressa() {
  const s = await ensureSession({ redirect: true });
  if (!s) return;
  if (s.perfil !== "admin" && s.perfil !== "professor") {
    return window.location.href = "dashboard.html";
  }

  renderHeader(s.perfil);

  const tokenEl = $("printedToken");
  const infoEl = $("printedInfo");
  const answersWrap = $("printedAnswersWrap");
  const btnLoad = $("btnCarregarPrinted");
  const btnClear = $("btnLimparPrinted");
  const btnCamera = $("btnAbrirCameraPrinted");
  const btnCameraClose = $("btnFecharCameraPrinted");
  const btnImage = $("btnImagemPrinted");
  const imageInput = $("printedImageFile");
  const scannerBox = $("printedScannerBox");
  const videoEl = $("printedVideo");

  if (!tokenEl || !infoEl || !answersWrap) return;

  let currentToken = "";
  let currentTotal = 0;
  let mediaStream = null;
  let scanTimer = null;
  let barcodeDetector = null;

  try {
    if ("BarcodeDetector" in window) {
      barcodeDetector = new window.BarcodeDetector({ formats: ["qr_code"] });
    }
  } catch (_) {
    barcodeDetector = null;
  }

  async function pararScanner() {
    if (scanTimer) {
      clearInterval(scanTimer);
      scanTimer = null;
    }
    if (mediaStream) {
      mediaStream.getTracks().forEach((track) => track.stop());
      mediaStream = null;
    }
    if (videoEl) videoEl.srcObject = null;
    if (scannerBox) scannerBox.style.display = "none";
  }

  function limparTela() {
    currentToken = "";
    currentTotal = 0;
    pararScanner().catch(() => {});
    if (tokenEl) tokenEl.value = "";
    if (infoEl) {
      infoEl.style.display = "none";
      infoEl.innerHTML = "";
    }
    if (answersWrap) {
      answersWrap.style.display = "none";
      answersWrap.innerHTML = "";
    }
  }

  function renderRespostas(total) {
    const linhas = Array.from({ length: total }, (_, index) => {
      const n = index + 1;
      return `
        <div class="field" style="min-width:110px;">
          <label>Questão ${n}</label>
          <select data-printed-answer="${n}">
            <option value="">Selecione</option>
            <option value="A">A</option>
            <option value="B">B</option>
            <option value="C">C</option>
            <option value="D">D</option>
            <option value="E">E</option>
          </select>
        </div>
      `;
    }).join("");

    answersWrap.innerHTML = `
      <section class="panel" style="margin-top:0;">
        <div class="panel-title">RESPOSTAS</div>
        <div class="panel-body">
          <div class="form-grid">${linhas}</div>
          <div class="modal-actions" style="margin-top:16px;">
            <button class="btn" id="btnCorrigirPrinted" type="button">Corrigir prova</button>
          </div>
        </div>
      </section>
    `;
    answersWrap.style.display = "block";

    $("btnCorrigirPrinted")?.addEventListener("click", async () => {
      const answers = {};
      for (let i = 1; i <= currentTotal; i += 1) {
        const val = String(document.querySelector(`[data-printed-answer="${i}"]`)?.value || "").trim().toUpperCase();
        if (!val) {
          alert(`Selecione a resposta da questão ${i}.`);
          return;
        }
        answers[String(i)] = val;
      }

      try {
        const resp = await api("/api/admin/printed-tests/corrigir", {
          method: "POST",
          body: { token: currentToken, answers }
        });
        alert(`Correção concluída.\nAluno: ${resp.aluno?.nome || "-"}\nAcertos: ${resp.tentativa?.acertos || 0}\nNota: ${resp.tentativa?.nota || 0}`);
        limparTela();
      } catch (e) {
        alert(e.message || "Erro ao corrigir prova impressa.");
      }
    });
  }

  function preencherRespostasDetectadas(detectedAnswers) {
    if (!detectedAnswers || typeof detectedAnswers !== "object") return 0;
    let preenchidas = 0;
    for (let i = 1; i <= currentTotal; i += 1) {
      const select = document.querySelector(`[data-printed-answer="${i}"]`);
      if (!select) continue;
      const value = String(detectedAnswers[String(i)] || "").trim().toUpperCase();
      if (["A", "B", "C", "D", "E"].includes(value)) {
        select.value = value;
        preenchidas += 1;
      }
    }
    return preenchidas;
  }

  function buildCanvasFromBitmap(bitmap, maxSide = 1600) {
    const ratio = Math.min(1, maxSide / Math.max(bitmap.width || 1, bitmap.height || 1));
    const width = Math.max(1, Math.round((bitmap.width || 1) * ratio));
    const height = Math.max(1, Math.round((bitmap.height || 1) * ratio));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(bitmap, 0, 0, width, height);
    return { canvas, ctx, width, height };
  }

  function computeGrayImageData(ctx, width, height) {
    const imageData = ctx.getImageData(0, 0, width, height);
    const src = imageData.data;
    const gray = new Uint8ClampedArray(width * height);
    const hist = new Uint32Array(256);
    let sum = 0;
    for (let i = 0, j = 0; i < src.length; i += 4, j += 1) {
      const g = Math.round((src[i] * 0.299) + (src[i + 1] * 0.587) + (src[i + 2] * 0.114));
      gray[j] = g;
      hist[g] += 1;
      sum += g;
    }
    return { gray, hist, avg: sum / Math.max(1, gray.length) };
  }

  function computeOtsuThreshold(hist, totalPixels) {
    let sum = 0;
    for (let i = 0; i < 256; i += 1) sum += i * hist[i];
    let sumB = 0;
    let wB = 0;
    let maxVariance = -1;
    let threshold = 110;
    for (let t = 0; t < 256; t += 1) {
      wB += hist[t];
      if (!wB) continue;
      const wF = totalPixels - wB;
      if (!wF) break;
      sumB += t * hist[t];
      const mB = sumB / wB;
      const mF = (sum - sumB) / wF;
      const variance = wB * wF * ((mB - mF) ** 2);
      if (variance > maxVariance) {
        maxVariance = variance;
        threshold = t;
      }
    }
    return threshold;
  }

  function findOmrMarkers(gray, width, height, threshold) {
    const visited = new Uint8Array(width * height);
    const minArea = Math.max(50, Math.round(width * height * 0.00008));
    const maxArea = Math.max(minArea + 1, Math.round(width * height * 0.02));
    const candidates = [];
    const queue = new Int32Array(width * height);

    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const start = (y * width) + x;
        if (visited[start] || gray[start] > threshold) continue;
        visited[start] = 1;
        let head = 0;
        let tail = 0;
        queue[tail++] = start;
        let area = 0;
        let sumX = 0;
        let sumY = 0;
        let minX = x;
        let maxX = x;
        let minY = y;
        let maxY = y;

        while (head < tail) {
          const idx = queue[head++];
          const px = idx % width;
          const py = Math.floor(idx / width);
          area += 1;
          sumX += px;
          sumY += py;
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;

          const neighbors = [
            idx - 1,
            idx + 1,
            idx - width,
            idx + width
          ];
          for (const nIdx of neighbors) {
            if (nIdx < 0 || nIdx >= gray.length) continue;
            const nx = nIdx % width;
            const ny = Math.floor(nIdx / width);
            if (Math.abs(nx - px) + Math.abs(ny - py) !== 1) continue;
            if (visited[nIdx] || gray[nIdx] > threshold) continue;
            visited[nIdx] = 1;
            queue[tail++] = nIdx;
          }
        }

        if (area < minArea || area > maxArea) continue;
        const boxW = (maxX - minX) + 1;
        const boxH = (maxY - minY) + 1;
        const aspect = boxW / Math.max(1, boxH);
        const fill = area / Math.max(1, boxW * boxH);
        if (aspect < 0.6 || aspect > 1.4) continue;
        if (fill < 0.45) continue;
        candidates.push({
          cx: sumX / area,
          cy: sumY / area,
          area,
          fill
        });
      }
    }

    if (candidates.length < 4) {
      throw new Error("Não foi possível localizar os marcadores da folha.");
    }

    function pick(scoreFn, used) {
      const sorted = candidates
        .map((item, index) => ({ item, index, score: scoreFn(item) }))
        .sort((a, b) => a.score - b.score);
      return sorted.find((entry) => !used.has(entry.index));
    }

    const used = new Set();
    const tl = pick((m) => m.cx + m.cy, used);
    if (!tl) throw new Error("Marcador superior esquerdo não localizado.");
    used.add(tl.index);
    const tr = pick((m) => (width - m.cx) + m.cy, used);
    if (!tr) throw new Error("Marcador superior direito não localizado.");
    used.add(tr.index);
    const bl = pick((m) => m.cx + (height - m.cy), used);
    if (!bl) throw new Error("Marcador inferior esquerdo não localizado.");
    used.add(bl.index);
    const br = pick((m) => (width - m.cx) + (height - m.cy), used);
    if (!br) throw new Error("Marcador inferior direito não localizado.");

    return { tl: tl.item, tr: tr.item, bl: bl.item, br: br.item };
  }

  function mapPrintedMmToPixel(markers, omr, xMm, yMm) {
    const usableWidth = omr.sheetWidthMm - (omr.markerCenterMm * 2);
    const usableHeight = omr.sheetHeightMm - (omr.markerCenterMm * 2);
    const u = Math.min(1, Math.max(0, (xMm - omr.markerCenterMm) / Math.max(1, usableWidth)));
    const v = Math.min(1, Math.max(0, (yMm - omr.markerCenterMm) / Math.max(1, usableHeight)));
    const topX = markers.tl.cx + ((markers.tr.cx - markers.tl.cx) * u);
    const topY = markers.tl.cy + ((markers.tr.cy - markers.tl.cy) * u);
    const bottomX = markers.bl.cx + ((markers.br.cx - markers.bl.cx) * u);
    const bottomY = markers.bl.cy + ((markers.br.cy - markers.bl.cy) * u);
    return {
      x: topX + ((bottomX - topX) * v),
      y: topY + ((bottomY - topY) * v)
    };
  }

  function sampleDarkness(gray, width, height, x, y, radiusPx) {
    const r = Math.max(2, Math.round(radiusPx));
    let sum = 0;
    let count = 0;
    for (let yy = -r; yy <= r; yy += 1) {
      for (let xx = -r; xx <= r; xx += 1) {
        if ((xx * xx) + (yy * yy) > (r * r)) continue;
        const sx = Math.round(x + xx);
        const sy = Math.round(y + yy);
        if (sx < 0 || sy < 0 || sx >= width || sy >= height) continue;
        const grayVal = gray[(sy * width) + sx];
        sum += (255 - grayVal);
        count += 1;
      }
    }
    return count ? (sum / count) : 0;
  }

  function detectarRespostasDaFolha(bitmap, totalQuestoes) {
    const omr = getPrintedOmrLayout(totalQuestoes);
    const { ctx, width, height } = buildCanvasFromBitmap(bitmap, 1800);
    const { gray, hist, avg } = computeGrayImageData(ctx, width, height);
    const otsu = computeOtsuThreshold(hist, gray.length);
    const markerThreshold = Math.max(25, Math.min(160, Math.round(Math.min(otsu, avg * 0.72))));
    const markers = findOmrMarkers(gray, width, height, markerThreshold);
    const letters = ["A", "B", "C", "D", "E"];
    const usableWidthPx = Math.hypot(markers.tr.cx - markers.tl.cx, markers.tr.cy - markers.tl.cy);
    const pxPerMm = usableWidthPx / Math.max(1, omr.sheetWidthMm - (omr.markerCenterMm * 2));
    const radiusPx = Math.max(2, pxPerMm * 1.1);
    const answers = {};
    const diagnostics = [];

    for (let ordem = 1; ordem <= totalQuestoes; ordem += 1) {
      const isCol2 = ordem > omr.rowsPerCol;
      const rowIndex = isCol2 ? ordem - omr.rowsPerCol - 1 : ordem - 1;
      const yMm = omr.gridStartYMm + (rowIndex * omr.rowHeightMm) + (omr.rowHeightMm / 2);
      const centers = isCol2 ? omr.col2BubbleCentersMm : omr.col1BubbleCentersMm;
      const scores = centers.map((xMm) => {
        const point = mapPrintedMmToPixel(markers, omr, xMm, yMm);
        return sampleDarkness(gray, width, height, point.x, point.y, radiusPx);
      });
      const sorted = scores
        .map((score, index) => ({ score, index }))
        .sort((a, b) => b.score - a.score);
      const best = sorted[0];
      const second = sorted[1] || { score: 0 };
      const delta = best.score - second.score;
      diagnostics.push({ ordem, best: best.score, second: second.score, delta });
      if (best.score >= 42 && delta >= 8) {
        answers[String(ordem)] = letters[best.index];
      }
    }

    return {
      answers,
      detectedCount: Object.keys(answers).length,
      diagnostics
    };
  }

  async function detectarQRCodeDeElemento(source) {
    if (!barcodeDetector) throw new Error("Leitura de QR não suportada neste navegador.");
    const codes = await barcodeDetector.detect(source);
    const raw = String(codes?.[0]?.rawValue || "").trim();
    if (!raw) throw new Error("Nenhum QR code encontrado.");
    return raw;
  }

  async function abrirScannerCamera() {
    if (!barcodeDetector) {
      alert("Este navegador não suporta leitura nativa de QR pela câmera.");
      return;
    }
    try {
      await pararScanner();
      mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false
      });
      if (videoEl) {
        videoEl.srcObject = mediaStream;
        await videoEl.play().catch(() => {});
      }
      if (scannerBox) scannerBox.style.display = "block";

      scanTimer = setInterval(async () => {
        if (!videoEl || videoEl.readyState < 2) return;
        try {
          const token = await detectarQRCodeDeElemento(videoEl);
          if (token) {
            tokenEl.value = token;
            await pararScanner();
            await carregarToken();
          }
        } catch (_) {}
      }, 700);
    } catch (e) {
      alert(e.message || "Não foi possível acessar a câmera.");
    }
  }

  async function lerQrDeImagem(file) {
    if (!file) return;
    try {
      const bitmap = await createImageBitmap(file);
      let token = String(currentToken || "").trim();
      if (!token) {
        if (!barcodeDetector) {
          throw new Error("Este navegador não suporta leitura nativa de QR por imagem.");
        }
        token = await detectarQRCodeDeElemento(bitmap);
        tokenEl.value = token;
        await carregarToken();
      }
      if (!currentTotal) {
        throw new Error("Não foi possível carregar a prova vinculada ao QR.");
      }
      const detected = detectarRespostasDaFolha(bitmap, currentTotal);
      const preenchidas = preencherRespostasDetectadas(detected.answers);
      if (!preenchidas) {
        alert("A folha foi lida, mas nenhuma bolha foi identificada com confiança suficiente. Verifique a foto e a marcação.");
        return;
      }
      alert(`Leitura concluída. ${preenchidas} de ${currentTotal} questões foram preenchidas automaticamente.`);
    } catch (e) {
      alert(e.message || "Não foi possível ler a folha por imagem.");
    } finally {
      if (imageInput) imageInput.value = "";
    }
  }

  async function carregarToken() {
    const token = String(tokenEl.value || "").trim();
    if (!token) {
      alert("Cole o código da prova impressa.");
      return;
    }
    try {
      const resp = await api("/api/admin/printed-tests/resolve", {
        method: "POST",
        body: { token }
      });
      currentToken = token;
      currentTotal = Number(resp.total_questoes || 0);
      infoEl.innerHTML = `
        <section class="panel" style="margin-top:0;">
          <div class="panel-title">DADOS DA PROVA</div>
          <div class="panel-body">
            <div class="form-grid">
              <div class="field"><label>Aluno</label><input value="${escapeAttr(resp.aluno?.nome || "-")}" readonly /></div>
              <div class="field"><label>Matrícula</label><input value="${escapeAttr(resp.aluno?.matricula || "-")}" readonly /></div>
              <div class="field"><label>Turma</label><input value="${escapeAttr(resp.simulado?.turma || "-")}" readonly /></div>
              <div class="field"><label>Curso</label><input value="${escapeAttr(resp.simulado?.curso || "-")}" readonly /></div>
              <div class="field"><label>Unidade</label><input value="${escapeAttr(resp.simulado?.unidade || "-")}" readonly /></div>
              <div class="field"><label>Questões</label><input value="${escapeAttr(resp.total_questoes || 0)}" readonly /></div>
            </div>
          </div>
        </section>
      `;
      infoEl.style.display = "block";
      renderRespostas(currentTotal);
    } catch (e) {
      alert(e.message || "Erro ao carregar prova impressa.");
    }
  }

  btnLoad?.addEventListener("click", carregarToken);
  btnClear?.addEventListener("click", limparTela);
  btnCamera?.addEventListener("click", abrirScannerCamera);
  btnCameraClose?.addEventListener("click", () => { pararScanner().catch(() => {}); });
  btnImage?.addEventListener("click", () => imageInput?.click());
  imageInput?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    lerQrDeImagem(file);
  });
  window.addEventListener("beforeunload", () => {
    pararScanner().catch(() => {});
  }, { once: true });
}

function montarHtmlImpressaoSimulado(simulado, questoes, alunos = [], colegioNome = ""){
  const { data, horario } = dataHoraFormat(simulado?.inicio_em, simulado?.fim_em);
  const listaAlunos = Array.isArray(alunos) && alunos.length
    ? alunos
    : [{ nome: "", matricula: "" }];
    return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(simulado?.titulo || "Avaliação")}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: Arial, sans-serif; color:#111827; margin:0; padding:24px; }
    .print-wrap { max-width: 900px; margin: 0 auto; }
    .print-copy { page-break-after: always; }
    .print-copy:last-of-type { page-break-after: auto; }
    .print-header { border:1.5px solid #111827; border-radius:24px; padding:18px 22px 16px; margin-bottom:18px; }
    .print-header-top { display:flex; justify-content:space-between; align-items:flex-start; gap:18px; margin-bottom:14px; }
    .print-school-full { font-size:12px; font-weight:800; line-height:1.35; text-transform:uppercase; max-width:58%; }
    .print-header-meta { display:flex; flex-wrap:wrap; justify-content:flex-end; gap:8px 14px; font-size:12px; }
    .print-header-lines { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:6px 18px; margin-bottom:12px; }
    .print-header-line { display:flex; gap:8px; align-items:baseline; border-bottom:1px solid #e2e8f0; padding-bottom:4px; min-height:22px; }
    .print-label { font-size:10px; font-weight:700; letter-spacing:.8px; text-transform:uppercase; color:#475569; }
    .print-value { font-size:14px; line-height:1.35; color:#0f172a; }
    .print-sim-title { text-align:center; font-size:21px; font-weight:800; margin:6px 0 14px; text-transform:uppercase; letter-spacing:.4px; }
    .print-instructions { border:1px solid #cbd5e1; border-radius:14px; padding:10px 12px; background:#f8fafc; margin-bottom:12px; }
    .print-instructions-title { font-size:11px; font-weight:800; letter-spacing:.8px; text-transform:uppercase; color:#0f172a; margin-bottom:6px; }
    .print-instructions-list { display:grid; gap:4px; }
    .print-instruction-item { font-size:11px; line-height:1.35; color:#334155; }
    .print-signature-wrap { width:42%; margin:0 0 0 auto; text-align:center; }
    .print-signature-line { border-bottom:1.5px solid #111827; height:18px; }
    .print-signature-label { margin-top:4px; font-size:11px; font-weight:700; letter-spacing:.5px; }
    .print-line { border-bottom:1px solid #111827; min-height:18px; }
    .print-booklet { margin-bottom:14px; }
    .print-booklet-intro { font-size:11px; color:#475569; margin:0 0 8px; text-align:center; }
    .print-questions-list { display:grid; gap:10px; }
    .print-question { page-break-inside:auto; margin:0; padding:0 0 8px; border-bottom:1px solid #e2e8f0; }
    .print-question-number { font-size:13px; font-weight:700; margin-bottom:4px; line-height:1.35; }
    .print-question-discipline { font-size:10px; color:#475569; margin-bottom:6px; text-transform:uppercase; }
    .print-question-image img { max-width:100%; max-height:180px; object-fit:contain; margin:6px 0 8px; }
    .print-options { display:grid; gap:4px; }
    .print-option { display:flex; gap:7px; align-items:flex-start; line-height:1.3; font-size:11px; }
    .print-bullet { width:14px; height:14px; border:1.4px solid #111827; border-radius:999px; margin-top:2px; flex:0 0 14px; }
      .print-answer-sheet { page-break-before: always; margin-top: 8px; }
      .print-teacher-key { page-break-before: always; margin-top: 12px; }
      .print-answer-title { font-size: 18px; font-weight: 800; margin-bottom: 3px; text-transform:uppercase; letter-spacing:.35px; }
      .print-answer-subtitle { font-size: 11px; color:#475569; margin-bottom: 8px; }
      .print-answer-card { border:1.3px solid #94a3b8; border-radius:10px; padding:0; margin-bottom:10px; background:#fff; overflow:hidden; }
      .print-answer-banner { display:flex; justify-content:space-between; align-items:flex-start; gap:12px; padding:8px 10px; background:#eff6ff; border-bottom:1px solid #cbd5e1; }
      .print-answer-banner-left { display:grid; gap:2px; }
      .print-answer-school { font-size:11px; font-weight:800; line-height:1.25; text-transform:uppercase; max-width:56%; }
      .print-answer-meta { display:flex; flex-wrap:wrap; justify-content:flex-end; gap:6px 10px; font-size:10px; }
      .print-answer-rules { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:0; border-bottom:1px solid #e2e8f0; background:#f8fafc; }
      .print-answer-rule { padding:6px 8px; font-size:9px; line-height:1.25; color:#334155; border-right:1px solid #e2e8f0; }
      .print-answer-rule:last-child { border-right:none; }
      .print-answer-student-grid { display:grid; grid-template-columns:repeat(3, minmax(0, 1fr)); gap:8px; }
      .print-answer-student-grid, .print-answer-sign-row { padding:8px 10px; }
      .print-answer-field { border:1px solid #cbd5e1; border-radius:6px; padding:7px 8px; min-height:40px; display:grid; align-content:start; gap:2px; background:#fff; }
      .print-answer-field--wide { grid-column:span 2; }
      .print-answer-sign-row { padding-top:0; margin-top:-2px; display:grid; grid-template-columns:minmax(0, 1fr); }
      .print-answer-sign-field { border:1px solid #cbd5e1; border-radius:6px; padding:8px 10px; min-height:44px; display:grid; align-content:start; gap:6px; background:#fff; }
      .print-answer-sign-line { display:block; border-bottom:1.3px solid #111827; height:16px; }
      .print-answer-table { width:100%; border-collapse: collapse; font-size: 14px; }
      .print-answer-table th, .print-answer-table td { border:1px solid #cbd5e1; text-align:center; padding:8px 6px; }
      .print-answer-table th:first-child, .print-answer-table td:first-child { width:84px; font-weight:700; }
      .answer-bubble { display:inline-block; width:18px; height:18px; border:1.6px solid #111827; border-radius:999px; }
      .print-key-grid { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:10px 16px; margin-top:12px; }
      .print-key-item { border:1px solid #cbd5e1; border-radius:12px; padding:10px 12px; display:flex; justify-content:space-between; align-items:center; min-height:48px; }
      .print-key-number { font-size:12px; font-weight:700; color:#334155; }
      .print-key-answer { width:30px; height:30px; border:1.5px solid #111827; border-radius:999px; display:flex; align-items:center; justify-content:center; font-size:15px; font-weight:800; color:#0f172a; }
      .answer-sheet-grid { border:1.5px solid #0f172a; border-radius:2.5mm; padding:14px 16px; background:#fff; display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:20px; align-items:start; }
      .answer-column { min-width:0; }
      .answer-column + .answer-column { border-left:1px solid #dbe2ea; padding-left:20px; }
      .answer-column-head,
      .answer-row { display:grid; grid-template-columns:48px 1fr; align-items:center; column-gap:18px; }
      .answer-column-head { padding-bottom:9px; margin-bottom:10px; border-bottom:1px solid #dbe2ea; }
      .answer-column-head-number { font-size:10px; font-weight:800; text-transform:uppercase; letter-spacing:.5px; color:#334155; text-align:left; }
      .answer-column-head-options,
      .answer-row-options { display:grid; grid-template-columns:repeat(5, 24px); column-gap:12px; justify-content:start; width:max-content; }
      .answer-column-head-options span { font-size:10px; font-weight:800; color:#334155; text-align:center; line-height:1; }
      .answer-column-body { display:grid; gap:9px; }
      .answer-row { min-height:24px; }
      .answer-row-number { font-size:14px; font-weight:800; letter-spacing:.1px; color:#0f172a; text-align:left; line-height:1; }
      .answer-choice { display:inline-flex; align-items:center; justify-content:center; width:24px; height:24px; }
      .answer-choice-bubble { width:18px; height:18px; border:1.6px solid #334155; border-radius:999px; display:inline-block; background:#fff; }
      .print-footer { margin-top:24px; font-size:12px; color:#64748b; text-align:center; }
      @media print {
        body { padding:0; }
        .print-wrap { max-width:none; }
      }
  </style>
  </head>
  <body>
    <div class="print-wrap">
      ${listaAlunos.map((aluno) => renderCopiaAlunoImpressao(simulado, questoes, aluno, colegioNome, data, horario)).join("")}
      ${renderGabaritoProfessorImpressao(questoes)}
      <div class="print-footer">Avaliar | Plano B para aplicação impressa</div>
    </div>
  </body>
  </html>`;
}

  function renderTabela(rows){
    tbody.innerHTML = "";

    rows.forEach(sm => {
      const tr = document.createElement("tr");

      const { data, horario } = dataHoraFormat(sm.inicio_em, sm.fim_em);
      const status = statusDoSimulado(sm.inicio_em, sm.fim_em);
      const podeAdmin = s.perfil === "admin";
      const btnReplicar = podeAdmin ? actionBtn({ label: "Replicar", icon: "copy", cls: "btn-neutral btn-acao", onclick: `replicarSimulado(${sm.id})` }) : "";
      const btnReaplicar = (podeAdmin || s.perfil === "professor") ? actionBtn({ label: "Reaplicar", icon: "reset", cls: "btn-warn btn-acao btn-reaplicar", onclick: `reaplicarSimulado(${sm.id})` }) : "";
      const btnEditar = podeAdmin ? actionBtn({ label: "Editar", icon: "edit", cls: "btn-neutral btn-acao", onclick: `editarSimulado(${sm.id})` }) : "";
      const btnExcluir = podeAdmin ? actionBtn({ label: "Excluir", icon: "trash", cls: "btn-danger btn-acao btn-excluir", onclick: `excluirSimulado(${sm.id})` }) : "";
      const btnImprimir = actionBtn({ label: "Imprimir", icon: "print", cls: "btn-neutral btn-acao", onclick: `imprimirSimulado(${sm.id})` });

      const tabelaSim = document.getElementById("tabelaSimulados");
      if (tabelaSim) tabelaSim.classList.add("table-mobile");

      tr.innerHTML = `
      <td data-label="Título" style="min-width:220px;">${escapeHtml(sm.titulo || "")}</td>
      <td data-label="Unidade">${escapeHtml(sm.unidade || "")}</td>
      <td data-label="Turma">${escapeHtml(sm.turma || "")}</td>
      <td data-label="Data">${escapeHtml(data)}</td>
      <td data-label="Horário">${escapeHtml(horario)}</td>
      <td data-label="Status">${escapeHtml(status)}</td>
      <td data-label="Questões">${sm.num_questoes ?? ""}</td>
      <td data-label="Nota">${sm.valor_total ?? ""}</td>
<td class="acoes-cell">
  ${actionBtn({ label: "Abrir", icon: "open", cls: "btn-success btn-acao", onclick: `abrirSimulado(${sm.id})` })}
  ${btnImprimir}
  ${btnEditar}
  ${btnReplicar}
  ${btnReaplicar}
  ${btnExcluir}
</td>


    `;

      tbody.appendChild(tr);
    });
  }

  async function carregar(){
    const r = await api(`/api/admin/simulados`);
    simuladosCache = r.simulados || [];

    const filtro = (search || "").toLowerCase().trim();
    const filtrados = simuladosCache.filter(sm => {
      const t = String(sm.titulo || "").toLowerCase();
      const tur = String(sm.turma || "").toLowerCase();
      const curso = String(sm.curso || "").toLowerCase();
      return !filtro || t.includes(filtro) || tur.includes(filtro) || curso.includes(filtro);
    });

    const total = filtrados.length;
    lastTotalS = total;
    const infoTotal = document.getElementById("infoTotalSimulados");
    if (infoTotal) infoTotal.innerText = `Total: ${total}`;

    const inicio = (page - 1) * limit;
    const pageRows = filtrados.slice(inicio, inicio + limit);

    renderTabela(pageRows);
    atualizarPag(total);
  }

  // ---------- ações globais ----------

  // ---------- replicar (implantação) ----------
  let repSimId = null;

  function garantirModalReplicar() {
    if (document.getElementById("modalBackdropReplicar")) return;

    const bd = document.createElement("div");
    bd.className = "modal-backdrop";
    bd.id = "modalBackdropReplicar";
    bd.style.display = "none";

    bd.innerHTML = `
      <div class="modal">
        <div class="modal-header">
          <h3 id="tituloModalReplicar">REPLICAR SIMULADO</h3>
          <button class="btn-close" id="fecharModalReplicarBtn" type="button" aria-label="Fechar">X</button>
        </div>

        <div class="modal-body">
          <div id="repMsgErro" class="alert-erro" style="display:none; margin-bottom:12px;"></div>

          <div class="box-info" style="margin-bottom:12px;">
            <div><b>Avaliação:</b> <span id="repSimTitulo">-</span></div>
            <div><b>Turma atual:</b> <span id="repTurmaAtual">-</span></div>
          </div>

          <div class="field" style="margin-top:10px;">
            <label>Selecione a nova turma</label>
            <select id="repNovaTurma"></select>
            <small style="opacity:.8;">As turmas são buscadas automaticamente do cadastro de alunos (ano atual).</small>
          </div>

          <div class="modal-actions">
            <button class="btn btn-secondary" id="cancelarModalReplicar" type="button">Cancelar</button>
            <button class="btn" id="confirmarReplicar" type="button">Replicar</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(bd);

    const fechar = () => {
      document.getElementById("modalBackdropReplicar").style.display = "none";
      document.getElementById("repMsgErro").style.display = "none";
      document.getElementById("repMsgErro").innerText = "";
      repSimId = null;
    };

    document.getElementById("fecharModalReplicarBtn").onclick = fechar;
    document.getElementById("cancelarModalReplicar").onclick = fechar;

    document.getElementById("confirmarReplicar").onclick = async () => {
      const sel = document.getElementById("repNovaTurma");
      const turma = String(sel.value || "").trim();
      if (!repSimId) return;
      if (!turma) return mostrarErroReplicar("Selecione a nova turma.");

      try {
        await api(`/api/admin/simulados/${repSimId}/replicar`, {
          method: "POST",
          body: { turma }
        });
        fechar();
        page = 1;
        await carregar();
        alert("Avaliação replicado com sucesso!");
      } catch (e) {
        mostrarErroReplicar(e.message || "Erro ao replicar simulado.");
      }
    };
  }

  function mostrarErroReplicar(msg) {
    const box = document.getElementById("repMsgErro");
    if (!box) return alert(msg);
    box.innerText = msg;
    box.style.display = "block";
  }

  async function abrirModalReplicar(id) {
    garantirModalReplicar();

    const sm = simuladosCache.find(x => Number(x.id) === Number(id));
    if (!sm) return alert("Avaliação não encontrado.");

    repSimId = Number(id);

    document.getElementById("repSimTitulo").innerText = sm.titulo || "-";
    document.getElementById("repTurmaAtual").innerText = sm.turma || "-";

    // carregar turmas do ano atual
    let turmas = [];
    try {
      const r = await api("/api/admin/turmas-ano-atual");
      turmas = (r.turmas || []).map(t => String(t).trim()).filter(Boolean);
    } catch (e) {
      turmas = [];
    }

    // remove turma atual
    turmas = turmas.filter(t => t !== String(sm.turma || "").trim());

    const sel = document.getElementById("repNovaTurma");
    sel.innerHTML = "";
    if (!turmas.length) {
      const opt = document.createElement("option");
      opt.value = "";
      opt.innerText = "Nenhuma turma disponível";
      sel.appendChild(opt);
    } else {
      for (const t of turmas) {
        const opt = document.createElement("option");
        opt.value = t;
        opt.innerText = t;
        sel.appendChild(opt);
      }
    }

    document.getElementById("modalBackdropReplicar").style.display = "flex";
  }

  // ---------- reaplicar (reabrir para não realizados) ----------
  let reapSimId = null;
  let reapDuracaoMin = 90;

  function toInputDateTime(valor) {
    if (!valor) return "";
    return String(valor).replace(" ", "T").slice(0, 16);
  }

  function nowInputDateTime() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function formatLocalInput(dt) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  }

  function addMinutesInput(baseInput, minutos) {
    try {
      const dt = new Date(baseInput);
      if (Number.isNaN(dt.getTime())) return baseInput;
      dt.setMinutes(dt.getMinutes() + minutos);
      return formatLocalInput(dt);
    } catch (_) {
      return baseInput;
    }
  }

  function garantirModalReaplicar() {
    if (document.getElementById("modalBackdropReaplicar")) return;

    const bd = document.createElement("div");
    bd.className = "modal-backdrop";
    bd.id = "modalBackdropReaplicar";
    bd.style.display = "none";

    bd.innerHTML = `
      <div class="modal">
        <div class="modal-header">
          <h3 id="tituloModalReaplicar">REAPLICAR SIMULADO</h3>
          <button class="btn-close" id="fecharModalReaplicarBtn" type="button" aria-label="Fechar">X</button>
        </div>

        <div class="modal-body">
          <div id="reapMsgErro" class="alert-erro" style="display:none; margin-bottom:12px;"></div>

          <div class="box-info" style="margin-bottom:12px;">
            <div><b>Avaliação:</b> <span id="reapSimTitulo">-</span></div>
            <div><b>Turma:</b> <span id="reapTurmaAtual">-</span></div>
            <div style="opacity:.85;margin-top:6px;">Reabre apenas para quem <b>não realizou</b>.</div>
          </div>

          <div class="form-grid">
            <div class="field">
              <label>Novo início</label>
              <input id="reapInicio" type="datetime-local" />
            </div>
          </div>
          <div style="opacity:.8;margin-top:6px;">Duração padrão: 90 minutos.</div>

          <div class="modal-actions">
            <button class="btn btn-secondary" id="cancelarModalReaplicar" type="button">Cancelar</button>
            <button class="btn" id="confirmarReaplicar" type="button">Reaplicar</button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(bd);

    const fechar = () => {
      document.getElementById("modalBackdropReaplicar").style.display = "none";
      document.getElementById("reapMsgErro").style.display = "none";
      document.getElementById("reapMsgErro").innerText = "";
      reapSimId = null;
    };

    document.getElementById("fecharModalReaplicarBtn").onclick = fechar;
    document.getElementById("cancelarModalReaplicar").onclick = fechar;

    document.getElementById("confirmarReaplicar").onclick = async () => {
      const inicio = String(document.getElementById("reapInicio").value || "").trim();
      if (!reapSimId) return;
      if (!inicio) return mostrarErroReaplicar("Informe a data e hora de início.");
      const fim = addMinutesInput(inicio, Number(reapDuracaoMin || 90));

      try {
        await api(`/api/admin/simulados/${reapSimId}/reaplicar`, {
          method: "POST",
          body: { inicio_em: inicio.replace("T", " "), fim_em: fim.replace("T", " ") }
        });
        fechar();
        await carregar();
        alert("Avaliação reaplicado com sucesso!");
      } catch (e) {
        mostrarErroReaplicar(e.message || "Erro ao reaplicar simulado.");
      }
    };
  }

  function mostrarErroReaplicar(msg) {
    const box = document.getElementById("reapMsgErro");
    if (!box) return alert(msg);
    box.innerText = msg;
    box.style.display = "block";
  }

  async function abrirModalReaplicar(id) {
    garantirModalReaplicar();

    const sm = simuladosCache.find(x => Number(x.id) === Number(id));
    if (!sm) return alert("Avaliação não encontrado.");

    reapSimId = Number(id);
    reapDuracaoMin = Number(sm.duracao_min || 90);

    document.getElementById("reapSimTitulo").innerText = sm.titulo || "-";
    document.getElementById("reapTurmaAtual").innerText = sm.turma || "-";

    const inicioPadrao = toInputDateTime(sm.inicio_em) || nowInputDateTime();

    document.getElementById("reapInicio").value = inicioPadrao;

    document.getElementById("modalBackdropReaplicar").style.display = "flex";
  }

  window.abrirSimulado = (id) => {
    window.location.href = `simulado-detalhe.html?id=${id}`;
  };

  window.imprimirSimulado = async (id) => {
    try {
      const colegioPadrao = localStorage.getItem("avaliar_print_colegio") || "";
      const colegioNome = window.prompt("Digite o nome do colégio para o cabeçalho da impressão:", colegioPadrao);
      if (colegioNome === null) return;
      const colegioFinal = String(colegioNome || "").trim();
      localStorage.setItem("avaliar_print_colegio", colegioFinal);

      const r = await api(`/api/simulados/${id}`);
      if (!r?.ok) {
        throw new Error(r?.msg || "Erro ao carregar avaliação para impressão.");
      }

      const simulado = r.simulado || {};
      let alunosTurma = [];
      try {
        const packResp = await api(`/api/admin/simulados/${id}/print-pack`);
        alunosTurma = (packResp.alunos || []).map((aluno) => ({
          nome: String(aluno.nome || "").trim(),
          matricula: String(aluno.matricula || "").trim(),
          correction_token: String(aluno.correction_token || "").trim(),
        }));
      } catch (_) {
        alunosTurma = [];
      }

      if (!alunosTurma.length) {
        alert("Todos os alunos dessa turma já realizaram a avaliação. Não há provas pendentes para imprimir.");
        return;
      }

      const html = montarHtmlImpressaoSimulado(
        simulado,
        Array.isArray(r.questoes) ? r.questoes : [],
        alunosTurma,
        colegioFinal
      );
      const w = window.open("", "_blank");
      if (!w) {
        alert("Não foi possível abrir a janela de impressão.");
        return;
      }

      w.document.open();
      w.document.write(html);
      w.document.close();
      w.onload = () => {
        w.focus();
        w.print();
      };
    } catch (e) {
      alert(e.message || "Erro ao preparar impressão.");
    }
  };

  window.replicarSimulado = (id) => {
  // Implementação real é definida dentro do initSimulados() (onde temos acesso ao cache da lista).
  if (typeof window.__replicarSimuladoImpl === "function") {
    return window.__replicarSimuladoImpl(id);
  }
  alert("Replicar: carregando...");
};

window.reaplicarSimulado = (id) => {
  abrirModalReaplicar(id);
};


  window.editarSimulado = async (id) => {
    if (s.perfil !== "admin") return alert("Somente ADMIN pode editar simulados.");

    const sm = simuladosCache.find(x => Number(x.id) === Number(id));
    if (!sm) return alert("Avaliação não encontrado.");

    editSimuladoId = Number(id);
    await abrirModalSimulado("Editar Avaliação");

    preencherSimuladoForm({
      titulo: sm.titulo,
      unidade: sm.unidade,
      curso: sm.curso,
      turma: sm.turma,
      inicio_em: sm.inicio_em,
      duracao_min: sm.duracao_min || 90,
      num_questoes: sm.num_questoes,
      valor_total: sm.valor_total
    });
  };

  window.excluirSimulado = async (id) => {
    if (s.perfil !== "admin") return alert("Somente ADMIN pode excluir simulados.");
    if (!confirm("Excluir simulado?")) return;

    try {
      await api(`/api/admin/simulados/${id}`, { method:"DELETE" });
      await carregar();
    } catch (e) {
      alert(e.message || "Erro ao excluir.");
    }
  };

  // ---------- eventos de UI ----------
  document.getElementById("btnNovoSimulado")?.addEventListener("click", async () => {
    if (s.perfil !== "admin") {
      alert("Somente ADMIN pode criar simulados.");
      return;
    }

    editSimuladoId = null;
    await abrirModalSimulado("Novo Avaliação");

    preencherSimuladoForm({
      titulo: "",
      unidade: "I UNIDADE",
      curso: "",
      turma: "",
      inicio_em: "",
      duracao_min: 90,
      num_questoes: null,
      valor_total: null
    });
  });

  // busca
  let tmr = null;
  document.getElementById("buscaSimulado")?.addEventListener("input",(e)=>{
    clearTimeout(tmr);
    tmr = setTimeout(()=>{
      search = e.target.value || "";
      page = 1;
      carregar();
    }, 200);
  });

  // paginação
  document.getElementById("selectPorPaginaS")?.addEventListener("change",(e)=>{
    limit = Number(e.target.value || 5);
    page = 1;
    carregar();
  });
  document.getElementById("btnPrimeiraS")?.addEventListener("click",()=>{ page = 1; carregar(); });
  document.getElementById("btnPrevS")?.addEventListener("click",()=>{ page--; carregar(); });
  document.getElementById("btnNextS")?.addEventListener("click",()=>{ page++; carregar(); });
  document.getElementById("btnUltimaS")?.addEventListener("click",()=>{
    const totalPaginas = Math.max(1, Math.ceil(lastTotalS / limit));
    page = totalPaginas;
    carregar();
  });

  // init
  await carregar();
}
});
let simuladoAtual = null;
window.initSimuladoDetalhe = async function () {
  const s = await ensureSession({ redirect: true });
  if (!s) return;
  renderHeader(s.perfil);
  renderActionLegend([
    { label: "Adicionar", icon: "add" },
    { label: "Editar", icon: "edit" },
    { label: "Excluir", icon: "trash" }
  ], document.querySelector(".panel-body"), ".toolbar");

  const params = new URLSearchParams(window.location.search);
  const simuladoId = Number(params.get("id"));
  if (!simuladoId) {
    alert("Avaliação inválido.");
    return;
  }
  let ctxAtual = null;

  const simInfo = document.getElementById("simInfo");
  const tbody = document.querySelector("#tabelaQuestoesSimulado tbody");
  const qCount = document.getElementById("qCount");
  const qMax = document.getElementById("qMax");

  const btnCriar = document.getElementById("btnCriarQuestao");
  const btnBanco = document.getElementById("btnAdicionarBanco");
  let modalVerQuestao = null;

  function garantirModalVerQuestao(){
    if (modalVerQuestao) return;
    const bd = document.createElement("div");
    bd.className = "modal-backdrop";
    bd.id = "modalVerQuestao";
    bd.style.display = "none";
    bd.innerHTML = `
      <div class="modal" style="max-width:860px;">
        <div class="modal-header">
          <span>Visualizar questão</span>
          <button class="btn-sm" id="fecharVerQuestao">X</button>
        </div>
        <div class="modal-body" id="verQuestaoBody"></div>
      </div>
    `;
    document.body.appendChild(bd);
    bd.querySelector("#fecharVerQuestao").addEventListener("click", () => {
      bd.style.display = "none";
    });
    modalVerQuestao = bd;
  }

  function abrirModalVerQuestao(q){
    garantirModalVerQuestao();
    const body = modalVerQuestao.querySelector("#verQuestaoBody");
    if (body){
      const imagemUrl = normalizeImageUrl(q.imagem_url);
      const imagemUrlSafe = imagemUrl
        ? imagemUrl
            .replace(/&/g, "&amp;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
        : "";
      const img = imagemUrl
        ? `<div class="q-img"><img src="${imagemUrlSafe}" alt="Imagem da questão" onerror="this.closest('.q-img')?.remove()" /></div>`
        : "";
      body.innerHTML = `
          <div class="field" style="margin-bottom:10px;">
            <label>Enunciado</label>
            <div>${formatQuestionText(q.enunciado || "")}</div>
          </div>
        ${img}
        <div class="form-grid">
          <div class="field"><label>A</label><div>${escapeHtml(q.alternativa_a || "")}</div></div>
          <div class="field"><label>B</label><div>${escapeHtml(q.alternativa_b || "")}</div></div>
          <div class="field"><label>C</label><div>${escapeHtml(q.alternativa_c || "")}</div></div>
          <div class="field"><label>D</label><div>${escapeHtml(q.alternativa_d || "")}</div></div>
          <div class="field"><label>E</label><div>${escapeHtml(q.alternativa_e || "")}</div></div>
          <div class="field"><label>Correta</label><div>${escapeHtml(q.correta || "")}</div></div>
          <div class="field"><label>Disciplina</label><div>${escapeHtml(q.disciplina_nome || q.materia || "-")}</div></div>
        </div>
      `;
    }
    modalVerQuestao.style.display = "flex";
  }

  async function carregar() {
    const r = await api(`/api/simulados/${simuladoId}`);
    if (!r.ok) {
      alert(r.msg || "Erro ao carregar simulado.");
      return;
    }

    const s = r.simulado;
    simuladoAtual = s;
const ctx = {
  curso: simuladoAtual?.curso || "",
  serie: simuladoAtual?.turma || "",
  unidade: simuladoAtual?.unidade || "",
  ano: anoAtual()
};

await carregarDisciplinas(ctx);


    simInfo.innerHTML = `
      <div style="display:grid; grid-template-columns: 1fr 1fr; gap:10px;">
        <div><b>Título:</b> ${escapeHtml(s.titulo)}</div>
        <div><b>Status:</b> ${escapeHtml(s.status)}</div>
        <div><b>Curso:</b> ${escapeHtml(s.curso || "-")}</div>
        <div><b>Turma:</b> ${escapeHtml(s.turma || "-")}</div>
        <div><b>Unidade:</b> ${escapeHtml(s.unidade || "-")}</div>
        <div><b>Data/Hora:</b> ${escapeHtml(s.inicio_em || "-")} → ${escapeHtml(s.fim_em || "-")}</div>
        <div><b>Duração:</b> ${Number(s.duracao_min || 90)} min</div>
        <div><b>Limite questões:</b> ${Number(s.num_questoes || 0)}</div>
      </div>
    `;

    qCount.textContent = String(r.total_questoes || 0);
    qMax.textContent = String(s.num_questoes || 0);

    const atingiu = Number(r.total_questoes || 0) >= Number(s.num_questoes || 0);
    btnCriar.disabled = atingiu;
    btnBanco.disabled = atingiu;
    const limiteMsg = document.getElementById("limiteMsg");
    if (limiteMsg) {
      limiteMsg.style.display = atingiu ? "block" : "none";
    }

    tbody.innerHTML = "";
    for (const q of r.questoes) {
      const tr = document.createElement("tr");
      const tabelaSimQ = document.getElementById("tabelaQuestoesSimulado");
      if (tabelaSimQ) tabelaSimQ.classList.add("table-mobile");
      tr.innerHTML = `
        <td data-label="Enunciado">${escapeHtml(q.enunciado || "")}</td>
        <td data-label="Correta">${escapeHtml(q.correta || "")}</td>
        <td data-label="Matéria">${escapeHtml(q.disciplina_nome || q.materia || "")}</td>
        <td data-label="Cadastrada por">${escapeHtml(q.professor_nome || q.criada_por_matricula || "-")}</td>
        <td>
          ${actionBtn({ label: "Ver", icon: "view", cls: "btn-neutral", attrs: `data-acao="ver" data-qid="${q.id}"` })}
          ${actionBtn({ label: "Editar", icon: "edit", cls: "btn-neutral", attrs: `data-acao="editar" data-qid="${q.id}"` })}
          ${actionBtn({ label: "Remover", icon: "trash", cls: "btn-danger", attrs: `data-acao="remover" data-qid="${q.id}"` })}
        </td>
      `;
      tbody.appendChild(tr);
    }
  }

  // remover questão
  tbody.addEventListener("click", async (e) => {
    const b = e.target.closest("button[data-acao]");
    if (!b) return;
    const acao = b.dataset.acao;
    const qid = Number(b.dataset.qid);

    if (acao === "ver") {
      try {
        const r = await api(`/api/questoes/${qid}`);
        if (!r.ok) return alert(r.msg || "Questao nao encontrada.");
        abrirModalVerQuestao(r.questao || {});
      } catch (err) {
        alert(err.message || "Erro ao carregar questao.");
      }
      return;
    }

    if (acao === "editar") {
      try {
        await abrirEditarQuestao(qid);
      } catch (err) {
        alert(err.message || "Erro ao abrir edicao.");
      }
      return;
    }

    if (acao === "remover") {
      const ok = confirm("Remover esta questão do simulado?");
      if (!ok) return;
      const r = await api(`/api/simulados/${simuladoId}/questoes/${qid}`, { method: "DELETE" });
      if (!r.ok) alert(r.msg || "Erro ao remover.");
      await carregar();
    }
  });

  // por enquanto: criar questão (simples via prompt) — já já a gente troca por modal igual padrão
    // ============================
  // MODAL: CRIAR QUESTÃO (COM IMAGEM)
  // ============================
  const modalCQ = document.getElementById("modalCriarQuestao");
  const fecharCQ = document.getElementById("fecharCriarQuestao");
  const cancelarCQ = document.getElementById("cancelarCriarQuestao");
  const salvarCQ = document.getElementById("salvarCriarQuestao");
  const erroCQ = document.getElementById("erroCriarQuestao");

  const cqSerie = document.getElementById("cqSerie");
  const cqCurso = document.getElementById("cqCurso");
  const cqUnidade = document.getElementById("cqUnidade");

  const cqEnunciado = document.getElementById("cqEnunciado");
  const cqImagem = document.getElementById("cqImagem");
  const cqPreviewWrap = document.getElementById("cqPreviewWrap");
  const cqPreview = document.getElementById("cqPreview");

  // ============================
  // LIGHTBOX (clicar para ampliar)
  // ============================
  function garantirLightbox() {
    if (document.getElementById("imgLightbox")) return;

    const lb = document.createElement("div");
    lb.className = "img-lightbox";
    lb.id = "imgLightbox";
    lb.innerHTML = `
      <div class="box">
        <div class="top">
          <span>Imagem da questão</span>
          <button type="button" id="lbFechar">Fechar</button>
        </div>
        <div class="content">
          <img id="lbImg" alt="Imagem ampliada"/>
        </div>
      </div>
    `;
    document.body.appendChild(lb);

    const fechar = () => (lb.style.display = "none");
    lb.addEventListener("click", (e) => {
      if (e.target === lb) fechar();
    });
    document.getElementById("lbFechar").addEventListener("click", fechar);

    // ESC fecha
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") fechar();
    });
  }

  function abrirLightbox(src) {
    garantirLightbox();
    const lb = document.getElementById("imgLightbox");
    const img = document.getElementById("lbImg");
    img.src = src;
    lb.style.display = "flex";
  }

  // ao clicar no thumbnail abre grande
  if (cqPreview) {
    cqPreview.addEventListener("click", () => {
      const src = cqPreview.src;
      if (src) abrirLightbox(src);
    });
  }


  const cqA = document.getElementById("cqA");
  const cqB = document.getElementById("cqB");
  const cqC = document.getElementById("cqC");
  const cqD = document.getElementById("cqD");
  const cqE = document.getElementById("cqE");
  const cqCorreta = document.getElementById("cqCorreta");
  const cqDisciplina = document.getElementById("cqDisciplina");
  const colarAlternativas = document.getElementById("colarAlternativas");

  function showErroCQ(msg) {
      if (!erroCQ) return alert(msg);
      erroCQ.style.display = "block";
      erroCQ.textContent = msg;
    }

    function limparErroCQ() {
      if (!erroCQ) return;
      erroCQ.style.display = "none";
      erroCQ.textContent = "";
    }

  function limparCQ() {
    // sempre que abrimos em modo "criar"
    cqModo = "criar";
    cqEditId = null;
    cqImagemAtualUrl = null;

    // UI
    const titulo = document.querySelector("#modalCriarQuestao .modal-header span");
    if (titulo) titulo.textContent = "Criar questão";
      if (salvarCQ) salvarCQ.textContent = "Salvar";
      limparErroCQ();

    if (cqSerie) cqSerie.textContent = simuladoAtual?.turma || "-";
    if (cqCurso) cqCurso.textContent = simuladoAtual?.curso || "-";
    if (cqUnidade) cqUnidade.textContent = simuladoAtual?.unidade || "-";

    if (cqEnunciado) cqEnunciado.value = "";
    if (cqImagem) cqImagem.value = "";

    if (cqPreviewWrap) cqPreviewWrap.style.display = "none";
    if (cqPreview) cqPreview.src = "";

    if (cqA) cqA.value = "";
    if (cqB) cqB.value = "";
    if (cqC) cqC.value = "";
    if (cqD) cqD.value = "";
    if (cqE) cqE.value = "";
    if (cqCorreta) cqCorreta.value = "";
    if (cqDisciplina) cqDisciplina.value = "";
    if (colarAlternativas) colarAlternativas.value = "";
  }

  function abrirModalCQ() {
    if (!modalCQ) {
      alert("Modal 'Criar Questão' não encontrado no HTML.");
      return;
    }
    limparCQ();
    modalCQ.style.display = "flex";
  }

  function fecharModalCQ() {
    if (modalCQ) modalCQ.style.display = "none";
  }

  // Preview da imagem
  if (cqImagem) {
  cqImagem.addEventListener("change", () => {
    const file = cqImagem.files?.[0];
    if (!file) {
      if (cqPreviewWrap) cqPreviewWrap.style.display = "none";
      if (cqPreview) cqPreview.src = "";
      return;
    }

    const url = URL.createObjectURL(file);
    if (cqPreview) cqPreview.src = url;
    if (cqPreviewWrap) cqPreviewWrap.style.display = "block";
  });
}


  // Botões do modal
  if (fecharCQ) fecharCQ.addEventListener("click", fecharModalCQ);
  if (cancelarCQ) cancelarCQ.addEventListener("click", fecharModalCQ);
  const btnNovaDisc = document.getElementById("btnNovaDisciplina");
if (btnNovaDisc) {
  btnNovaDisc.onclick = async () => {
    if (!simuladoAtual) return alert("Avaliação ainda não carregou.");
  
    await cadastrarDisciplina(ctx);
  };
}

  // SUBSTITUI O PROMPT: botão Criar Questão abre modal
  btnCriar.addEventListener("click", () => {
    abrirModalCQ();
  });


  // Salvar questão (com upload opcional)
    async function salvarQuestaoDoModal() {
      if (!simuladoAtual) {
        alert("Avaliação ainda não carregou.");
        return;
      }

    const enunciado = (document.getElementById("cqEnunciado")?.value || "").trim();
    const alternativa_a = (document.getElementById("cqA")?.value || "").trim();
    const alternativa_b = (document.getElementById("cqB")?.value || "").trim();
    const alternativa_c = (document.getElementById("cqC")?.value || "").trim();
    const alternativa_d = (document.getElementById("cqD")?.value || "").trim();
    const alternativa_e = (document.getElementById("cqE")?.value || "").trim();
      const correta = (document.getElementById("cqCorreta")?.value || "").trim();
  
      const disciplina_id = (document.getElementById("cqDisciplina")?.value || "").trim();
      limparErroCQ();

      if (!enunciado) {
        showErroCQ("Informe o enunciado da questão.");
        document.getElementById("cqEnunciado")?.focus();
        return;
      }
      if (!disciplina_id) {
        showErroCQ("Selecione a disciplina antes de salvar a questão.");
        document.getElementById("cqDisciplina")?.focus();
        return;
      }
      if (!alternativa_a || !alternativa_b || !alternativa_c || !alternativa_d) {
        showErroCQ("Preencha as alternativas A, B, C e D.");
        (!alternativa_a ? document.getElementById("cqA")
          : !alternativa_b ? document.getElementById("cqB")
          : !alternativa_c ? document.getElementById("cqC")
          : document.getElementById("cqD"))?.focus();
        return;
      }
      if (!correta) {
        showErroCQ("Selecione a alternativa correta.");
        document.getElementById("cqCorreta")?.focus();
        return;
      }

    // 1) upload imagem (se houver)
    let imagem_url = (cqModo === "editar") ? (cqImagemAtualUrl || null) : null;
    const file = document.getElementById("cqImagem")?.files?.[0];
    if (file) {
      const fd = new FormData();
      fd.append("imagem", file);
      const up = await fetch("/api/upload/questao-imagem", { method: "POST", body: fd });
      const upData = await up.json().catch(() => ({}));
      if (!up.ok || upData.ok === false) {
        showErroCQ(upData.msg || "Erro ao enviar imagem.");
        return;
      }
      imagem_url = upData.url;
    }

    try {
      // 2) dependendo do modo: CRIAR ou EDITAR
      if (cqModo === "editar" && cqEditId) {
        const payload = {
          enunciado,
          alternativa_a,
          alternativa_b,
          alternativa_c,
          alternativa_d,
          alternativa_e: alternativa_e || null,
          correta,
          disciplina_id: disciplina_id || null,
          imagem_url,
          // campos legados não usados na UI (mantemos nulos)
          materia: null,
          tags: null,
        };

        const r = await api(`/api/questoes/${cqEditId}`, { method: "PUT", body: payload });
        if (!r.ok) {
          showErroCQ(r.msg || "Erro ao atualizar questão.");
          return;
        }

        fecharModalCQ();
        await carregar();
        // Atualiza a listagem do Banco de Questões no curso atualmente selecionado
        const ctx = buildBQContext();
        await listarBanco(ctx);
        alert("Questão atualizada!");
        return;
      }

      // CRIAR: cria questão no contexto do simulado (já vincula e respeita limite)
      const payload = {
        enunciado,
        alternativa_a,
        alternativa_b,
        alternativa_c,
        alternativa_d,
        alternativa_e: alternativa_e || null,
        correta,
        disciplina_id: disciplina_id || null,
        imagem_url
      };

      const r = await api(`/api/simulados/${simuladoId}/questoes/criar`, { method: "POST", body: payload });
      if (!r.ok) {
        showErroCQ(r.msg || "Erro ao salvar questão.");
        return;
      }

      fecharModalCQ();
      await carregar();
      alert("Questão cadastrada e adicionada ao simulado!");
    } catch (e) {
      console.error(e);
      showErroCQ(e.message || "Erro ao salvar questão.");
    }
  }

  if (salvarCQ) salvarCQ.addEventListener("click", salvarQuestaoDoModal);


  // adicionar do banco (simples agora)
  
  // ============================
  // BANCO DE QUESTÕES (modal + filtros)
  // ============================
  const modalBQ = document.getElementById("modalBancoQuestoes");
  const fecharBQ = document.getElementById("fecharBancoQuestoes");
  const tbodyBQ = document.getElementById("tbodyBancoQuestoes");

  const fCurso = document.getElementById("fCurso");
  const fUnidade = document.getElementById("fUnidade");
  const fAnoBanco = document.getElementById("fAnoBanco");
  const fDisciplina = document.getElementById("fDisciplina");
  const fBusca = document.getElementById("fBusca");

  const bqPrev = document.getElementById("bqPrev");
  const bqNext = document.getElementById("bqNext");
  const bqInfo = document.getElementById("bqInfo");

  let bqPage = 1;
  // No Banco de Questões (modal) mostramos no máximo 5 por página
  const bqLimit = 5;
  let bqTotal = 0;
  let bqDebounce = null;

function abrirBQ() { modalBQ.classList.add("show"); }
function fecharBQModal() { modalBQ.classList.remove("show"); }

  if (fecharBQ) fecharBQ.addEventListener("click", fecharBQModal);
  if (modalBQ) {
    modalBQ.addEventListener("click", (e) => {
      // fecha clicando fora (na área escura do modal)
      if (e.target === modalBQ) fecharBQModal();
    });
  }

  function buildBQContext() {
    const cursoSel = (fCurso?.value || simuladoAtual?.curso || "").trim();
    let unidadeSel = String(fUnidade?.value || simuladoAtual?.unidade || "").trim();
    const anoSel = simuladoAtual?.ano || anoAtual();

    if (cursoSel && simuladoAtual?.curso && cursoSel !== simuladoAtual.curso) {
      unidadeSel = "";
    }

    return { curso: cursoSel, unidade: unidadeSel, serie: "", ano: anoSel };
  }

  async function carregarDisciplinasFiltro(ctx) {
    if (!fDisciplina) return;
    fDisciplina.innerHTML = `<option value="">Todas</option>`;

    // Se o curso não estiver definido, não chama a API (evita modal quebrar)
    if (!ctx?.curso) return;

    try {
      const data = await api(`/api/disciplinas?curso=${encodeURIComponent(ctx.curso)}&serie=${encodeURIComponent(ctx.serie)}&unidade=${encodeURIComponent(ctx.unidade)}&ano=${encodeURIComponent(ctx.ano)}`);
      const list = (data && data.ok && Array.isArray(data.disciplinas)) ? data.disciplinas : [];
      for (const d of list) {
        const opt = document.createElement("option");
        opt.value = String(d.id);
        opt.textContent = d.nome;
        fDisciplina.appendChild(opt);
      }
    } catch (e) {
      console.error("Erro ao carregar disciplinas (filtro):", e);
    }
  }

  async function listarBanco(ctx) {
    if (!tbodyBQ) return;

    const disciplina_id = fDisciplina?.value || "";
    const search = (fBusca?.value || "").trim();
    const anoFiltro = String(fAnoBanco?.value || "").trim();

    const cursoSel = (fCurso?.value || ctx.curso || "").trim();
    const unidadeSel = String(ctx.unidade || "").trim();
    const serieSel = String(ctx.serie || "").trim();

    const qs = new URLSearchParams({
      ano: String(anoFiltro || ctx.ano),
      curso: cursoSel,
      unidade: unidadeSel,
      serie: serieSel,
      page: String(bqPage),
      limit: String(bqLimit),
    });
    if (!anoFiltro) qs.set("all_anos", "1");
    if (simuladoId) qs.set("simulado_id", String(simuladoId));

    if (disciplina_id) qs.set("disciplina_id", disciplina_id);
    if (search) qs.set("search", search);

    try {
      const r = await api(`/api/questoes?${qs.toString()}`);

      if (!r || r.ok !== true) {
        tbodyBQ.innerHTML = `<tr><td colspan="6">Erro ao carregar.</td></tr>`;
        return;
      }

      bqTotal = Number(r.total || 0);
      const totalPag = Math.max(1, Math.ceil(bqTotal / bqLimit));
      if (bqInfo) bqInfo.textContent = `Página ${bqPage} de ${totalPag} — Total: ${bqTotal}`;

      const rows = Array.isArray(r.rows) ? r.rows : [];
      if (rows.length === 0) {
        tbodyBQ.innerHTML = `<tr><td colspan="5">Nenhuma questão encontrada.</td></tr>`;
      } else {
        const tabelaBQ = tbodyBQ.closest("table");
        if (tabelaBQ) tabelaBQ.classList.add("table-mobile");
        tbodyBQ.innerHTML = rows.map(q => {
          const podeExcluirQuestao = s.perfil === "admin" || String(q.criada_por_matricula || "").trim() === String(s.matricula || "").trim();
          return `
            <tr>
              <td data-label="Enunciado">${escapeHtml(q.enunciado || "")}</td>
              <td data-label="Correta">${escapeHtml(q.correta || "")}</td>
              <td data-label="Disciplina">${escapeHtml(q.disciplina_nome || q.materia || "")}</td>
              <td data-label="Cadastrada por">${escapeHtml(q.professor_nome || q.criada_por_matricula || "-")}</td>
              <td data-label="Ações" style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;">
                ${actionBtn({ label: "Adicionar", icon: "add", cls: "btn-success", attrs: `data-add="${q.id}"` })}
                ${actionBtn({ label: "Editar", icon: "edit", cls: "btn-neutral", attrs: `data-edit="${q.id}"` })}
                ${podeExcluirQuestao ? actionBtn({ label: "Excluir", icon: "trash", cls: "btn-danger", attrs: `data-del="${q.id}"` }) : ""}
              </td>
            </tr>
          `;
        }).join("");
        }

      if (bqPrev) bqPrev.disabled = bqPage <= 1;
      if (bqNext) bqNext.disabled = bqPage >= totalPag;

    } catch (e) {
      console.error("Erro ao listar banco:", e);
      tbodyBQ.innerHTML = `<tr><td colspan="6">Erro ao carregar.</td></tr>`;
    }
  }

  // ----------------------------
  // Editar questão usando o MESMO modal de criação (modo edição)
  // ----------------------------
  let cqModo = "criar"; // criar | editar
  let cqEditId = null;
  let cqImagemAtualUrl = null; // usada no modo editar, caso não escolha nova imagem

  async function abrirEditarQuestao(qid) {
    try {
      const r = await api(`/api/questoes/${qid}`);
      if (!r.ok) throw new Error(r.msg || "Questão não encontrada");
      const q = r.questao;

      cqModo = "editar";
      cqEditId = Number(q.id);
      cqImagemAtualUrl = normalizeImageUrl(q.imagem_url) || null;

      // Atualiza "contexto" mostrado no topo do modal (agora reflete a questão, não o simulado)
      if (cqSerie) cqSerie.textContent = q.serie || "-";
      if (cqCurso) cqCurso.textContent = q.curso || "-";
      if (cqUnidade) cqUnidade.textContent = q.unidade || "-";

      // Campos
      if (cqEnunciado) cqEnunciado.value = q.enunciado || "";
      if (cqA) cqA.value = q.alternativa_a || "";
      if (cqB) cqB.value = q.alternativa_b || "";
      if (cqC) cqC.value = q.alternativa_c || "";
      if (cqD) cqD.value = q.alternativa_d || "";
      if (cqE) cqE.value = q.alternativa_e || "";
      if (cqCorreta) cqCorreta.value = (q.correta || "").toUpperCase();

      // Imagem: mostra preview se existir
      if (cqImagem) cqImagem.value = "";
      if (cqPreviewWrap && cqPreview) {
        if (cqImagemAtualUrl) {
          cqPreview.src = cqImagemAtualUrl;
          cqPreviewWrap.style.display = "block";
        } else {
          cqPreview.src = "";
          cqPreviewWrap.style.display = "none";
        }
      }

      // Disciplinas (carrega pela "identidade" da questão)
      const ctxQ = {
        curso: q.curso,
        serie: q.serie,
        unidade: q.unidade,
        ano: q.ano || anoAtual(),
      };
      await carregarDisciplinas(ctxQ);
      const sel = document.getElementById("cqDisciplina");
      if (sel) sel.value = q.disciplina_id ? String(q.disciplina_id) : "";

      // UI
      const titulo = document.querySelector("#modalCriarQuestao .modal-header span");
      if (titulo) titulo.textContent = "Editar questão";
      if (salvarCQ) salvarCQ.textContent = "Atualizar";

      if (modalBQ) modalBQ.style.zIndex = "10000";
      if (modalCQ) modalCQ.style.zIndex = "10050";
      if (modalCQ) modalCQ.style.display = "flex";
    } catch (e) {
      console.error(e);
      alert(e.message || "Erro ao abrir edição");
    }
  }

  if (tbodyBQ) {
    tbodyBQ.addEventListener("click", async (e) => {
      const bAdd = e.target.closest("button[data-add]");
      const bEdit = e.target.closest("button[data-edit]");
      const bDel = e.target.closest("button[data-del]");

      // ADICIONAR AO SIMULADO
      if (bAdd) {
        const qid = Number(bAdd.dataset.add);
        if (!qid) return;

        const r = await api(`/api/simulados/${simuladoId}/questoes`, {
          method: "POST",
          body: { questao_id: qid }
        });

        if (!r.ok) {
          alert(r.msg || "Erro ao adicionar.");
          return;
        }

        await carregar();
        // Atualiza o banco para refletir mudanças (ex.: se você decidir não listar repetidas depois)
        const ctx = buildBQContext();
        await listarBanco(ctx);
        alert("Questão adicionada ao simulado!");
        return;
      }

      // EDITAR
      if (bEdit) {
        const qid = Number(bEdit.dataset.edit);
        if (!qid) return;
        await abrirEditarQuestao(qid);
        return;
      }

      // EXCLUIR
      if (bDel) {
        const qid = Number(bDel.dataset.del);
        if (!qid) return;
        const ok = confirm("Excluir esta questão do Banco de Questões?\n\nObs.: ela poderá ser removida dos simulados em que estiver vinculada.");
        if (!ok) return;

        try{
          await api(`/api/questoes/${qid}`, { method: "DELETE" });
        }catch(e){
          alert(e.message || "Você não pode apagar questões de outro professor.");
          return;
        }

        const ctx = buildBQContext();
        await listarBanco(ctx);
        await carregar();
        alert("Questão excluída.");
      }
    });
  }

  if (bqPrev) bqPrev.addEventListener("click", async () => {
    bqPage = Math.max(1, bqPage - 1);
    const ctx = buildBQContext();
    await listarBanco(ctx);
  });

  if (bqNext) bqNext.addEventListener("click", async () => {
    bqPage += 1;
    const ctx = buildBQContext();
    await listarBanco(ctx);
  });

  if (fCurso) fCurso.addEventListener("change", async () => {
    // Permite selecionar questões de outro curso (unidade permanece fixa)
    bqPage = 1;
    const ctx = buildBQContext();
    // Recarrega disciplinas de acordo com o curso escolhido
    await carregarDisciplinasFiltro(ctx);
    await listarBanco(ctx);
  });

  if (fDisciplina) fDisciplina.addEventListener("change", async () => {
    bqPage = 1;
    const ctx = buildBQContext();
    await listarBanco(ctx);
  });

  if (fAnoBanco) fAnoBanco.addEventListener("change", async () => {
    bqPage = 1;
    const ctx = buildBQContext();
    await listarBanco(ctx);
  });

  if (fBusca) fBusca.addEventListener("input", () => {
    clearTimeout(bqDebounce);
    bqDebounce = setTimeout(async () => {
      bqPage = 1;
      const ctx = buildBQContext();
      await listarBanco(ctx);
    }, 250);
  });

  // botão "Adicionar do banco" agora abre o modal com lista filtrada
  btnBanco.addEventListener("click", async () => {
    if (!simuladoAtual) return alert("Avaliação ainda não carregou.");

    const ctx = {
      curso: simuladoAtual.curso,
      serie: "",
      unidade: simuladoAtual.unidade,
      ano: simuladoAtual.ano || anoAtual()
    };

    if (fCurso) fCurso.value = ctx.curso;
    if (fUnidade) fUnidade.value = ctx.unidade;
    if (fAnoBanco) fAnoBanco.value = "";

    bqPage = 1;
    await carregarAnosBanco();
    await carregarDisciplinasFiltro(buildBQContext());
    await listarBanco(buildBQContext());
    abrirBQ();
  });

  async function carregarAnosBanco(){
    if (!fAnoBanco) return;
    fAnoBanco.innerHTML = `<option value="">Todos</option>`;
    try{
      const r = await api("/api/anos");
      const anos = (r.anos || []).map(Number).filter(n => Number.isFinite(n)).sort((a,b)=>b-a);
      fAnoBanco.innerHTML = `<option value="">Todos</option>` +
        anos.map(a => `<option value="${a}">${a}</option>`).join("");
    }catch(_){
      fAnoBanco.innerHTML = `<option value="">Todos</option>`;
    }
  }

document.getElementById('btnNovaDisciplina').onclick = async () => {
  try {
    if (!simuladoAtual) {
      alert("Avaliação ainda não carregou.");
      return;
    }

    // 1) cadastrar disciplina
    const nome = prompt("Nome da disciplina:");
    if (!nome) return;

    const r = await fetch("/api/disciplinas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nome })
    });

    const data = await r.json().catch(() => ({}));

    if (!r.ok || data.ok === false) {
      alert(data.msg || data.erro || "Erro ao cadastrar disciplina.");
      return;
    }

    // 2) recarregar lista e selecionar a nova
    const ctx = {
      curso: simuladoAtual.curso,
      serie: simuladoAtual.turma,
      unidade: simuladoAtual.unidade,
      ano: simuladoAtual.ano || anoAtual()
    };
    await carregarDisciplinas(ctx);

    const sel = document.getElementById("cqDisciplina");
    if (sel && data.id) sel.value = String(data.id);

  } catch (e) {
    console.error(e);
    alert("Erro inesperado ao cadastrar disciplina.");
  }
};

async function carregarDisciplinas(ctx){
  const sel = document.getElementById("cqDisciplina");
  if (!sel) return;

  sel.innerHTML = `<option value="">Carregando...</option>`;

  // se ctx ainda estiver vazio, não chama API (evita curso= vazio)
  if (!ctx?.curso || !ctx?.serie || !ctx?.unidade) {
    sel.innerHTML = `<option value="">Contexto do simulado inválido</option>`;
    return;
  }

  const qs = new URLSearchParams({
    curso: ctx.curso,
    serie: ctx.serie,
    unidade: ctx.unidade,
    ano: String(ctx.ano || anoAtual())
  });

  try {
    const data = await api(`/api/disciplinas?${qs.toString()}`);
    // pode vir como {disciplinas:[...]} ou direto [...]
    const lista = Array.isArray(data) ? data : (data.disciplinas || []);

    if (!Array.isArray(lista) || lista.length === 0) {
      sel.innerHTML = `<option value="">Nenhuma cadastrada</option>`;
      return;
    }

    sel.innerHTML =
      `<option value="">Selecione...</option>` +
      lista.map(d => `<option value="${d.id}">${escapeHtml(d.nome)}</option>`).join("");

    if (lista.length === 1) sel.value = String(lista[0].id);

  } catch (e) {
    sel.innerHTML = `<option value="">Erro ao carregar</option>`;
    console.error("Erro ao carregar disciplinas:", e);
  }
}


async function cadastrarDisciplina(ctx){
  const nome = prompt("Nome da disciplina/matéria:");
  if (!nome) return;

  const payload = {
    nome: nome.trim(),
    curso: ctx.curso,
    serie: ctx.serie,
    unidade: ctx.unidade,
    ano: ctx.ano
  };

  const resp = await fetch("/api/disciplinas", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify(payload)
  });

  const r = await resp.json();
  if (!resp.ok || !r.ok) {
    alert(r.msg || "Erro ao cadastrar disciplina.");
    return;
  }

  await carregarDisciplinas(ctx);

  const sel = document.getElementById("cqDisciplina");
  if (sel) sel.value = String(r.id);
}

  await carregar();
};

