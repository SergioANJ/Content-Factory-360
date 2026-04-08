

def route_research(state):
    if state["needs_research"]:
        return "research"
    return "blog"