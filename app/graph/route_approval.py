
def route_approval(state):
    if state["approved"]:
        return "social"
    return "rewrite"