import os, json, re, threading, logging
from rank_bm25 import BM25Okapi
from . import db

encoder = None
lock = threading.Lock()


def index():
    global encoder
    if os.getenv("EMBEDDINGS", "cached") == "off":
        return
    with lock:
        try:
            from sentence_transformers import SentenceTransformer
            import torch

            torch.set_num_threads(min(4, torch.get_num_threads()))
            model = encoder or SentenceTransformer(
                "sentence-transformers/all-MiniLM-L6-v2",
                device="cpu",
                local_files_only=os.getenv("EMBEDDINGS") != "download",
            )
            with db.connect() as c:
                docs = c.rows("select * from chunks where embedding is null")
            if docs:
                vecs = model.encode(
                    [x["body"] for x in docs],
                    normalize_embeddings=True,
                    show_progress_bar=False,
                )
                with db.connect() as c:
                    for x, v in zip(docs, vecs):
                        c.run(
                            "update chunks set embedding=? where id=?",
                            json.dumps(v.tolist()),
                            x["id"],
                        )
            encoder = model
        except Exception as exc:
            logging.warning(
                "Semantic retrieval unavailable (%s). Using BM25.", type(exc).__name__
            )


def words(q):
    stop = set(
        "is an of how what can i for to at a it has or me my the where are about do your when in by from why you we they will does this that was with and on have all so as if who would please help tell need know there be".split()
    )
    return [w for w in re.findall(r"[a-z0-9]+", q.lower()) if w not in stop]


def find(q, limit=3):
    # Encode before borrowing a connection. Fetch keyword and vector data together.
    vec = None
    if encoder is not None:
        vec = encoder.encode(q, normalize_embeddings=True, show_progress_bar=False)
    fields = ""
    args = ()
    if vec is not None:
        if db.CLOUD:
            fields = ", 1-(c.embedding <=> ?::vector) as score"
            args = (json.dumps(vec.tolist()),)
        else:
            fields = ", c.embedding"
    with db.connect(single=True) as c:
        data = c.rows(
            "select c.id,c.document,d.title,c.body" + fields
            + " from chunks c join documents d on d.id=c.document order by c.id",
            *args,
        )
    if not data:
        return []
    corpus = [words(r["title"] + " " + r["body"]) or ["_"] for r in data]
    bm = BM25Okapi(corpus).get_scores(words(q))
    ranks = {r["id"]: 0.0 for r in data}
    for i, ix in enumerate(bm.argsort()[::-1]):
        if bm[ix] > 0:
            ranks[data[ix]["id"]] += 1 / (10 + i)
    if vec is not None:
        scores = {}
        for row in data:
            if db.CLOUD:
                score = row.pop("score")
            else:
                embedding = row.pop("embedding")
                score = vec.dot(json.loads(embedding)) if embedding else None
            if score is not None and score >= 0.38:
                scores[row["id"]] = score
        for i, key in enumerate(sorted(scores, key=scores.get, reverse=True)):
            ranks[key] += 1 / (10 + i)
    return [r for r in sorted(data, key=lambda x: -ranks[x["id"]]) if ranks[r["id"]]][:limit]
