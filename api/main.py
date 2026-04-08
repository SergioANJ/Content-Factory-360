"""
Content Factory 360 — FastAPI Backend
Expone el grafo LangGraph con SSE streaming y soporte para human_review interactivo.
"""

import asyncio
import json
import uuid
from typing import Optional
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from app.graph.builder import graph
from app.state.content_state import ContentState

app = FastAPI(title="Content Factory 360 API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],      # en producción, limitar al dominio del frontend
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─────────────────────────────────────────────
# Almacén en memoria de sesiones activas
# En producción: reemplazar con Redis o base de datos
# ─────────────────────────────────────────────
sessions: dict[str, dict] = {}


# ─────────────────────────────────────────────
# Schemas de entrada
# ─────────────────────────────────────────────
class RunRequest(BaseModel):
    topic: str
    session_id: Optional[str] = None


class ReviewDecision(BaseModel):
    session_id: str
    action: str           # "approve" | "loop" | "add"
    extra_feedback: Optional[str] = None


# ─────────────────────────────────────────────
# Helpers
# ─────────────────────────────────────────────
def _sse(event: str, data: dict) -> str:
    """Formatea un evento SSE."""
    payload = json.dumps({"event": event, **data}, ensure_ascii=False)
    return f"data: {payload}\n\n"


def _node_label(node_name: str) -> str:
    labels = {
        "planner":      "📋 Planificador",
        "research":     "🔍 Investigación",
        "blog":         "✍️  Redacción Blog",
        "critic":       "🧐 Crítica",
        "rewrite":      "🔄 Reescritura",
        "human_review": "👤 Revisión Humana",
        "social":       "📱 Redes Sociales",
        "image":        "🎨 Generación de Imagen",
        "notion":       "📓 Guardado en Notion",
    }
    return labels.get(node_name, node_name)


# ─────────────────────────────────────────────
# POST /run  —  Inicia la campaña y devuelve session_id
# GET  /stream/{session_id}  —  SSE stream de eventos
# POST /review  —  Responde al nodo human_review
# GET  /session/{session_id}  —  Estado actual de la sesión
# ─────────────────────────────────────────────


@app.post("/run")
async def run_campaign(req: RunRequest):
    """
    Crea una sesión y lanza el grafo en background.
    Devuelve session_id para que el frontend se suscriba al stream SSE.
    """
    session_id = req.session_id or str(uuid.uuid4())

    sessions[session_id] = {
        "status": "running",          # running | waiting_review | done | error
        "state": {},
        "events": [],                  # historial de eventos SSE
        "review_event": asyncio.Event(),
        "review_decision": None,
    }

    # Lanzar el grafo en background
    asyncio.create_task(_run_graph(session_id, req.topic))

    return {"session_id": session_id}


@app.get("/stream/{session_id}")
async def stream_events(session_id: str):
    """
    SSE stream: emite eventos de cada nodo conforme avanza el grafo.
    El cliente se suscribe aquí después de POST /run.
    """
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Sesión no encontrada")

    async def generator():
        session = sessions[session_id]
        sent = 0  # cuántos eventos ya enviamos

        # Enviar ping inicial
        yield _sse("ping", {"session_id": session_id})

        while True:
            events = session["events"]

            # Enviar eventos nuevos
            while sent < len(events):
                yield events[sent]
                sent += 1

            # Si la sesión terminó, cerrar stream
            if session["status"] in ("done", "error"):
                break

            await asyncio.sleep(0.3)

    return StreamingResponse(
        generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@app.post("/review")
async def submit_review(decision: ReviewDecision):
    """
    El frontend llama aquí cuando el usuario toma una decisión en human_review.
    action: "approve" → continuar a social
            "loop"    → volver a rewrite con o sin feedback extra
            "add"     → agregar feedback y reescribir
    """
    session_id = decision.session_id
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Sesión no encontrada")

    session = sessions[session_id]
    if session["status"] != "waiting_review":
        raise HTTPException(status_code=400, detail="La sesión no está esperando revisión")

    session["review_decision"] = {
        "action": decision.action,
        "extra_feedback": decision.extra_feedback or "",
    }
    session["review_event"].set()

    return {"ok": True}


@app.get("/session/{session_id}")
async def get_session(session_id: str):
    """Devuelve el estado actual de la sesión."""
    if session_id not in sessions:
        raise HTTPException(status_code=404, detail="Sesión no encontrada")

    s = sessions[session_id]
    return {
        "session_id": session_id,
        "status": s["status"],
        "state": s["state"],
    }


@app.get("/health")
async def health():
    return {"ok": True}


# ─────────────────────────────────────────────
# Lógica principal del grafo (corre en background)
# ─────────────────────────────────────────────
async def _run_graph(session_id: str, topic: str):
    """
    Ejecuta el grafo nodo a nodo, emitiendo eventos SSE.
    Cuando llega a human_review, pausa y espera la decisión del usuario.
    """
    session = sessions[session_id]
    loop = asyncio.get_event_loop()

    def emit(event: str, data: dict):
        """Guarda el evento SSE en el historial de la sesión."""
        raw = _sse(event, data)
        session["events"].append(raw)

    try:
        emit("start", {"topic": topic, "message": "🚀 Campaña iniciada"})

        # Estado inicial
        initial_state: ContentState = {
            "topic": topic,
            "plan": None,
            "needs_research": None,
            "iteration": 0,
            "research": None,
            "blog": None,
            "critique": None,
            "quality_score": None,
            "approved": None,
            "twitter_thread": None,
            "Instagram_post": None,
            "image_prompt": None,
            "image_url": None,
            "messages": [],
        }

        current_state = initial_state

        # ── Bucle manual nodo a nodo ──────────────────────────────────────
        # Usamos graph.stream con stream_mode="updates" para recibir
        # los deltas de cada nodo por separado.

        # Para poder pausar en human_review necesitamos iterar manualmente.
        # LangGraph no tiene interrupt nativo sin checkpointer, así que
        # interceptamos el nodo human_review nosotros mismos.

        node_sequence = _plan_node_sequence(current_state)

        i = 0
        while i < len(node_sequence):
            node_name = node_sequence[i]
            
            # ── Resolver placeholders ANTES de ejecutar ──
            if node_name == "BRANCH_RESEARCH":
                needs = current_state.get("needs_research")
                if needs is True or str(needs).lower() == "true":
                    node_sequence[i] = "research"
                else:
                    node_sequence.pop(i)
                    continue   # no incrementar i, el siguiente ya está en posición i
                node_name = node_sequence[i]
            
            if node_name == "BRANCH_QUALITY":
                score = current_state.get("quality_score", 0)
                iteration = current_state.get("iteration", 0)
                print(f">>> BRANCH_QUALITY: score={score}, iteration={iteration}")  # ← aquí
                if score < 7 and iteration < 2:
                    node_sequence[i] = "rewrite"
                    node_sequence.insert(i + 1, "critic")
                    node_sequence.insert(i + 2, "BRANCH_QUALITY")
                else:
                    node_sequence.pop(i)
                    continue
                node_name = node_sequence[i]
            
            # ── human_review igual que antes ──
            if node_name == "human_review":
                print(f">>> LLEGUÉ A HUMAN_REVIEW, status actual: {session['status']}")
                emit("node_start", {
                    "node": node_name,
                    "label": _node_label(node_name),
                    "state": _safe_state(current_state),
                })

                session["status"] = "waiting_review"
                session["state"] = _safe_state(current_state)

                emit("waiting_review", {
                    "node": node_name,
                    "label": _node_label(node_name),
                    "state": _safe_state(current_state),
                    "message": "⏸️ Esperando tu decisión...",
                })

                # Esperar decisión (timeout 10 minutos)
                try:
                    await asyncio.wait_for(
                        session["review_event"].wait(),
                        timeout=600
                    )
                except asyncio.TimeoutError:
                    emit("error", {"message": "⏰ Tiempo de revisión agotado"})
                    session["status"] = "error"
                    return

                decision = session["review_decision"]
                session["review_event"].clear()
                session["review_decision"] = None
                session["status"] = "running"

                emit("review_received", {
                    "action": decision["action"],
                    "extra_feedback": decision["extra_feedback"],
                    "message": f"✅ Decisión recibida: {decision['action']}",
                })
                i += 1
                continue
            
            # ── Ejecutar nodo normal ──
            emit("node_start", {"node": node_name, "label": _node_label(node_name), "state": _safe_state(current_state)})
            
            try:
                result = await loop.run_in_executor(None, _execute_node, node_name, current_state)
            except Exception as e:
                emit("node_error", {"node": node_name, "label": _node_label(node_name), "error": str(e)})
                session["status"] = "error"
                return
            
            current_state = {**current_state, **result}
            session["state"] = _safe_state(current_state)
            emit("node_complete", {"node": node_name, "label": _node_label(node_name), "output": _safe_output(result), "state": _safe_state(current_state)})
            
            await asyncio.sleep(0.1)
            i += 1

        emit("done", {
            "message": "🎉 ¡Campaña completada!",
            "state": _safe_state(current_state),
        })
        session["status"] = "done"
        session["state"] = _safe_state(current_state)

    except Exception as e:
        session["status"] = "error"
        session["events"].append(_sse("error", {"message": f"Error inesperado: {str(e)}"}))


# ─────────────────────────────────────────────
# Utilidades de ejecución y planificación
# ─────────────────────────────────────────────

def _execute_node(node_name: str, state: dict) -> dict:
    """Ejecuta un nodo del grafo de forma síncrona."""
    from app.nodes.planner.node import planner_node
    from app.nodes.research.node import research_node
    from app.nodes.blog.node import blog_node
    from app.nodes.critic.node import critic_node
    from app.nodes.rewrite.node import rewrite_node
    from app.nodes.social.node import social_node
    from app.nodes.image.node import image_node
    from app.nodes.notion.node import notion_node

    node_map = {
        "planner":  planner_node,
        "research": research_node,
        "blog":     blog_node,
        "critic":   critic_node,
        "rewrite":  rewrite_node,
        "social":   social_node,
        "image":    image_node,
        "notion":   notion_node,
    }

    fn = node_map.get(node_name)
    if not fn:
        raise ValueError(f"Nodo desconocido: {node_name}")
    return fn(state)


def _plan_node_sequence(state: dict) -> list[str]:
    """
    Devuelve la secuencia de nodos inicial.
    La secuencia puede cambiar dinámicamente con _replan_sequence.
    """
    # Siempre empezamos con planner; research se añade condicionalmente después
    return ["planner", "BRANCH_RESEARCH", "blog", "critic", "BRANCH_QUALITY", "human_review", "social", "image", "notion"]
    #return ["planner", "BRANCH_RESEARCH", "blog", "critic", "BRANCH_QUALITY", "human_review", "social", "notion"]


def _replan_sequence(just_ran: str, state: dict, sequence: list[str]) -> list[str]:
    """
    Reemplaza marcadores de placeholder con nodos concretos
    según el estado actual del grafo.
    """
    new_seq = list(sequence)

    if just_ran == "planner":
        # Reemplazar BRANCH_RESEARCH
        idx = next((i for i, n in enumerate(new_seq) if n == "BRANCH_RESEARCH"), None)
        if idx is not None:
            needs = state.get("needs_research")
            if needs is True or needs == "true" or needs == "True":
                new_seq[idx] = "research"
            else:
                new_seq.pop(idx)

    if just_ran == "critic":
        # Reemplazar BRANCH_QUALITY
        idx = next((i for i, n in enumerate(new_seq) if n == "BRANCH_QUALITY"), None)
        if idx is not None:
            score = state.get("quality_score", 0)
            iteration = state.get("iteration", 0)
            if score < 7 and iteration < 2:
                # insertar rewrite → critic nuevamente antes de human_review
                new_seq[idx] = "rewrite"
                # volver a critic: insertar después de rewrite
                critic_idx = idx + 1
                # solo insertar si no hay ya un critic
                if critic_idx >= len(new_seq) or new_seq[critic_idx] != "critic":
                    new_seq.insert(critic_idx, "critic")
                # y otro BRANCH_QUALITY después
                new_seq.insert(critic_idx + 1, "BRANCH_QUALITY")
            else:
                new_seq.pop(idx)

    return new_seq


def _inject_loop(sequence: list[str], state: dict) -> list[str]:
    """
    Después de que human_review decida loop/add,
    inyecta rewrite → critic → human_review al frente del resto de la secuencia.
    """
    # Eliminar lo que queda de la secuencia después de human_review
    try:
        hr_idx = sequence.index("human_review")
        remaining = sequence[hr_idx + 1:]
    except ValueError:
        remaining = []

    return ["rewrite", "critic", "BRANCH_QUALITY", "human_review"] + remaining


def _safe_state(state: dict) -> dict:
    """Devuelve el estado sin campos que no se pueden serializar."""
    skip = set()
    clean = {}
    for k, v in state.items():
        if k in skip:
            continue
        try:
            json.dumps(v)
            clean[k] = v
        except (TypeError, ValueError):
            clean[k] = str(v)
    return clean


def _safe_output(output: dict) -> dict:
    """Limpia el output de un nodo para serialización JSON."""
    return _safe_state(output)