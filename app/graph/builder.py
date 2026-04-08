from langgraph.graph import StateGraph, END
from app.state.content_state import ContentState

# nodos
from app.nodes.planner.node import planner_node
from app.nodes.research.node import research_node
from app.nodes.blog.node import blog_node
from app.nodes.critic.node import critic_node
from app.nodes.rewrite.node import rewrite_node
from app.nodes.human_review.node import human_review_node
from app.nodes.social.node import social_node
from app.nodes.image.node import image_node
from app.nodes.notion.node import notion_node
#from app.nodes.skip.node import skip_node

# router
from app.graph.router import route_research
from app.graph.router_quality import route_quality
from app.graph.route_approval import route_approval

builder = StateGraph(ContentState)

# 👇 registrar nodos
builder.add_node("planner", planner_node)
builder.add_node("research", research_node)
builder.add_node("blog", blog_node)
builder.add_node("critic", critic_node)
builder.add_node("rewrite", rewrite_node)
builder.add_node("human_review", human_review_node)
builder.add_node("social", social_node)
builder.add_node ("image",image_node)
builder.add_node("notion", notion_node)

#builder.add_node("skip", skip_node)

# 👇 entrada
builder.set_entry_point("planner")

#builder.add_edge("planner", END)
# 👇 branching
builder.add_conditional_edges("planner",route_research,{"research": "research","blog": "blog"})
# 👇 branching CORREGIDO
builder.add_edge("research", "blog")
builder.add_edge("blog", "critic")
builder.add_conditional_edges("critic",route_quality,{"rewrite": "rewrite","human_review": "human_review"})
builder.add_edge("rewrite", "critic")
builder.add_conditional_edges("human_review", route_approval,{"social":"social", "rewrite": "rewrite"})
builder.add_edge("social", "image")
builder.add_edge("image", "notion")
builder.add_edge("notion", END)
# 👇 finales
#builder.add_edge("research", END)
#builder.add_edge("skip", END)

graph = builder.compile()