import { useState, useEffect, useRef, useCallback } from "react";

// ── Constantes ────────────────────────────────────────────────────────────
const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";

const NODE_META = {
  planner:      { icon: "📋", label: "Planificador",        color: "#6366f1" },
  research:     { icon: "🔍", label: "Investigación",       color: "#0ea5e9" },
  blog:         { icon: "✍️",  label: "Redacción Blog",      color: "#10b981" },
  critic:       { icon: "🧐", label: "Crítica",             color: "#f59e0b" },
  rewrite:      { icon: "🔄", label: "Reescritura",         color: "#8b5cf6" },
  human_review: { icon: "👤", label: "Revisión Humana",     color: "#ec4899" },
  social:       { icon: "📱", label: "Redes Sociales",      color: "#14b8a6" },
  image:        { icon: "🎨", label: "Generación Imagen",   color: "#f97316" },
  notion:       { icon: "📓", label: "Guardado en Notion",  color: "#a3a3a3" },
};

const PIPELINE_ORDER = [
  "planner","research","blog","critic","rewrite","human_review","social","image","notion"
];

// ── Utilidades ────────────────────────────────────────────────────────────
function cls(...args) { return args.filter(Boolean).join(" "); }

// ── Componentes pequeños ──────────────────────────────────────────────────

function Spinner() {
  return (
    <span className="spinner" />
  );
}

function Badge({ color, children }) {
  return (
    <span className="badge" style={{ background: color + "22", color, borderColor: color + "44" }}>
      {children}
    </span>
  );
}

function NodeCard({ node, status, output, isActive, label, icon, color }) {
  const [open, setOpen] = useState(false);

  return (
    <div
      className={cls("node-card", status, isActive && "active")}
      style={{ "--node-color": color }}
      onClick={() => output && setOpen(o => !o)}
    >
      <div className="node-header">
        <span className="node-icon">{icon}</span>
        <span className="node-label">{label}</span>
        <div className="node-status-badge">
          {status === "running"  && <><Spinner /> <span>Procesando…</span></>}
          {status === "done"     && <span className="status-done">✓ Listo</span>}
          {status === "waiting"  && <span className="status-wait">⏸ Esperando</span>}
          {status === "error"    && <span className="status-err">✗ Error</span>}
          {status === "pending"  && <span className="status-pending">○ Pendiente</span>}
        </div>
      </div>

      {output && (
        <button className="expand-btn" onClick={e => { e.stopPropagation(); setOpen(o => !o); }}>
          {open ? "▲ Cerrar" : "▼ Ver resultado"}
        </button>
      )}

      {open && output && (
        <div className="node-output">
          <OutputDisplay node={node} output={output} />
        </div>
      )}
    </div>
  );
}

function OutputDisplay({ node, output }) {
  if (node === "critic") {
    return (
      <div className="output-critic">
        <div className="score-ring">
          <svg viewBox="0 0 36 36">
            <circle cx="18" cy="18" r="15" fill="none" stroke="#1e293b" strokeWidth="3"/>
            <circle
              cx="18" cy="18" r="15" fill="none"
              stroke={output.quality_score >= 7 ? "#10b981" : "#f59e0b"}
              strokeWidth="3"
              strokeDasharray={`${(output.quality_score / 10) * 94} 94`}
              strokeLinecap="round"
              transform="rotate(-90 18 18)"
            />
          </svg>
          <span>{output.quality_score}<small>/10</small></span>
        </div>
        <p className="critique-text">{output.critique}</p>
      </div>
    );
  }

  if (node === "image" && output.image_url) {
    const isBase64 = output.image_url.startsWith("data:");
    return (
      <div className="output-image">
        {isBase64 ? (
          <img src={output.image_url} alt="Imagen generada" />
        ) : (
          <div className="image-placeholder">
            <span>🖼</span>
            <p>Imagen guardada en: <code>{output.image_url}</code></p>
          </div>
        )}
        {output.image_url && (
          <a
            className="download-btn"
            href={output.image_url}
            download="campaign-image.png"
            target="_blank"
            rel="noreferrer"
          >
            ⬇ Descargar imagen
          </a>
        )}
      </div>
    );
  }

  if (node === "social") {
    return (
      <div className="output-social">
        {output.twitter_thread && (
          <div className="social-block twitter">
            <div className="social-header">𝕏 Twitter / X</div>
            <pre>{output.twitter_thread}</pre>
          </div>
        )}
        {output.Instagram_post && (
          <div className="social-block linkedin">
            <div className="social-header">in Instagram</div>
            <pre>{output.Instagram_post}</pre>
          </div>
        )}
      </div>
    );
  }

  // Genérico: mostrar campos de texto relevantes
  const textFields = ["plan", "research", "blog", "critique", "messages"];
  const relevantState = {};
  for (const key of textFields) {
    if (output[key]) relevantState[key] = output[key];
  }

  if (Object.keys(relevantState).length === 0) {
    return <pre className="json-out">{JSON.stringify(output, null, 2)}</pre>;
  }

  return (
    <div className="output-generic">
      {Object.entries(relevantState).map(([k, v]) => (
        <div key={k} className="output-field">
          <span className="field-label">{k}</span>
          <p>{Array.isArray(v) ? v.join(" · ") : v}</p>
        </div>
      ))}
    </div>
  );
}

function HumanReviewPanel({ sessionId, state, onDecision }) {
  const [action, setAction] = useState(null);  // "approve" | "loop" | "add"
  const [feedback, setFeedback] = useState("");
  const [sending, setSending] = useState(false);

  const submit = async () => {
    if (!action) return;
    setSending(true);
    try {
      const res = await fetch(`${API_BASE}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: sessionId,
          action,
          extra_feedback: feedback || null,
        }),
      });
      if (res.ok) onDecision(action);
    } catch (e) {
      console.error(e);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="review-panel">
      <div className="review-header">
        <span>👤</span>
        <div>
          <h3>Tu turno — Revisión Humana</h3>
          <p>Revisa el contenido generado y decide cómo continuar</p>
        </div>
      </div>

      {/* Preview del blog */}
      {state?.blog && (
        <div className="review-blog-preview">
          <div className="preview-label">Blog generado · Puntaje: {state.quality_score ?? "—"}/10</div>
          <div className="preview-text">{state.blog}</div>
        </div>
      )}

      {/* Opciones */}
      <div className="review-options">
        <button
          className={cls("review-btn approve", action === "approve" && "selected")}
          onClick={() => setAction("approve")}
        >
          <span>✅</span>
          <div>
            <strong>Aprobar y continuar</strong>
            <p>El contenido está bien, generar redes e imagen</p>
          </div>
        </button>

        <button
          className={cls("review-btn loop", action === "loop" && "selected")}
          onClick={() => setAction("loop")}
        >
          <span>🔄</span>
          <div>
            <strong>Reintentar automáticamente</strong>
            <p>Reescribir con la crítica existente</p>
          </div>
        </button>

        <button
          className={cls("review-btn add", action === "add" && "selected")}
          onClick={() => setAction("add")}
        >
          <span>💬</span>
          <div>
            <strong>Agregar feedback y reescribir</strong>
            <p>Indicar qué cambiar específicamente</p>
          </div>
        </button>
      </div>

      {action === "add" && (
        <textarea
          className="feedback-input"
          placeholder="Ej: 'El tono debe ser más formal, añade estadísticas y un CTA claro al final...'"
          value={feedback}
          onChange={e => setFeedback(e.target.value)}
          rows={4}
        />
      )}

      <button
        className="submit-btn"
        disabled={!action || sending}
        onClick={submit}
      >
        {sending ? <><Spinner /> Enviando…</> : "Enviar decisión →"}
      </button>
    </div>
  );
}

function FinalResults({ state }) {
  return (
    <div className="final-results">
      <div className="final-header">
        <span>🎉</span>
        <h2>¡Campaña completada!</h2>
        <p>Todo ha sido guardado en Notion</p>
      </div>

      <div className="results-grid">
        {state?.blog && (
          <div className="result-card blog-card">
            <div className="rc-label">✍️ Blog Post</div>
            <div className="rc-content">{state.blog}</div>
          </div>
        )}
        {state?.twitter_thread && (
          <div className="result-card twitter-card">
            <div className="rc-label">𝕏 Twitter</div>
            <pre className="rc-content">{state.twitter_thread}</pre>
          </div>
        )}
        {state?.Instagram_post && (
          <div className="result-card Instagram-card">
            <div className="rc-label">in Instagram</div>
            <pre className="rc-content">{state.Instagram_post}</pre>
          </div>
        )}
        {state?.image_url && (
          <div className="result-card image-card">
            <div className="rc-label">🎨 Imagen</div>
            {state.image_url.startsWith("data:") ? (
              <img src={state.image_url} alt="Imagen generada" />
            ) : (
              <div className="image-placeholder">
                <span>🖼</span>
                <code>{state.image_url}</code>
              </div>
            )}
            <a
              className="download-btn"
              href={state.image_url}
              download="campaign-image.png"
              target="_blank"
              rel="noreferrer"
            >
              ⬇ Descargar imagen
            </a>
          </div>
        )}
      </div>
    </div>
  );
}

// ── App principal ─────────────────────────────────────────────────────────
export default function App() {
  const [topic, setTopic] = useState("");
  const [sessionId, setSessionId] = useState(null);
  const [status, setStatus] = useState("idle"); // idle | running | waiting_review | done | error
  const [nodeStates, setNodeStates] = useState({}); // node → { status, output }
  const [activeNode, setActiveNode] = useState(null);
  const [finalState, setFinalState] = useState(null);
  const [log, setLog] = useState([]);
  const [errorMsg, setErrorMsg] = useState(null);
  const esRef = useRef(null);
  const logEndRef = useRef(null);
  const logBoxRef = useRef(null);

  // Auto-scroll del log
  useEffect(() => {
      const box = logBoxRef.current;
      if (!box) return;
      // solo auto-scroll si el usuario está cerca del fondo
      const isNearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 50;
      if (isNearBottom) {
          logEndRef.current?.scrollIntoView({ behavior: "smooth" });
      }
  }, [log]);
  const addLog = useCallback((msg, type = "info") => {
    setLog(prev => [...prev, { msg, type, ts: new Date().toLocaleTimeString() }]);
  }, []);

  const handleEvent = useCallback((raw) => {
    let data;
    try { data = JSON.parse(raw); } catch { return; }

    const { event } = data;

    if (event === "start") {
      addLog(`🚀 Campaña iniciada: "${data.topic}"`, "success");
    }

    if (event === "node_start") {
      const meta = NODE_META[data.node] || {};
      setActiveNode(data.node);
      setNodeStates(prev => ({
        ...prev,
        [data.node]: { status: "running", output: null },
      }));
      addLog(`${meta.icon || "▶"} ${meta.label || data.node} — iniciando…`, "info");
    }

    if (event === "node_complete") {
      setNodeStates(prev => ({
        ...prev,
        [data.node]: { status: "done", output: { ...data.output, ...data.state } },
      }));
      addLog(`✓ ${NODE_META[data.node]?.label || data.node} completado`, "success");
    }

    if (event === "node_error") {
      setNodeStates(prev => ({
        ...prev,
        [data.node]: { status: "error", output: null },
      }));
      addLog(`✗ Error en ${data.node}: ${data.error}`, "error");
    }

    if (event === "waiting_review") {
      setStatus("waiting_review");
      setNodeStates(prev => ({
        ...prev,
        human_review: { status: "waiting", output: data.state },
      }));
      addLog("⏸ Esperando tu revisión…", "warn");
    }

    if (event === "review_received") {
      addLog(`↩ Decisión recibida: ${data.action}`, "info");
      setStatus("running");
    }

    if (event === "done") {
      setStatus("done");
      setFinalState(data.state);
      setActiveNode(null);
      addLog("🎉 ¡Campaña completada exitosamente!", "success");
    }

    if (event === "error") {
      setStatus("error");
      setErrorMsg(data.message);
      addLog(`✗ ${data.message}`, "error");
    }
  }, [addLog]);

  const startCampaign = async () => {
    if (!topic.trim()) return;
    setStatus("running");
    setNodeStates({});
    setLog([]);
    setFinalState(null);
    setErrorMsg(null);
    setActiveNode(null);

    try {
      const res = await fetch(`${API_BASE}/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic }),
      });
      const { session_id } = await res.json();
      setSessionId(session_id);

      // Conectar SSE
      if (esRef.current) esRef.current.close();
      const es = new EventSource(`${API_BASE}/stream/${session_id}`);
      esRef.current = es;

      es.onmessage = (e) => handleEvent(e.data);
      es.onerror = () => {
          // solo mostrar advertencia si no estamos en done/error
          if (status !== "done" && status !== "error") {
              addLog("⚠ Conexión SSE interrumpida", "warn");
          }
          es.close(); // cerrar para que no intente reconectar
      };
    } catch (e) {
      setStatus("error");
      setErrorMsg("No se pudo conectar con el servidor");
      addLog("✗ Error de conexión", "error");
    }
  };

  const handleDecision = (action) => {
    setStatus("running");
    setNodeStates(prev => ({
      ...prev,
      human_review: { ...prev.human_review, status: "done" },
    }));
    addLog(`→ Acción elegida: ${action}`, "info");
  };

  const reset = () => {
    if (esRef.current) esRef.current.close();
    setSessionId(null);
    setStatus("idle");
    setNodeStates({});
    setLog([]);
    setFinalState(null);
    setErrorMsg(null);
    setActiveNode(null);
    setTopic("");
  };

  // Calcular estado de cada nodo del pipeline
  const getNodeStatus = (nodeName) => {
    if (nodeStates[nodeName]) return nodeStates[nodeName].status;
    if (activeNode === nodeName) return "running";
    return "pending";
  };

  const isIdle = status === "idle";
  const isRunning = status === "running";
  const isWaiting = status === "waiting_review";
  const isDone = status === "done";

  return (
    <>
      <style>{CSS}</style>
      <div className="app">
        {/* ── Header ── */}
        <header className="header">
          <div className="header-inner">
            <div className="logo">
              <span className="logo-icon">⚡</span>
              <div>
                <h1>Content Factory <span>360</span></h1>
                <p>Agente IA de campañas de contenido</p>
              </div>
            </div>
            {!isIdle && (
              <button className="reset-btn" onClick={reset}>
                ↺ Nueva campaña
              </button>
            )}
          </div>
        </header>

        <main className="main">
          {/* ── Input ── */}
          {isIdle && (
            <section className="hero">
              <div className="hero-badge">Powered by LangGraph + GPT-4o</div>
              <h2>Crea tu campaña de contenido</h2>
              <p>Describe el tema y el agente generará: plan, investigación, blog, redes sociales e imagen</p>
              <div className="input-row">
                <input
                  className="topic-input"
                  placeholder="Ej: IA aplicada al marketing de empresas de energía renovable…"
                  value={topic}
                  onChange={e => setTopic(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && startCampaign()}
                />
                <button
                  className="start-btn"
                  onClick={startCampaign}
                  disabled={!topic.trim()}
                >
                  Lanzar campaña →
                </button>
              </div>
            </section>
          )}

          {!isIdle && (
            <div className="workspace">
              {/* ── Pipeline visual ── */}
              <section className="pipeline-section">
                <div className="section-title">Pipeline de ejecución</div>
                <div className="pipeline">
                  {PIPELINE_ORDER.map((nodeName, idx) => {
                    const meta = NODE_META[nodeName] || {};
                    const ns = getNodeStatus(nodeName);
                    const output = nodeStates[nodeName]?.output;
                    return (
                      <div key={nodeName} className="pipeline-item">
                        {idx > 0 && <div className={cls("pipeline-connector", ns !== "pending" && "active")} />}
                        <NodeCard
                          node={nodeName}
                          status={ns}
                          output={output}
                          isActive={activeNode === nodeName}
                          label={meta.label}
                          icon={meta.icon}
                          color={meta.color}
                        />
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* ── Human Review Panel ── */}
              {isWaiting && sessionId && (
                <section className="review-section">
                  <HumanReviewPanel
                    sessionId={sessionId}
                    state={nodeStates.human_review?.output}
                    onDecision={handleDecision}
                  />
                </section>
              )}

              {/* ── Resultados finales ── */}
              {isDone && finalState && (
                <section className="results-section">
                  <FinalResults state={finalState} />
                </section>
              )}

              {/* ── Error ── */}
              {status === "error" && (
                <div className="error-banner">
                  <span>✗</span>
                  <div>
                    <strong>Error en la campaña</strong>
                    <p>{errorMsg}</p>
                  </div>
                  <button onClick={reset}>Reintentar</button>
                </div>
              )}

              {/* ── Log ── */}
              <section className="log-section">
                <div className="section-title">
                  Log de eventos
                  {isRunning && <Spinner />}
                </div>
                <div className="log-box" ref={logBoxRef}>
                  {log.map((entry, i) => (
                    <div key={i} className={cls("log-line", entry.type)}>
                      <span className="log-ts">{entry.ts}</span>
                      <span>{entry.msg}</span>
                    </div>
                  ))}
                  <div ref={logEndRef} />
                </div>
              </section>
            </div>
          )}
        </main>
      </div>
    </>
  );
}

// ── CSS en JS ─────────────────────────────────────────────────────────────
const CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=DM+Mono:wght@400;500&display=swap');

  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  :root {
    --bg:      #080d14;
    --surface: #0e1621;
    --border:  #1e2d42;
    --text:    #e2eaf4;
    --muted:   #6b7c93;
    --accent:  #6366f1;
    --green:   #10b981;
    --yellow:  #f59e0b;
    --red:     #ef4444;
    --pink:    #ec4899;
  }

  body { background: var(--bg); color: var(--text); font-family: 'Space Grotesk', sans-serif; min-height: 100vh; }

  .app { display: flex; flex-direction: column; min-height: 100vh; }

  /* Header */
  .header { border-bottom: 1px solid var(--border); background: var(--surface); }
  .header-inner { max-width: 1200px; margin: 0 auto; padding: 1rem 1.5rem; display: flex; justify-content: space-between; align-items: center; }
  .logo { display: flex; align-items: center; gap: 0.75rem; }
  .logo-icon { font-size: 1.5rem; }
  .logo h1 { font-size: 1.25rem; font-weight: 700; }
  .logo h1 span { color: var(--accent); }
  .logo p { font-size: 0.75rem; color: var(--muted); }
  .reset-btn { padding: 0.5rem 1rem; border: 1px solid var(--border); background: transparent; color: var(--muted); border-radius: 8px; cursor: pointer; font-family: inherit; font-size: 0.85rem; transition: all .2s; }
  .reset-btn:hover { color: var(--text); border-color: var(--accent); }

  /* Hero */
  .hero { max-width: 700px; margin: 5rem auto; text-align: center; padding: 0 1.5rem; }
  .hero-badge { display: inline-block; padding: 0.25rem 0.75rem; border: 1px solid var(--accent); color: var(--accent); border-radius: 999px; font-size: 0.75rem; font-weight: 600; margin-bottom: 1.5rem; }
  .hero h2 { font-size: 2.5rem; font-weight: 700; margin-bottom: 0.75rem; line-height: 1.2; }
  .hero p { color: var(--muted); font-size: 1rem; margin-bottom: 2rem; }
  .input-row { display: flex; gap: 0.75rem; }
  .topic-input { flex: 1; padding: 0.85rem 1rem; background: var(--surface); border: 1px solid var(--border); border-radius: 10px; color: var(--text); font-family: inherit; font-size: 0.95rem; outline: none; transition: border .2s; }
  .topic-input:focus { border-color: var(--accent); }
  .start-btn { padding: 0.85rem 1.5rem; background: var(--accent); border: none; border-radius: 10px; color: #fff; font-family: inherit; font-weight: 600; font-size: 0.95rem; cursor: pointer; white-space: nowrap; transition: opacity .2s; }
  .start-btn:disabled { opacity: .4; cursor: not-allowed; }
  .start-btn:not(:disabled):hover { opacity: .85; }

  /* Main workspace */
  .main { flex: 1; }
  .workspace { max-width: 1200px; margin: 0 auto; padding: 2rem 1.5rem; display: flex; flex-direction: column; gap: 2rem; }
  .section-title { font-size: 0.75rem; font-weight: 700; text-transform: uppercase; letter-spacing: .1em; color: var(--muted); margin-bottom: 1rem; display: flex; align-items: center; gap: 0.5rem; }

  /* Pipeline */
  .pipeline { display: flex; flex-direction: column; gap: 0; }
  .pipeline-item { display: flex; flex-direction: column; }
  .pipeline-connector { width: 2px; height: 20px; background: var(--border); margin: 0 0 0 1.6rem; transition: background .3s; }
  .pipeline-connector.active { background: var(--accent); }

  /* Node card */
  .node-card { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 1rem 1.25rem; cursor: default; transition: all .3s; border-left: 3px solid var(--node-color, var(--border)); }
  .node-card.running { border-color: var(--node-color); box-shadow: 0 0 20px color-mix(in srgb, var(--node-color) 20%, transparent); }
  .node-card.waiting { border-color: var(--pink); box-shadow: 0 0 20px color-mix(in srgb, var(--pink) 25%, transparent); }
  .node-card.done { border-left-color: var(--node-color); opacity: 1; cursor: pointer; }
  .node-card.done:hover { border-color: var(--node-color); }
  .node-card.error { border-color: var(--red); }
  .node-card.pending { opacity: .5; }

  .node-header { display: flex; align-items: center; gap: 0.75rem; }
  .node-icon { font-size: 1.1rem; }
  .node-label { font-weight: 600; font-size: 0.95rem; flex: 1; }
  .node-status-badge { display: flex; align-items: center; gap: 0.4rem; font-size: 0.8rem; }
  .status-done { color: var(--green); }
  .status-wait { color: var(--pink); }
  .status-err { color: var(--red); }
  .status-pending { color: var(--muted); }

  .expand-btn { margin-top: 0.5rem; background: none; border: none; color: var(--muted); font-family: inherit; font-size: 0.78rem; cursor: pointer; padding: 0; text-align: left; }
  .expand-btn:hover { color: var(--text); }

  .node-output { margin-top: 1rem; border-top: 1px solid var(--border); padding-top: 1rem; }

  /* Output displays */
  .output-critic { display: flex; align-items: flex-start; gap: 1rem; }
  .score-ring { position: relative; width: 60px; height: 60px; flex-shrink: 0; }
  .score-ring svg { width: 100%; height: 100%; }
  .score-ring span { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 1rem; font-weight: 700; }
  .score-ring small { font-size: 0.55rem; color: var(--muted); }
  .critique-text { font-size: 0.85rem; color: var(--muted); line-height: 1.6; }

  .output-image img { width: 100%; border-radius: 8px; max-height: 300px; object-fit: cover; }
  .image-placeholder { display: flex; flex-direction: column; align-items: center; gap: 0.5rem; padding: 2rem; background: #0a1520; border-radius: 8px; }
  .image-placeholder span { font-size: 2rem; }
  .image-placeholder p, .image-placeholder code { font-size: 0.8rem; color: var(--muted); }

  .download-btn { display: inline-block; margin-top: 0.75rem; padding: 0.5rem 1rem; background: var(--accent); color: #fff; border-radius: 8px; font-size: 0.85rem; font-weight: 600; text-decoration: none; }

  .output-social { display: flex; flex-direction: column; gap: 1rem; }
  .social-block { background: #0a1520; border-radius: 8px; padding: 0.75rem 1rem; }
  .social-block.twitter { border-left: 3px solid #1d9bf0; }
  .social-block.linkedin { border-left: 3px solid #0a66c2; }
  .social-header { font-size: 0.75rem; font-weight: 700; color: var(--muted); margin-bottom: 0.5rem; }
  .social-block pre { font-family: inherit; white-space: pre-wrap; font-size: 0.85rem; line-height: 1.6; }

  .output-generic { display: flex; flex-direction: column; gap: 0.75rem; }
  .output-field { background: #0a1520; border-radius: 8px; padding: 0.75rem 1rem; }
  .field-label { font-size: 0.7rem; font-weight: 700; text-transform: uppercase; color: var(--muted); display: block; margin-bottom: 0.3rem; }
  .output-field p { font-size: 0.85rem; line-height: 1.6; color: var(--text); white-space: pre-wrap; }
  .json-out { font-family: 'DM Mono', monospace; font-size: 0.78rem; color: var(--muted); white-space: pre-wrap; overflow-x: auto; }

  /* Human review */
  .review-section { }
  .review-panel { background: var(--surface); border: 1px solid var(--pink); border-radius: 16px; padding: 2rem; box-shadow: 0 0 40px color-mix(in srgb, var(--pink) 10%, transparent); }
  .review-header { display: flex; align-items: flex-start; gap: 1rem; margin-bottom: 1.5rem; }
  .review-header span { font-size: 2rem; }
  .review-header h3 { font-size: 1.25rem; font-weight: 700; }
  .review-header p { font-size: 0.85rem; color: var(--muted); }

  .review-blog-preview { background: #0a1520; border-radius: 10px; padding: 1rem 1.25rem; margin-bottom: 1.5rem; max-height: 200px; overflow-y: auto; }
  .preview-label { font-size: 0.72rem; font-weight: 700; text-transform: uppercase; color: var(--muted); margin-bottom: 0.5rem; }
  .preview-text { font-size: 0.85rem; line-height: 1.7; color: var(--text); white-space: pre-wrap; }

  .review-options { display: flex; flex-direction: column; gap: 0.75rem; margin-bottom: 1.25rem; }
  .review-btn { display: flex; align-items: flex-start; gap: 1rem; padding: 1rem 1.25rem; border: 1px solid var(--border); border-radius: 10px; background: #0a1520; text-align: left; cursor: pointer; font-family: inherit; color: var(--text); transition: all .2s; }
  .review-btn span { font-size: 1.25rem; }
  .review-btn strong { display: block; font-size: 0.95rem; margin-bottom: 0.2rem; }
  .review-btn p { font-size: 0.8rem; color: var(--muted); }
  .review-btn.approve.selected { border-color: var(--green); background: color-mix(in srgb, var(--green) 8%, #0a1520); }
  .review-btn.loop.selected   { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 8%, #0a1520); }
  .review-btn.add.selected    { border-color: var(--yellow); background: color-mix(in srgb, var(--yellow) 8%, #0a1520); }
  .review-btn:hover { border-color: var(--muted); }

  .feedback-input { width: 100%; background: #0a1520; border: 1px solid var(--border); border-radius: 10px; color: var(--text); font-family: 'DM Mono', monospace; font-size: 0.85rem; padding: 0.75rem 1rem; resize: vertical; outline: none; margin-bottom: 1.25rem; }
  .feedback-input:focus { border-color: var(--yellow); }

  .submit-btn { width: 100%; padding: 0.9rem; background: var(--accent); border: none; border-radius: 10px; color: #fff; font-family: inherit; font-weight: 700; font-size: 1rem; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 0.5rem; transition: opacity .2s; }
  .submit-btn:disabled { opacity: .4; cursor: not-allowed; }
  .submit-btn:not(:disabled):hover { opacity: .85; }

  /* Final results */
  .final-results { }
  .final-header { text-align: center; margin-bottom: 2rem; }
  .final-header span { font-size: 2.5rem; display: block; margin-bottom: 0.5rem; }
  .final-header h2 { font-size: 1.75rem; font-weight: 700; }
  .final-header p { color: var(--muted); font-size: 0.9rem; }
  .results-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 1.25rem; }
  .result-card { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 1.25rem; }
  .blog-card   { grid-column: 1 / -1; }
  .rc-label { font-size: 0.75rem; font-weight: 700; text-transform: uppercase; color: var(--muted); margin-bottom: 0.75rem; }
  .rc-content { font-size: 0.85rem; line-height: 1.7; white-space: pre-wrap; max-height: 300px; overflow-y: auto; }
  .result-card img { width: 100%; border-radius: 8px; margin-top: 0.5rem; }

  /* Error */
  .error-banner { display: flex; align-items: flex-start; gap: 1rem; padding: 1.25rem; background: color-mix(in srgb, var(--red) 10%, var(--surface)); border: 1px solid var(--red); border-radius: 12px; }
  .error-banner span { font-size: 1.25rem; color: var(--red); }
  .error-banner strong { display: block; margin-bottom: 0.25rem; }
  .error-banner p { font-size: 0.85rem; color: var(--muted); }
  .error-banner button { margin-left: auto; padding: 0.5rem 1rem; background: var(--red); border: none; color: #fff; border-radius: 8px; cursor: pointer; font-family: inherit; font-weight: 600; }

  /* Log */
  .log-box { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 1rem; height: 200px; overflow-y: auto; font-family: 'DM Mono', monospace; font-size: 0.78rem; }
  .log-line { display: flex; gap: 0.75rem; padding: 0.2rem 0; }
  .log-ts { color: var(--muted); flex-shrink: 0; }
  .log-line.success span:last-child { color: var(--green); }
  .log-line.error   span:last-child { color: var(--red); }
  .log-line.warn    span:last-child { color: var(--yellow); }
  .log-line.info    span:last-child { color: var(--text); }

  /* Badge */
  .badge { padding: 0.15rem 0.5rem; border-radius: 999px; font-size: 0.7rem; font-weight: 600; border: 1px solid; }

  /* Spinner */
  .spinner { display: inline-block; width: 12px; height: 12px; border: 2px solid transparent; border-top-color: currentColor; border-radius: 50%; animation: spin .6s linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }

  /* Scrollbar */
  ::-webkit-scrollbar { width: 4px; height: 4px; }
  ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb { background: var(--border); border-radius: 2px; }
`;