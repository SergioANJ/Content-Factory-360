from app.utils.llm import call_llm


def blog_node(state):
    topic = state["topic"]
    plan = state.get("plan", "")
    research = state.get("research", "")

    prompt = f"""
    Eres un experto en marketing de contenidos.

    Tema: {topic}
    Estrategia: {plan}

    Contexto (investigación):
    {research}

    Escribe un blog post:
    - Claro
    - Bien estructurado
    - Atractivo
    - Con título incluido

    No expliques nada adicional.
    """

    blog = call_llm(prompt, mode="text", max_words=150)

    return {
        "blog": blog
    }