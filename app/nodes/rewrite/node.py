from app.utils.llm import call_llm

def rewrite_node(state):
    prompt = f"""
    Mejora el siguiente blog usando esta crítica:

    BLOG:
    {state['blog']}

    CRÍTICA:
    {state['critique']}
    """

    improved = call_llm(prompt)

    return {
        "blog": improved,
        "iteration": state.get("iteration", 0) + 1
    }