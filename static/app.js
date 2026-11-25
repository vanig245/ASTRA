(() => {
  const chatFeed = document.getElementById("chat-feed");
  const chatForm = document.getElementById("chat-form");
  const messageInput = document.getElementById("message-input");
  const sendBtn = document.getElementById("send-btn");
  const resetBtn = document.getElementById("reset-btn");
  const mobileResetBtn = document.getElementById("mobile-reset-btn");
  const welcomeCard = document.getElementById("welcome-card");

  const healthPill = document.getElementById("health-pill");
  const healthText = document.getElementById("health-text");
  const activeRouteLabel = document.getElementById("active-route-label");
  const turnCounter = document.getElementById("turn-counter");
  const telemetryIntent = document.getElementById("telemetry-intent");
  const telemetryTool = document.getElementById("telemetry-tool");
  const telemetryChroma = document.getElementById("telemetry-chroma");
  const telemetryGroq = document.getElementById("telemetry-groq");
  const specialistTitle = document.getElementById("specialist-title");
  const specialistSubtitle = document.getElementById("specialist-subtitle");

  const pipelineNodes = {
    classifier: document.getElementById("node-classifier"),
    technical: document.getElementById("node-technical"),
    billing: document.getElementById("node-billing"),
    general: document.getElementById("node-general"),
  };

  let sessionId = createSessionId();
  let isSending = false;

  function createSessionId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return "astra-" + Date.now() + "-" + Math.random().toString(16).slice(2);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatRichText(raw) {
    const escaped = escapeHtml(raw);
    const lines = escaped.split(/\r?\n/);
    let html = "";
    let inList = false;

    for (const line of lines) {
      const trimmed = line.trim();
      if (/^[-*]\s+/.test(trimmed)) {
        if (!inList) {
          html += "<ul>";
          inList = true;
        }
        html += "<li>" + formatInline(trimmed.replace(/^[-*]\s+/, "")) + "</li>";
      } else {
        if (inList) {
          html += "</ul>";
          inList = false;
        }
        if (trimmed.length > 0) {
          html += "<p>" + formatInline(trimmed) + "</p>";
        }
      }
    }

    if (inList) {
      html += "</ul>";
    }
    return html || "<p></p>";
  }

  function formatInline(text) {
    return text
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(
        /(https?:\/\/[^\s<]+)/g,
        '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>'
      );
  }

  function setActivePipeline(nodes, label) {
    Object.values(pipelineNodes).forEach((el) => el.classList.remove("is-active"));
    nodes.forEach((name) => {
      if (pipelineNodes[name]) {
        pipelineNodes[name].classList.add("is-active");
      }
    });
    activeRouteLabel.textContent = label;
  }

  function updateSpecialistHeader(intent) {
    if (intent === "technical") {
      specialistTitle.textContent = "Technical Specialist · ChromaDB RAG";
      specialistSubtitle.textContent =
        "Isolated to vector knowledge base (kb_docs) for hardware, router, and policy answers.";
    } else if (intent === "billing") {
      specialistTitle.textContent = "Billing Specialist · MySQL";
      specialistSubtitle.textContent =
        "Isolated to relational MySQL order database for live status and tracking URLs.";
    } else if (intent === "general") {
      specialistTitle.textContent = "General Support Agent";
      specialistSubtitle.textContent =
        "Handling general conversation and greeting without database or vector tools.";
    } else {
      specialistTitle.textContent = "Customer Support Triage";
      specialistSubtitle.textContent =
        "Queries are classified and routed to isolated Technical (ChromaDB) or Billing (MySQL) specialists.";
    }
  }

  function updateTelemetry({ intent, toolTrace, turnCount }) {
    turnCounter.textContent = `${turnCount} ${turnCount === 1 ? "turn" : "turns"}`;

    telemetryIntent.className = "badge";
    if (intent === "technical" || intent === "billing" || intent === "general") {
      telemetryIntent.classList.add(`badge-${intent}`);
      telemetryIntent.textContent = intent;
    } else {
      telemetryIntent.classList.add("badge-muted");
      telemetryIntent.textContent = "—";
    }

    telemetryTool.textContent = toolTrace && toolTrace.name ? toolTrace.name : "none";
  }

  function appendUserMessage(text) {
    if (welcomeCard) {
      welcomeCard.style.display = "none";
    }
    const row = document.createElement("div");
    row.className = "msg-row user";
    row.innerHTML = `<div class="msg-bubble"><div class="msg-body">${formatRichText(text)}</div></div>`;
    chatFeed.appendChild(row);
    chatFeed.scrollTop = chatFeed.scrollHeight;
  }

  function appendTypingIndicator() {
    const row = document.createElement("div");
    row.className = "msg-row assistant";
    row.id = "typing-row";
    row.innerHTML = `
      <div class="msg-bubble">
        <div class="typing-bubble">
          <span class="spinner" aria-hidden="true"></span>
          <span>Classifier analyzing intent &amp; routing…</span>
        </div>
      </div>
    `;
    chatFeed.appendChild(row);
    chatFeed.scrollTop = chatFeed.scrollHeight;
  }

  function removeTypingIndicator() {
    const existing = document.getElementById("typing-row");
    if (existing) {
      existing.remove();
    }
  }

  function appendAssistantMessage({ reply, intent, toolTrace }) {
    const row = document.createElement("div");
    row.className = "msg-row assistant";

    const badgeClass =
      intent === "technical" || intent === "billing" || intent === "general"
        ? `badge-${intent}`
        : "badge-muted";

    const toolLabel = toolTrace && toolTrace.name ? ` · ${escapeHtml(toolTrace.name)}` : "";
    let traceHtml = "";

    if (toolTrace && toolTrace.name) {
      const argsStr = JSON.stringify(toolTrace.args || {}, null, 2);
      const outputStr = toolTrace.output || "";
      traceHtml = `
        <details class="tool-trace">
          <summary>Inspect tool call: ${escapeHtml(toolTrace.name)}</summary>
          <pre>Args: ${escapeHtml(argsStr)}\n\nOutput:\n${escapeHtml(outputStr)}</pre>
        </details>
      `;
    }

    row.innerHTML = `
      <div class="msg-bubble">
        <div class="msg-meta">
          <span class="badge ${badgeClass}">${escapeHtml(intent || "general")}${toolLabel}</span>
        </div>
        <div class="msg-body">${formatRichText(reply)}</div>
        ${traceHtml}
      </div>
    `;

    chatFeed.appendChild(row);
    chatFeed.scrollTop = chatFeed.scrollHeight;
  }

  function appendErrorMessage(message) {
    const row = document.createElement("div");
    row.className = "msg-row assistant";
    row.innerHTML = `
      <div class="msg-bubble" style="border-color: var(--danger);">
        <div class="msg-meta">
          <span class="badge" style="background: rgba(248,113,113,0.16); color: var(--danger);">ERROR</span>
        </div>
        <div class="msg-body"><p>${escapeHtml(message)}</p></div>
      </div>
    `;
    chatFeed.appendChild(row);
    chatFeed.scrollTop = chatFeed.scrollHeight;
  }

  async function sendMessage(text) {
    const trimmed = text.trim();
    if (!trimmed || isSending) return;

    isSending = true;
    sendBtn.disabled = true;
    messageInput.value = "";
    autoResizeTextarea();

    appendUserMessage(trimmed);
    setActivePipeline(["classifier"], "CLASSIFYING");
    appendTypingIndicator();

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: sessionId, message: trimmed }),
      });

      const data = await response.json();
      removeTypingIndicator();

      if (!response.ok) {
        appendErrorMessage(data.detail || "Request failed.");
        setActivePipeline([], "ERROR");
        return;
      }

      const intent = data.intent || "general";
      setActivePipeline(["classifier", intent], intent.toUpperCase());
      updateSpecialistHeader(intent);
      updateTelemetry({
        intent,
        toolTrace: data.tool_trace,
        turnCount: data.turn_count || 0,
      });

      appendAssistantMessage({
        reply: data.reply,
        intent,
        toolTrace: data.tool_trace,
      });
    } catch (err) {
      removeTypingIndicator();
      appendErrorMessage("Could not reach ASTRA backend server. Make sure server.py is running.");
      setActivePipeline([], "OFFLINE");
    } finally {
      isSending = false;
      sendBtn.disabled = false;
      messageInput.focus();
    }
  }

  async function resetSession() {
    try {
      await fetch("/api/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: sessionId }),
      });
    } catch (_) {
      // Ignore network errors on reset
    }

    sessionId = createSessionId();
    chatFeed.querySelectorAll(".msg-row").forEach((el) => el.remove());
    if (welcomeCard) {
      welcomeCard.style.display = "block";
    }
    setActivePipeline([], "IDLE");
    updateSpecialistHeader(null);
    updateTelemetry({ intent: null, toolTrace: null, turnCount: 0 });
    messageInput.focus();
  }

  async function checkHealth() {
    try {
      const res = await fetch("/api/health");
      if (!res.ok) throw new Error("Health check failed");
      const data = await res.json();

      healthPill.className = "health-pill health-ok";
      healthText.textContent = "Online";
      telemetryChroma.textContent = data.chroma_ready ? "Ready" : "Missing";
      telemetryGroq.textContent = data.groq_key_configured ? "Configured" : "Missing";
    } catch (_) {
      healthPill.className = "health-pill health-error";
      healthText.textContent = "Offline";
      telemetryChroma.textContent = "Unknown";
      telemetryGroq.textContent = "Unknown";
    }
  }

  function autoResizeTextarea() {
    messageInput.style.height = "auto";
    messageInput.style.height = Math.min(messageInput.scrollHeight, 140) + "px";
  }

  chatForm.addEventListener("submit", (e) => {
    e.preventDefault();
    sendMessage(messageInput.value);
  });

  messageInput.addEventListener("input", autoResizeTextarea);

  messageInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage(messageInput.value);
    }
  });

  document.querySelectorAll(".prompt-chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      const prompt = btn.getAttribute("data-prompt");
      if (prompt) {
        sendMessage(prompt);
      }
    });
  });

  resetBtn.addEventListener("click", resetSession);
  mobileResetBtn.addEventListener("click", resetSession);

  checkHealth();
  messageInput.focus();
})();
