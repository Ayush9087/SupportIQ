from . import agent, search

CASES = [
    ("delivery", "How long does standard shipping take?", "3–5"),
    ("delivery", "My shipment is late", "carrier"),
    ("delivery", "Where is my order?", "order picker"),
    ("delivery", "Mera order kab aayega?", "shipping"),
    ("returns", "What is the return window?", "7 days"),
    ("returns", "Can I exchange this?", "packaging"),
    ("returns", "Product wapas kaise karu?", "unused"),
    ("refund", "How long does a refund take?", "5–7"),
    ("refund", "Refund kab milega?", "original payment"),
    ("refund", "Missing refund credit", "ticket"),
    ("cancel", "Can I cancel a shipped order?", "processing"),
    ("cancel", "Order cancellation rules", "agent"),
    ("payment", "I was charged twice", "duplicate"),
    ("payment", "Payment issue", "payment"),
    ("damaged", "Broken product", "48 hours"),
    ("damaged", "Wrong item in parcel", "photos"),
    ("warranty", "Warranty duration", "12-month"),
    ("warranty", "What warranty covers defects?", "invoice"),
    ("address", "How to change address?", "processing"),
    ("address", "Change delivery address after dispatch", "cannot"),
]


def run():
    rows = []
    for topic, q, fragment in CASES:
        r = agent.ask("eval", q, live=False)
        rows.append(
            dict(
                question=q,
                expected=topic,
                source=bool(r["sources"]) and r["sources"][0]["document"] == topic,
                content=fragment in r["answer"].lower(),
                tool=r["tool"] == "search_policy",
                ms=r["ms"],
            )
        )
    return {
        "rows": rows,
        "search": "BM25 + MiniLM" if search.encoder is not None else "BM25",
    }
