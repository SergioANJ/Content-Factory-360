from app.utils.llm import call_llm
import json


def critic_node(state):
    blog = state["blog"]

    prompt = f"""
    Eres un crítico experto en contenido digital.

    Evalúa el siguiente blog:

    {blog}

    Califica de 1 a 10 considerando:
    - claridad
    - valor
    - estructura
    - tono

    También da feedback breve.

    Responde SOLO en JSON:

    {{
        "score": number,
        "feedback": "..."
    }}
    """

    response = call_llm(prompt, mode="json")
    parsed = json.loads(response)

    return {
        "quality_score": parsed["score"],
        "critique": parsed["feedback"]
    }