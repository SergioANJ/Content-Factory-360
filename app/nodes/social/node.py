from app.utils.llm import call_llm


def social_node(state):
    blog = state["blog"]

    prompt = f"""
    Convierte este blog en:

    1. Un hilo de Twitter
    2. Un post de Instagram

    BLOG:
    {blog}

    Responde en texto claro separado.
    """

    social = call_llm(prompt, mode="text", max_words=80)

    return {
        "twitter_thread": social,
        "Instagram_post": social
    }