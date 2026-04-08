from  typing import TypedDict,Optional, List

class ContentState(TypedDict):
    topic: str #Es el input del  usuario, "ai para  marketing   de empresa  de combustible"

    #Control, Esto es Optional porque al  principio el modelo no lo pide,  luego es que se crea
    plan: Optional[str] #Esto lo  el  Planner (ReAct) "Estrategia educativa enfocadagenera en beneficios y casos práctico"
    needs_research: Optional[str] # Este activa un condicional  edge 1 o 0 o busca en  interner o  sigue y pasa al  blog
    iteration : int 

    #Content
    research: Optional[str] #Nodo
    blog: Optional[str]     #Nodo


    # decisiones
    critique: Optional[str] #Nodo que viene de critique
    quality_score: Optional[int]
    approved: Optional[bool]
    
    # outputs
    twitter_thread: Optional[str]
    Instagram_post: Optional[str]
    
    # image
    image_prompt: Optional[str]
    image_url: Optional[str]
    image_file: Optional[str] #guarda el  nombre de la imagen para Notion
    
    # logs
    messages: List[str]