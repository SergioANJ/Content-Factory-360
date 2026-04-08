
def route_quality(state):
    iteration = state.get("iteration", 0)
    score = state.get("quality_score", 0)

    if iteration >= 2:
        print("🔴 Límite alcanzado, enviando a human_review")
        return "human_review"

    if score < 7:
        print("🟡 Reescribiendo contenido")
        return "rewrite"

    print("🟢 Calidad suficiente")
    return "human_review"