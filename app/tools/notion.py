from notion_client import Client
import os
from datetime import datetime

notion = Client(auth=os.getenv("NOTION_API_KEY"))


def save_to_notion(state):
    notion.pages.create(
        parent={"database_id": os.getenv("NOTION_DB_ID")},
        properties={

            # 🟣 Title
            "Name": {
                "title": [
                    {"text": {"content": state.get("topic", "")}}
                ]
            },

            # 🟡 Blog
            "Blog": {
                "rich_text": [
                    {"text": {"content": state.get("blog", "")}}
                ]
            },

            # 🔵 Twitter
            "Twitter": {
                "rich_text": [
                    {"text": {"content": state.get("twitter_thread", "")}}
                ]
            },

            # 🔷 LinkedIn
            "Instagram": {
                "rich_text": [
                    {"text": {"content": state.get("Instagram_post", "")}}
                ]
            },

            # 🟢 Image URL
            "Image": {
                "rich_text": [
                    {"text": {"content": state.get("image_file", "Sin imagen")}}
                ]
            },
            # 🟠 Status
            "Status": {
                "select": {  
                    "name": "Approved" if state.get("approved") else "Draft"
                }
            },

            # ⚪ Fecha
            "Created At": {
                "date": {
                    "start": datetime.now().isoformat()
                }
            },

            # 🧠 Score
            "Score": {
                "number": state.get("quality_score", 0)
            },

            # 🧠 Iterations
            "Iterations": {
                "number": state.get("iteration", 0)
            }
        }
    )