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

async function initSolicitarSenha() {
  const form = $("formSolicitarSenha");
  const msg = $("solicitarMsg");
  const btn = $("btnSolicitarSenha");
  const btnHtml = btn ? btn.innerHTML : "";
  if (!form) return;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (msg) {
      msg.innerText = "";
      msg.style.color = "";
    }

    const matricula = $("solicMatricula")?.value?.trim();
    const email = $("solicEmail")?.value?.trim();
    const perfil = $("solicPerfil")?.value?.trim();

    if (!matricula || !email) {
      if (msg) {
        msg.innerText = "Informe matrícula e e-mail.";
        msg.style.color = "red";
      }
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

document.addEventListener("DOMContentLoaded", initSolicitarSenha);
