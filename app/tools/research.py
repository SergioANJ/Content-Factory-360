from tavily import TavilyClient
import os

client = TavilyClient(api_key=os.getenv("TAVILY_API_KEY"))

def search_tool(query: str):
    result = client.search(query=query, max_results=3)

    # extraer solo contenido útil
    snippets = [r["content"] for r in result["results"]]

    return "\n".join(snippets)