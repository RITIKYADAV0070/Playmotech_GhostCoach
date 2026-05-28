const app = document.querySelector("#app");
const state = {
  token: localStorage.getItem("ghostCoachToken"),
  user: JSON.parse(localStorage.getItem("ghostCoachUser") || "null"),
  sessions: [],
  selectedImage: null,
  activeSession: null,
  chat: []
};

function $(selector, root = document) {
  return root.querySelector(selector);
}

function formatDate(value) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(value));
}

function api(path, options = {}) {
  return fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
      ...(options.headers || {})
    }
  }).then(async response => {
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || "Request failed.");
    return payload;
  });
}

function saveAuth(payload) {
  state.token = payload.token;
  state.user = payload.user;
  localStorage.setItem("ghostCoachToken", payload.token);
  localStorage.setItem("ghostCoachUser", JSON.stringify(payload.user));
}

function render() {
  if (!state.token || !state.user) return renderAuth();
  renderDashboard();
}

function renderAuth() {
  app.innerHTML = $("#auth-template").innerHTML;
  const registerForm = $("#register-form");
  const loginForm = $("#login-form");
  const error = $("#auth-error");

  document.querySelectorAll("[data-auth-tab]").forEach(button => {
    button.addEventListener("click", () => {
      document.querySelectorAll("[data-auth-tab]").forEach(item => item.classList.remove("active"));
      button.classList.add("active");
      const login = button.dataset.authTab === "login";
      loginForm.classList.toggle("hidden", !login);
      registerForm.classList.toggle("hidden", login);
      error.textContent = "";
    });
  });

  registerForm.addEventListener("submit", async event => {
    event.preventDefault();
    error.textContent = "";
    try {
      const form = new FormData(registerForm);
      const payload = Object.fromEntries(form.entries());
      saveAuth(await api("/api/register", { method: "POST", body: JSON.stringify(payload) }));
      await loadSessions();
      renderDashboard();
    } catch (err) {
      error.textContent = err.message;
    }
  });

  loginForm.addEventListener("submit", async event => {
    event.preventDefault();
    error.textContent = "";
    try {
      const form = new FormData(loginForm);
      saveAuth(await api("/api/login", { method: "POST", body: JSON.stringify(Object.fromEntries(form.entries())) }));
      await loadSessions();
      renderDashboard();
    } catch (err) {
      error.textContent = err.message;
    }
  });
}

async function loadSessions() {
  const payload = await api("/api/sessions");
  state.sessions = payload.sessions || [];
  state.activeSession = state.sessions[0] || null;
}

async function renderDashboard() {
  app.innerHTML = $("#dashboard-template").innerHTML;
  $("#player-name").textContent = state.user.fullName;
  $("#player-meta").textContent = `${state.user.experience} ${state.user.role} · ${state.user.sport}`;
  await loadSessions().catch(() => {});
  bindDashboard();
  renderFeedback(state.activeSession);
  renderHistory();
  drawProgress();
  renderComparison();
}

function bindDashboard() {
  $("#logout").addEventListener("click", () => {
    localStorage.removeItem("ghostCoachToken");
    localStorage.removeItem("ghostCoachUser");
    Object.assign(state, { token: null, user: null, sessions: [], selectedImage: null, activeSession: null });
    renderAuth();
  });

  document.querySelectorAll("[data-view]").forEach(button => {
    button.addEventListener("click", () => {
      document.querySelectorAll("[data-view]").forEach(item => item.classList.remove("active"));
      document.querySelectorAll(".view").forEach(view => view.classList.add("hidden"));
      button.classList.add("active");
      $(`#${button.dataset.view}-view`).classList.remove("hidden");
      $("#view-title").textContent = button.dataset.view === "coach" ? "Analyze session" : button.textContent;
      if (button.dataset.view === "progress") drawProgress();
      if (button.dataset.view === "compare") renderComparison();
    });
  });

  $("#image-input").addEventListener("change", event => {
    const file = event.target.files[0];
    const error = $("#upload-error");
    error.textContent = "";
    if (!file) return;
    if (!["image/jpeg", "image/png"].includes(file.type)) {
      error.textContent = "Please upload a JPEG or PNG image.";
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      error.textContent = "Please upload an image under 5MB.";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      state.selectedImage = reader.result;
      $("#preview").src = reader.result;
      $("#preview").classList.remove("hidden");
      $("#empty-upload").classList.add("hidden");
      $("#analyze-button").disabled = false;
    };
    reader.readAsDataURL(file);
  });

  $("#analyze-button").addEventListener("click", analyzeImage);
}

async function analyzeImage() {
  const button = $("#analyze-button");
  const error = $("#upload-error");
  button.disabled = true;
  button.textContent = "Analyzing...";
  error.textContent = "";
  try {
    const payload = await api("/api/analyze", {
      method: "POST",
      body: JSON.stringify({ imageDataUrl: state.selectedImage })
    });
    state.sessions.unshift(payload.session);
    state.activeSession = payload.session;
    state.chat = [];
    renderFeedback(payload.session);
    renderHistory();
    drawProgress();
    renderComparison();
  } catch (err) {
    error.textContent = err.message;
  } finally {
    button.disabled = false;
    button.textContent = "Analyze stance";
  }
}

function renderFeedback(session) {
  const panel = $("#feedback-panel");
  if (!session) return;
  const report = session.report;
  panel.classList.remove("empty-state");
  const invalid = report.isValidCricketStance === false;
  const scoreLabel = invalid ? "Needs retake" : `${report.overallScore}/10`;
  panel.innerHTML = `
    <div class="report-header ${invalid ? "invalid-report" : ""}">
      <div>
        <p class="eyebrow">${formatDate(session.createdAt)}</p>
        <h2>${invalid ? "Image needs retake" : "Coaching report"}</h2>
        <p class="image-assessment">${escapeHtml(report.imageAssessment || "")}</p>
        <p class="muted">${report.coachNote}</p>
      </div>
      <span class="score-pill ${invalid ? "warning" : ""}">${scoreLabel}</span>
    </div>
    <div class="report-grid">
      ${!invalid ? renderAnnotation(session) : ""}
      ${report.strengths && report.strengths.length ? reportList("Strengths", report.strengths) : ""}
      ${reportList("Areas to improve", report.areasToImprove)}
      <div class="report-block wide"><h3>Priority fix</h3><p>${escapeHtml(report.priorityFix)}</p></div>
      <div class="report-block"><h3>Drill suggestion</h3><p>${escapeHtml(report.drillSuggestion)}</p></div>
      <div class="report-block"><h3>Confidence</h3><p>${escapeHtml(report.confidenceLevel)}</p></div>
      <div class="report-block wide"><h3>Next session focus</h3><p>${escapeHtml(report.nextSessionFocus)}</p></div>
    </div>
    <div class="chat-box">
      <h3>Ask Ghost Coach about this session</h3>
      <div id="chat-log" class="chat-log"></div>
      <form id="chat-form" class="chat-form">
        <input name="message" placeholder="What should I practice tomorrow?" required>
        <button class="primary" type="submit">Ask</button>
      </form>
    </div>
  `;
  bindChat(session);
  renderChat();
}

function reportList(title, items) {
  return `<div class="report-block"><h3>${title}</h3><ul>${items.map(item => `<li>${escapeHtml(item)}</li>`).join("")}</ul></div>`;
}

function renderAnnotation(session) {
  const callouts = session.report.bodyCallouts && session.report.bodyCallouts.length
    ? session.report.bodyCallouts
    : defaultCallouts();
  return `
    <div class="report-block wide annotation-card">
      <div class="section-heading compact">
        <div>
          <p class="eyebrow">Visual callouts</p>
          <h3>Body checkpoints</h3>
        </div>
      </div>
      <div class="annotation-stage">
        <img src="${session.imageDataUrl}" alt="Annotated batting stance">
        ${callouts.map(callout => `
          <div class="callout ${escapeHtml(callout.anchor || "left")}" style="left:${Number(callout.x) || 50}%; top:${Number(callout.y) || 50}%;">
            <span></span>
            <strong>${escapeHtml(callout.label)}</strong>
          </div>
        `).join("")}
      </div>
      <div class="callout-notes">
        ${callouts.map(callout => `
          <p><strong>${escapeHtml(callout.label)}:</strong> ${escapeHtml(callout.note || "Review this checkpoint in the next session.")}</p>
        `).join("")}
      </div>
    </div>
  `;
}

function defaultCallouts() {
  return [
    { label: "Head position", note: "Keep the head still and eyes level through setup.", x: 48, y: 18, anchor: "right" },
    { label: "Front shoulder", note: "Stay side-on longer so the bat can travel straighter.", x: 42, y: 34, anchor: "left" },
    { label: "Bat lift", note: "Prepare the bat early without letting the hands drift away.", x: 58, y: 30, anchor: "right" },
    { label: "Base width", note: "Keep feet balanced enough to move forward or back.", x: 50, y: 82, anchor: "left" }
  ];
}

function bindChat(session) {
  $("#chat-form").addEventListener("submit", async event => {
    event.preventDefault();
    const input = event.target.elements.message;
    const message = input.value.trim();
    if (!message) return;
    state.chat.push({ message, answer: "Thinking like your batting coach..." });
    renderChat();
    input.value = "";
    try {
      const payload = await api("/api/chat", {
        method: "POST",
        body: JSON.stringify({ sessionId: session.id, message })
      });
      state.chat[state.chat.length - 1] = payload.chat;
      renderChat();
    } catch (err) {
      state.chat[state.chat.length - 1].answer = err.message;
      renderChat();
    }
  });
}

function renderChat() {
  const log = $("#chat-log");
  if (!log) return;
  log.innerHTML = state.chat.map(item => `
    <div class="bubble user">${escapeHtml(item.message)}</div>
    <div class="bubble">${escapeHtml(item.answer)}</div>
  `).join("");
  log.scrollTop = log.scrollHeight;
}

function renderHistory() {
  const list = $("#history-list");
  if (!list) return;
  if (!state.sessions.length) {
    list.innerHTML = `<section class="feedback-panel empty-state"><h2>No sessions yet</h2><p>Upload a stance photo to start building your coaching history.</p></section>`;
    return;
  }
  list.innerHTML = state.sessions.map(session => `
    <article class="history-card">
      <img src="${session.imageDataUrl}" alt="Session thumbnail">
      <div>
        <p class="eyebrow">${formatDate(session.createdAt)}</p>
        ${session.report.isValidCricketStance === false ? `<h3>Needs retake · ${escapeHtml(session.report.confidenceLevel)} confidence</h3>` : `<h3>${session.report.overallScore}/10 · ${escapeHtml(session.report.confidenceLevel)} confidence</h3>`}
        <p>${escapeHtml(session.report.priorityFix)}</p>
      </div>
      <button class="primary" data-session="${session.id}">View report</button>
    </article>
  `).join("");
  list.querySelectorAll("[data-session]").forEach(button => {
    button.addEventListener("click", () => {
      state.activeSession = state.sessions.find(session => session.id === button.dataset.session);
      state.chat = [];
      document.querySelector('[data-view="coach"]').click();
      renderFeedback(state.activeSession);
    });
  });
}

function renderComparison() {
  const panel = $("#comparison-panel");
  if (!panel) return;
  const validSessions = state.sessions.filter(session => session.report.isValidCricketStance !== false);
  $("#compare-status").textContent = `${validSessions.length} valid session${validSessions.length === 1 ? "" : "s"}`;
  if (validSessions.length < 2) {
    panel.innerHTML = `
      <div class="empty-compare">
        <h3>Need two valid stance sessions</h3>
        <p>Upload two real batting stance photos from a similar angle to compare score, priority fix, and coaching focus.</p>
      </div>
    `;
    return;
  }

  const [latest, previous] = validSessions;
  const delta = Math.round((Number(latest.report.overallScore) - Number(previous.report.overallScore)) * 10) / 10;
  panel.innerHTML = `
    <div class="compare-summary">
      <div>
        <p class="eyebrow">Score movement</p>
        <h3>${delta >= 0 ? "+" : ""}${delta} points</h3>
        <p class="muted">Compared with the previous valid stance session.</p>
      </div>
      <span class="score-pill ${delta >= 0 ? "" : "warning"}">${latest.report.overallScore}/10 latest</span>
    </div>
    <div class="compare-grid">
      ${comparisonCard("Previous", previous)}
      ${comparisonCard("Latest", latest)}
    </div>
    <div class="insight">
      ${delta >= 0
        ? "The player is trending in the right direction. Keep the latest priority fix narrow so the next session stays measurable."
        : "The score dipped, so the next practice should simplify the setup and retake the same camera angle for a fair comparison."}
    </div>
  `;
}

function comparisonCard(label, session) {
  return `
    <article class="compare-card">
      <img src="${session.imageDataUrl}" alt="${label} session">
      <div>
        <p class="eyebrow">${label} · ${formatDate(session.createdAt)}</p>
        <h3>${session.report.overallScore}/10</h3>
        <p><strong>Priority:</strong> ${escapeHtml(session.report.priorityFix)}</p>
        <p><strong>Drill:</strong> ${escapeHtml(session.report.drillSuggestion)}</p>
      </div>
    </article>
  `;
}

function drawProgress() {
  const canvas = $("#progress-chart");
  if (!canvas) return;
  const context = canvas.getContext("2d");
  const sessions = [...state.sessions].reverse();
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = "#d8d2c5";
  context.lineWidth = 1;
  for (let i = 0; i <= 5; i++) {
    const y = 40 + i * 52;
    context.beginPath();
    context.moveTo(55, y);
    context.lineTo(850, y);
    context.stroke();
    context.fillStyle = "#68675f";
    context.fillText(String(10 - i * 2), 25, y + 4);
  }
  $("#session-count").textContent = `${sessions.length} session${sessions.length === 1 ? "" : "s"}`;
  if (!sessions.length) {
    context.fillStyle = "#68675f";
    context.font = "20px system-ui";
    context.fillText("Your score trend will appear after the first analysis.", 220, 170);
    $("#progress-insight").textContent = "Start with one clear photo. The first score becomes the baseline for future improvement.";
    return;
  }

  const xStep = sessions.length > 1 ? 795 / (sessions.length - 1) : 0;
  const points = sessions.map((session, index) => ({
    x: sessions.length > 1 ? 55 + index * xStep : 450,
    y: 300 - ((Number(session.report.overallScore) || 0) / 10) * 260,
    score: session.report.overallScore
  }));

  context.strokeStyle = "#1f6f43";
  context.lineWidth = 4;
  context.beginPath();
  points.forEach((point, index) => {
    if (index === 0) context.moveTo(point.x, point.y);
    else context.lineTo(point.x, point.y);
  });
  context.stroke();

  points.forEach((point, index) => {
    context.fillStyle = index === points.length - 1 ? "#c9932c" : "#1f6f43";
    context.beginPath();
    context.arc(point.x, point.y, 8, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#171717";
    context.fillText(String(point.score), point.x - 8, point.y - 14);
  });

  const first = sessions[0].report.overallScore;
  const last = sessions[sessions.length - 1].report.overallScore;
  const delta = Math.round((last - first) * 10) / 10;
  $("#progress-insight").textContent = sessions.length === 1
    ? `Baseline set at ${last}/10. Next session should test whether the priority fix improves this score.`
    : `You are ${delta >= 0 ? "up" : "down"} ${Math.abs(delta)} points from your first session. Keep comparing the same camera angle for a fair trend.`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

render();
