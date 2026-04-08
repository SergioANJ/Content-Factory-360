from app.tools.notion import save_to_notion


def notion_node(state):
    save_to_notion(state)

    return {
        "messages": state.get("messages", []) + ["Saved to Notion"]
    }