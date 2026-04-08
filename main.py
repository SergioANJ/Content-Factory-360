from app.graph.builder import graph


if __name__ == "__main__":
    result = graph.invoke({"name": "sergio"})

    print(result)