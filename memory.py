from typing import TypedDict, Annotated
from langgraph.graph.message import add_messages

class SupportState(TypedDict):
    messages: Annotated[list, add_messages] #chat history
    intent : str #to hold things like technical or billing etc
    customer_email: str   # verified identity, set by the app, never by the LLM
    blocked: bool         # set by input_guard
    context: str          # retrieved kb text, used by the grounding check
    grounded: bool        # use for grounded node