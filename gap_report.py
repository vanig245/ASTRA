import json, collections
from sklearn.cluster import AgglomerativeClustering
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_core.messages import HumanMessage
from nodes import llm

rows = [json.loads(l) for l in open("gaps.jsonl")]
rows = [r for r in rows if r["reason"] != "ungrounded_answer"]
queries = [r["query"] for r in rows]
if len(queries) < 2:
    raise SystemExit("Need at least 2 logged gaps to cluster.")

emb = HuggingFaceEmbeddings(model_name="all-MiniLM-L6-v2").embed_documents(queries)
labels = AgglomerativeClustering(
    n_clusters=None, distance_threshold=0.45, metric="cosine", linkage="average"
).fit_predict(emb)

clusters = collections.defaultdict(list)
for q, l in zip(queries, labels):
    clusters[l].append(q)

report = ["# ASTRA Knowledge Gap Report\n"]
for qs in sorted(clusters.values(), key=len, reverse=True):
    prompt = (
        "These customer questions could not be answered from our knowledge base:\n"
        + "\n".join(f"- {q}" for q in qs[:10])
        + "\n\nSuggest ONE knowledge base article to write: a title and a 3-bullet outline."
    )
    suggestion = llm.invoke([HumanMessage(content=prompt)]).content
    report.append(f"## {len(qs)} unanswered question(s)\nExamples: {qs[:3]}\n\n{suggestion}\n")

open("gap_report.md", "w").write("\n".join(report))
print("Wrote gap_report.md")