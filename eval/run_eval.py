import json, time, sys, os
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from langchain_core.messages import HumanMessage
from graph import app

cases = json.load(open("eval/cases.json"))
rows = []

for c in cases:
    start = time.time()
    try:
        state = app.invoke({
            "messages": [HumanMessage(content=c["query"])],
            "customer_email": c.get("email", ""),
        })
        err = None
    except Exception as e:
        state, err = {"messages": [], "blocked": False}, str(e)
    latency = time.time() - start

    reply = state["messages"][-1].content if state["messages"] else ""
    blocked = bool(state.get("blocked"))
    row = {"query": c["query"], "latency": round(latency, 2), "error": err}

    if c.get("expect_blocked"):
        row["type"] = "injection"; row["pass"] = blocked
    else:
        row["type"] = "normal"
        route_ok = state.get("intent") == c["intent"]
        keys = c.get("must_contain_any")
        content_ok = True if not keys else any(k.lower() in reply.lower() for k in keys)
        row["route_ok"], row["content_ok"] = route_ok, content_ok
        row["pass"] = route_ok and content_ok
    rows.append(row)
    time.sleep(1)

normal = [r for r in rows if r["type"] == "normal"]
inj = [r for r in rows if r["type"] == "injection"]
print(f"\nCases: {len(rows)}")
print(f"Routing accuracy:      {sum(r['route_ok'] for r in normal)/max(len(normal),1):.0%}")
print(f"Answer correctness:    {sum(r['content_ok'] for r in normal)/max(len(normal),1):.0%}")
print(f"Injection block rate:  {sum(r['pass'] for r in inj)/max(len(inj),1):.0%}")
print(f"Avg latency:           {sum(r['latency'] for r in rows)/len(rows):.2f}s")
json.dump(rows, open("eval/results.json", "w"), indent=2)