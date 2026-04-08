from app.utils.llm import call_llm
from app.tools.research import search_tool  # 👈 importar tool


def research_node(state):
    topic = state["topic"]
    plan = state.get("plan", "")

    # 🔍 1. llamar a la tool
    search_results = search_tool(topic)

    # 🧠 2. usar resultados en el prompt
    prompt = f"""
    Investiga el siguiente tema para crear contenido:

    Tema: {topic}
    Estrategia: {plan}

    Información encontrada en internet:
    {search_results}

    A partir de esto, genera:
    - puntos clave
    - tendencias
    - datos relevantes

    Sé claro y conciso.
    """

    research = call_llm(prompt, mode="text", max_words=120)

    return {
        "research": research
    }