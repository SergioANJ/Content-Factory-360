# ⚡ Content Factory 360

Agente de inteligencia artificial que genera campañas de contenido completas a partir de un solo prompt. Construido con **LangGraph**, **FastAPI** y **React**.

---

## ¿Qué hace?

Le das un tema y el agente genera de forma autónoma:

1. **Plan de contenido** — estrategia y enfoque
2. **Investigación** — búsqueda web con Tavily (condicional)
3. **Blog post** — redacción completa con título
4. **Crítica automática** — evalúa calidad del 1 al 10
5. **Reescritura** — si el score es menor a 7, reescribe automáticamente
6. **Revisión humana** — el usuario aprueba, rechaza o agrega feedback
7. **Redes sociales** — hilo de Twitter y post de LinkedIn
8. **Imagen** — generada con GPT Image 1
9. **Notion** — todo guardado automáticamente en tu base de datos

---

## Arquitectura

```
Usuario
  │
  ▼
React (localhost:5173)
  │
  ├── POST /run          → inicia la campaña
  ├── GET  /stream/:id   → recibe eventos en tiempo real (SSE)
  ├── POST /review       → envía decisión del human review
  └── GET  /session/:id  → consulta estado actual
  │
  ▼
FastAPI (localhost:8000)
  │
  └── LangGraph
        ├── planner
        ├── research       (condicional)
        ├── blog
        ├── critic
        ├── rewrite        (loop si score < 7, máx 2 veces)
        ├── human_review   ← pausa y espera al usuario
        ├── social
        ├── image
        └── notion
```

### Human-in-the-Loop

El nodo `human_review` es el corazón del sistema. Cuando el grafo llega ahí, **se pausa completamente** usando `asyncio.Event()` — un semáforo asíncrono que congela la ejecución sin bloquear el servidor. El frontend muestra el blog generado con su puntaje y le presenta al usuario tres opciones:

- ✅ **Aprobar** — continuar a redes sociales e imagen
- 🔄 **Reintentar** — reescribir automáticamente con la crítica existente
- 💬 **Agregar feedback** — escribir indicaciones específicas y reescribir

Cuando el usuario decide, el frontend llama `POST /review`, el semáforo se activa y el grafo continúa.

### SSE (Server-Sent Events)

El frontend se suscribe a `GET /stream/{session_id}` y recibe eventos en tiempo real conforme avanza cada nodo:

```
data: {"event": "node_start",    "node": "planner", ...}
data: {"event": "node_complete", "node": "planner", "output": {...}}
data: {"event": "waiting_review", ...}
data: {"event": "done", ...}
```

---

## Estructura del proyecto

```
content-factory-360/
├── app/                        ← lógica del agente
│   ├── graph/
│   │   ├── builder.py          ← construcción del grafo LangGraph
│   │   ├── router.py           ← decide si hace research o no
│   │   ├── router_quality.py   ← decide si reescribe o pasa a human review
│   │   └── route_approval.py   ← decide si aprueba o reescribe
│   ├── nodes/
│   │   ├── planner/            ← genera el plan de contenido
│   │   ├── research/           ← investiga con Tavily
│   │   ├── blog/               ← redacta el blog post
│   │   ├── critic/             ← evalúa la calidad
│   │   ├── rewrite/            ← mejora el blog
│   │   ├── human_review/       ← pausa para revisión humana
│   │   ├── social/             ← genera Twitter y Instagram
│   │   ├── image/              ← genera imagen con GPT Image 1
│   │   └── notion/             ← guarda en Notion
│   ├── state/
│   │   └── content_state.py    ← definición del estado del grafo
│   ├── tools/
│   │   ├── notion.py           ← cliente de Notion
│   │   └── research.py         ← cliente de Tavily
│   └── utils/
│       └── llm.py              ← wrapper de OpenAI
│
├── api/
│   └── main.py                 ← FastAPI: endpoints, SSE, human review
│
├── frontend/
│   ├── src/
│   │   ├── App.jsx             ← interfaz React completa
│   │   └── main.jsx
│   ├── index.html
│   └── package.json
│
├── .env                        ← variables de entorno (no subir a git)
├── .gitignore
└── pyproject.toml              ← dependencias Python (uv)
```

---

## Requisitos previos

- **Python 3.11+**
- **uv** — gestor de paquetes y entornos Python
- **Node.js 18+** y **npm**
- Cuentas y API keys de: OpenAI, Tavily, Notion

### Instalar uv (si no lo tienes)

```bash
# macOS / Linux
curl -LsSf https://astral.sh/uv/install.sh | sh

# Windows (PowerShell)
powershell -c "irm https://astral.sh/uv/install.ps1 | iex"
```

---

## Instalación

### 1. Clonar el repositorio

```bash
git clone https://github.com/tu-usuario/content-factory-360.git
cd content-factory-360
```

### 2. Instalar dependencias Python con uv

```bash
uv sync
```

Esto lee el `pyproject.toml`, crea el entorno virtual en `.venv` e instala todo automáticamente. No necesitas `pip install` ni crear el venv manualmente.

### 3. Configurar variables de entorno

Crea un archivo `.env` en la raíz del proyecto:

```env
OPENAI_API_KEY=sk-...
TAVILY_API_KEY=tvly-...
NOTION_API_KEY=secret_...
NOTION_DB_ID=...
```

#### Cómo obtener cada key

**OPENAI_API_KEY**
1. Ve a [platform.openai.com](https://platform.openai.com)
2. API Keys → Create new secret key

**TAVILY_API_KEY**
1. Ve a [tavily.com](https://tavily.com)
2. Regístrate → Dashboard → API Keys

**NOTION_API_KEY y NOTION_DB_ID**
1. Ve a [notion.so/my-integrations](https://www.notion.so/my-integrations)
2. New integration → copia el token (es el `NOTION_API_KEY`)
3. Abre tu base de datos en Notion → los tres puntos → Connections → conecta tu integración
4. Copia el ID de la URL de la base de datos — es la parte después del último `/` y antes del `?`: `notion.so/workspace/`**`este-es-el-id`**`?v=...`

#### Estructura esperada en Notion

Tu base de datos debe tener estas columnas con exactamente estos nombres y tipos:

| Columna | Tipo |
|---|---|
| Name | Title |
| Blog | Text |
| Twitter | Text |
| LinkedIn | Text |
| Image | Text |
| Status | Select |
| Created At | Date |
| Score | Number |
| Iterations | Number |

### 4. Instalar dependencias del frontend

```bash
cd frontend
npm install
cd ..
```

---

## Correr el proyecto

Necesitas **dos terminales abiertas** al mismo tiempo.

### Terminal 1 — Backend (FastAPI)

Siempre desde la raíz del proyecto (`content-factory-360/`):

```bash
uv run uvicorn api.main:app --reload --port 8000
```

Verifica que esté corriendo abriendo: [http://localhost:8000/health](http://localhost:8000/health)

Debe devolver: `{"ok": true}`

La documentación interactiva (Swagger) está en: [http://localhost:8000/docs](http://localhost:8000/docs)

### Terminal 2 — Frontend (React)

```bash
cd frontend
npm run dev
```
Abre el navegador en: [http://localhost:5173](http://localhost:5173)

### Terminal 3 — Para pruebas Lang Smith

```bash
uv run langgraph dev
```
---

## Uso

1. Escribe el tema de tu campaña en el input
2. Click en **Lanzar campaña**
3. Observa cómo avanza cada nodo en tiempo real
4. Cuando llegue a **Revisión Humana**, lee el blog generado y elige:
   - Aprobar → continúa automáticamente
   - Reintentar → reescribe y vuelve a revisión
   - Agregar feedback → escribe qué cambiar y reescribe
5. Al terminar, descarga la imagen y revisa Notion

---

## Subir a GitHub

### Configuración inicial

```bash
# Inicializar git en el proyecto
git init

# Crear el .gitignore antes de cualquier commit
```

Crea el archivo `.gitignore` en la raíz:

```gitignore
# Entorno virtual
.venv/

# Variables de entorno — NUNCA subir esto
.env

# Imágenes generadas
output_*.png

# Python
__pycache__/
*.pyc
*.pyo
.pytest_cache/

# Node
frontend/node_modules/
frontend/dist/

# IDEs
.vscode/
.idea/

# Sistema operativo
.DS_Store
Thumbs.db
```

### Estrategia de ramas

El proyecto usa dos ramas principales:

```
main          ← producción (código estable, listo para usar)
develop       ← desarrollo (aquí se trabaja día a día)
```

**Regla:** nunca trabajar directamente en `main`. Todo pasa primero por `develop` y cuando está probado se fusiona a `main`.

### Primer push

```bash
# Crear el repositorio en github.com primero, luego:

git init
git add .
git commit -m "feat: initial commit - Content Factory 360"

# Conectar con GitHub
git remote add origin https://github.com/tu-usuario/content-factory-360.git

# Subir a main
git push -u origin main

# Crear rama develop desde main
git checkout -b develop
git push -u origin develop
```

### Flujo de trabajo diario

```bash
# Siempre trabajar en develop
git checkout develop

# Hacer cambios...
# Cuando termines:
git add .
git commit -m "feat: descripción del cambio"
git push origin develop
```

### Pasar cambios de develop a main (cuando está listo)

```bash
git checkout main
git merge develop
git push origin main

# Volver a develop para seguir trabajando
git checkout develop
```

### Convención de commits

Usa este formato para los mensajes de commit:

```
feat:     nueva funcionalidad
fix:      corrección de bug
refactor: reorganización de código sin cambiar funcionalidad
docs:     cambios en documentación
chore:    tareas de mantenimiento (dependencias, config)
```

Ejemplos:
```bash
git commit -m "feat: agregar selector de idioma en el input"
git commit -m "fix: corregir scroll automático en el log"
git commit -m "docs: actualizar README con instrucciones de Notion"
```

---

## Tecnologías utilizadas

| Capa | Tecnología |
|---|---|
| Agente / Grafo | LangGraph |
| LLM | GPT-4o mini (texto), GPT Image 1 (imágenes) |
| Búsqueda web | Tavily |
| Backend | FastAPI + uvicorn |
| Streaming | Server-Sent Events (SSE) |
| Frontend | React + Vite |
| Gestión de paquetes Python | **uv** |
| Almacenamiento | Notion API |
| Observabilidad | LangSmith (opcional) |

---

## Solución de problemas frecuentes

**`ModuleNotFoundError: No module named 'api'`**
Estás corriendo uvicorn desde la carpeta equivocada. Asegúrate de estar en la raíz `content-factory-360/`, no dentro de `app/` ni `frontend/`.

**`ERR_CONNECTION_REFUSED` en el frontend**
El backend no está corriendo. Verifica la Terminal 1 y que el puerto 8000 esté libre.

**Error 413 en Notion**
La imagen base64 es demasiado grande para Notion. El campo `Image` debe ser de tipo `Text` y guardar solo el nombre del archivo, no el base64.

**El stream SSE no llega al frontend**
Verifica que el CORS esté configurado en `api/main.py` y que el frontend apunte a `http://localhost:8000`.