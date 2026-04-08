import os
from openai import OpenAI
from dotenv import load_dotenv

# Cargamos las variables de entorno (donde debe estar tu OPENAI_API_KEY)
load_dotenv()

client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))

def call_llm(
    prompt: str,
    model: str = "gpt-4o-mini",
    mode: str = "text",  # 👈 clave
    max_words: int = 120
):
    """
    Wrapper flexible para LLM:
    - mode="json" → fuerza JSON
    - mode="text" → respuesta libre
    """

    try:
        system_message = f"""
        Eres un experto en estrategia de contenido.

        Reglas:
        - Sé claro y directo
        - Evita redundancias
        - Máximo {max_words} palabras
        """

        params = {
            "model": model,
            "messages": [
                {"role": "system", "content": system_message},
                {"role": "user", "content": prompt}
            ],
            "temperature": 0
        }

        # 🔥 solo activar JSON cuando se necesite
        if mode == "json":
            params["response_format"] = {"type": "json_object"}

        response = client.chat.completions.create(**params)

        return response.choices[0].message.content

    except Exception as e:
        print(f"Error llamando al LLM: {e}")
        return None