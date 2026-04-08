import base64
from openai import OpenAI
import os
import uuid

client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))

def image_node(state):
    topic = state["topic"]
    blog = state["blog"]

    prompt = f"""
    Crea una descripción visual para una imagen sobre:

    Tema: {topic}

    Basado en:
    {blog}

    Estilo moderno, llamativo.
    Que no sobresalga de un tamaño 1024x1024
    """

    response = client.images.generate(
        model="gpt-image-1",
        prompt=prompt,
        size="1024x1024"
    )

    image_base64 = response.data[0].b64_json
    
    # Guardar en disco para Notion
    file_name = f"output_{uuid.uuid4().hex}.png"
    image_bytes = base64.b64decode(image_base64)
    with open(file_name, "wb") as f:
        f.write(image_bytes)

    return {
        "image_prompt": prompt,
        "image_url": f"data:image/png;base64,{image_base64}",  # para el frontend
        "image_file": file_name   # para Notion
    }