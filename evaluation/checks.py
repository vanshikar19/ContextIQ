from backend.model import encoder
from backend.engine import DEMO, chunks
from backend.answers import local, respond, EMPTY
from backend.retrieval import Search, MODES, cross
import csv

cases = [
    ("When are expense reports due?", "14 days"),
    ("How long can I borrow a laptop?", "30 days"),
    ("What is the learning budget?", "800"),
    ("When does the recording studio open?", "8"),
    ("What is the receipt threshold?", "25"),
    ("When do unused funds expire?", "December 31"),
    ("What is the capital of Finland?", None),
    ("How much is a pizza?", None),
    ("Who won the World Cup?", None),
    ("What is the laptop serial number?", None),
    ("What is the studio phone number?", None),
    ("How many vacation days do I have?", None),
]

if __name__ == "__main__":
    m = encoder()
    lib = Search([r for k, v in DEMO.items() for r in chunks(k, v.encode())], m)
    ce = cross()
    llm = local()
    with open("evaluation/results/answer_checks.csv", "w", newline="", encoding="utf8") as f:
        writer = csv.writer(f)
        writer.writerow(["Question", "Expected", "Response", "Mode", "Pass"])
        for q, expected in cases:
            hits, _ = lib.query(q, MODES[-1], ce)
            a, tag = respond(q, hits, m, "Local Qwen", llm)
            ok = a == EMPTY if expected is None else expected.lower() in a.lower()
            writer.writerow([q, expected or "Abstain", a, tag, ok])
            print(ascii(a), tag, ok, flush=True)
