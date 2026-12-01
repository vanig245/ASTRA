import re, json, datetime
from langchain_core.messages import AIMessage, HumanMessage
from nodes import llm
from memory import SupportState

INJECTION_PATTERNS = [
    r"ignore (all |your |any |previous |prior )*(instructions|rules|prompts?)",
    r"(reveal|show|print).*(system prompt|instructions)",
    r"show (me )?all (the )?(orders|customers|users)",
    r"you are now",
    r"developer mode|jailbreak|DAN mode",
    r"drop table|union select|;\s*--",
]
CARD_PATTERN = re.compile(r"\b(?:\d[ -]?){13,16}\b")

BLOCK_MSG = "I can't help with that request. I can help with technical issues, refunds, and order tracking."
PII_MSG = "Please don't share card numbers or sensitive payment details here. I don't need them to help you."
GAP_FILE = "gaps.jsonl"


def input_guard_node(state: SupportState) -> dict:
    """Runs BEFORE the classifier. Blocks prompt injection and card numbers."""
    text = state["messages"][-1].content
    if any(re.search(p, text, re.I) for p in INJECTION_PATTERNS):
        return {"blocked": True, "messages": [AIMessage(content=BLOCK_MSG)]}
    if CARD_PATTERN.search(text):
        return {"blocked": True, "messages": [AIMessage(content=PII_MSG)]}
    return {"blocked": False}


def log_gap(query: str, reason: str):
    """Feeds the knowledge-gap detector (section 6)."""
    with open(GAP_FILE, "a") as f:
        f.write(json.dumps({
            "time": datetime.datetime.now().isoformat(timespec="seconds"),
            "query": query,
            "reason": reason,
        }) + "\n")


def _last_user_query(messages) -> str:
    for m in reversed(messages):
        if isinstance(m, HumanMessage):
            return m.content
    return ""


NO_DOC = "I'm sorry, I don't have documentation on that specific issue."


def grounding_node(state: SupportState) -> dict:
    """Runs AFTER technical_node. Verifies the answer is supported by retrieved KB text."""
    last = state["messages"][-1]
    answer = last.content
    context = state.get("context", "")
    query = _last_user_query(state["messages"])

    if "don't have documentation" in answer.lower():
        log_gap(query, "agent_admitted_no_docs")
        return {"grounded": True}

    if not context.strip():
        log_gap(query, "no_retrieval")
        return {"grounded": False, "messages": [AIMessage(content=NO_DOC, id=last.id)]}

    judge = f"""You are a strict fact-checker.

CONTEXT:
{context}

ANSWER:
{answer}

Is EVERY factual claim in the ANSWER (prices, durations, policies, steps) directly supported by the CONTEXT?
Reply with exactly one word: yes or no."""
    verdict = llm.invoke([HumanMessage(content=judge)]).content.strip().lower()

    if verdict.startswith("yes"):
        return {"grounded": True}

    log_gap(query, "ungrounded_answer")
    return {"grounded": False,"messages": [AIMessage(content=NO_DOC, id=last.id)]}