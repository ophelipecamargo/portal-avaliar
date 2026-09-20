function $(id) {
  return document.getElementById(id);
}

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
  } catch (_) {}

  if (!res.ok) {
    const msg = (data && (data.msg || data.error)) ? (data.msg || data.error) : `Erro (${res.status})`;
    const err = new Error(msg);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

function setSessaoCache(obj) {
  sessionStorage.setItem("avalia_sess", JSON.stringify(obj));
}

function setPerfilOk(val) {
  if (val) sessionStorage.setItem("avalia_perfil_ok", "1");
  else sessionStorage.removeItem("avalia_perfil_ok");
}

function precisaTrocarSenha(sess) {
  return Number(sess?.primeiroAcessoTipo || 0) > 0;
}

function getSessao() {
  try {
    return JSON.parse(sessionStorage.getItem("avalia_sess") || "null");
  } catch (_) {
    return null;
  }
}

function toggleAjudaLogin(e) {
  if (e) e.preventDefault();
  const pop = $("ajudaLoginPop");
  if (!pop) return;
  pop.classList.toggle("show");
}

function toggleSenha(inputId, btn) {
  const input = $(inputId);
  if (!input || !btn) return;
  const mostrando = input.type === "text";
  input.type = mostrando ? "password" : "text";
  btn.setAttribute("aria-label", mostrando ? "Mostrar senha" : "Ocultar senha");
}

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

    setSessaoCache({
      matricula: r.user?.matricula,
      nome: r.user?.nome,
      perfil: r.user?.perfil,
      primeiroAcesso: !!r.primeiroAcesso,
      primeiroAcessoTipo: Number(r.primeiroAcessoTipo || (r.primeiroAcesso ? 1 : 0)),
    });
    setPerfilOk(false);

    const sessao = getSessao();
    if (precisaTrocarSenha(sessao)) {
      const tipo = Number(sessao?.primeiroAcessoTipo || 0);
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

window.toggleAjudaLogin = toggleAjudaLogin;
window.toggleSenha = toggleSenha;
window.login = login;
