from app.utils.llm import call_llm

def planner_node(state):

    prompt=f"""
    Eres un experto en planner de contenido.

    Tema: {state['topic']}

    Decide:
    1. ¿Necesitas investigación? (true/false)
    2. Estrategia  de contenido

    Responde en  JSON:
    {{
        "need_research": true/false
        "plan": "...."
    }}
    """

    response = call_llm(prompt, mode="json")

    import json
    parsed = json.loads(response)

    return{
        "needs_research": parsed["need_research"],
        "plan": parsed["plan"],
        "iteration": 0
    }