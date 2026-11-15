"""Build a CFA quiz index: page + crop boxes + answer letter per question.
Stores NO question text. Usage: python cfa-index.py <pdf> <book_id> <first_reading> <last_reading> <out_dir> [id_prefix]
"""
import json, os, re, sys, fitz

pdf, book_id, r_first, r_last, out_dir = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5]
prefix = sys.argv[6] if len(sys.argv) > 6 else "FSA"
doc = fitz.open(pdf)

# Every text line in reading order: (page_index, y0, y1, text)
lines = []
for pi, page in enumerate(doc):
    d = page.get_text("dict")
    for b in d["blocks"]:
        for l in b.get("lines", []):
            t = "".join(s["text"] for s in l["spans"]).strip()
            if t:
                lines.append((pi, l["bbox"][1], l["bbox"][3], l["bbox"][0], t))
# keep per-page reading order
lines.sort(key=lambda x: (x[0], round(x[1], 1), x[3]))

R_HEAD = re.compile(r"^READING (\d+)$")
QUIZ = re.compile(r"^MODULE QUIZ (\d+)\.(\d+)((?:,\s*\d+\.\d+)*)", re.I)
END = re.compile(r"^(MODULE \d+\.\d+:|KEY CONCEPTS|ANSWER KEY FOR MODULE QUIZZES|READING \d+$)")
QSTART = re.compile(r"^(\d{1,2})\.(\s|$)")
KEYQ = re.compile(r"^(\d{1,2})\.\s*([ABC])\b")

# reading titles from the body heading (first READING header after the TOC)
titles = {}
for i, (pi, y0, y1, x, t) in enumerate(lines):
    m = R_HEAD.match(t)
    if m and pi <= 10:  # contents pages: "READING n" then the title line
        n = int(m.group(1))
        nxt = next((l[4] for l in lines[i + 1:i + 3] if l[0] == pi), "")
        titles.setdefault(n, nxt)

quizzes = {}  # "28.1" -> list of questions {n, boxes}
keys = {}     # "28.1" -> {n: letter}, plus key page
key_pages = {}
mode = None
cur = None


def close(pi, y0):
    """Extend the open question's last box down to the next element, so options
    drawn as images or tables (no text layer) stay inside the crop."""
    if mode != "quiz" or not cur or not quizzes[cur]:
        return
    last = quizzes[cur][-1]["boxes"][-1]
    if last[0] == pi:
        last[2] = max(last[2], y0 - 2)
    else:
        last[2] = max(last[2], doc[last[0]].rect.height * 0.94)
        # options drawn as an image at the top of the next page, above the next element
        h = doc[pi].rect.height
        if pi == last[0] + 1 and y0 / h > 0.09:
            quizzes[cur][-1]["boxes"].append([pi, h * 0.05, y0 - 2])


for i, (pi, y0, y1, x, t) in enumerate(lines):
    if t.startswith("ANSWER KEY FOR MODULE QUIZZES"):
        close(pi, y0); mode = "key"; cur = None; continue
    if R_HEAD.match(t) and pi > 10:
        close(pi, y0); mode = None; cur = None; continue
    m = QUIZ.match(t)
    if m:
        qid = f"{m.group(1)}.{m.group(2)}" + (m.group(3).replace(" ", "") if m.group(3) else "")
        if mode == "key" or not t.startswith("MODULE QUIZ"):
            # key blocks are headed "Module Quiz n.m" (mixed case); some readings
            # have no "ANSWER KEY FOR MODULE QUIZZES" line before them
            if mode == "quiz":
                close(pi, y0)
            mode = "key"; cur = qid; keys.setdefault(qid, {}); key_pages.setdefault(qid, pi)
        elif t.startswith("MODULE QUIZ"):  # quiz headers are upper case in the body
            close(pi, y0)
            cur = qid; mode = "quiz"; quizzes.setdefault(qid, [])
        continue
    if mode == "quiz" and cur:
        if END.match(t):
            close(pi, y0); cur = None; mode = None; continue
        qm = QSTART.match(t)
        qs = quizzes[cur]
        if qm and int(qm.group(1)) == len(qs) + 1:
            close(pi, y0)
            qs.append({"n": int(qm.group(1)), "boxes": [[pi, y0, y1]]})
        elif qs:
            last = qs[-1]["boxes"][-1]
            if last[0] == pi:
                last[2] = max(last[2], y1)
            else:  # question runs onto the next page: take the rest of this page too
                last[2] = max(last[2], doc[last[0]].rect.height * 0.94)
                qs[-1]["boxes"].append([pi, y0, y1])
    elif mode == "key" and cur:
        if t.upper().startswith("TOPIC QUIZ"):
            mode = None; cur = None; continue
        bare = re.match(r"^(\d{1,2})\.$", t)  # number alone, letter on the next line
        if bare and i + 1 < len(lines):
            nxt = re.match(r"^([ABC])\b", lines[i + 1][4])
            if nxt:
                keys[cur].setdefault(int(bare.group(1)), nxt.group(1))
                continue
        km = KEYQ.match(t)
        if km:
            keys[cur].setdefault(int(km.group(1)), km.group(2))

os.makedirs(out_dir, exist_ok=True)
report = []
for r in range(r_first, r_last + 1):
    out = []
    for qid in sorted((q for q in quizzes if int(q.split(".")[0]) == r), key=lambda s: int(s.split(".")[1].split(",")[0])):
        for q in quizzes[qid]:
            letter = keys.get(qid, {}).get(q["n"])
            boxes = []
            for pi, y0, y1 in q["boxes"]:
                h = doc[pi].rect.height
                boxes.append({"page": pi + 1, "y0": round(max(0, y0 - 4) / h, 4), "y1": round(min(h, y1 + 4) / h, 4)})
            out.append({
                "id": f"{prefix}-R{r}-Q{qid}-{q['n']}",
                "node": f"R{r}",
                "unit": f"Reading {r}: {titles.get(r, '')}".strip(),
                "type": "mcq",
                "marks": 1,
                "difficulty": "medium",
                "question": f"Reading {r} · Module Quiz {qid} · Question {q['n']}",
                "options": ["A)", "B)", "C)"],
                "answer": letter,
                "pdf": {"book": book_id, "boxes": boxes, "keyPage": key_pages.get(qid, -1) + 1},
            })
            if not letter:
                report.append(f"NO KEY  {qid} #{q['n']}")
        nk = len(keys.get(qid, {})); nq = len(quizzes[qid])
        report.append(f"quiz {qid}: {nq} questions, {nk} key letters" + ("" if nk == nq else "   <-- MISMATCH"))
    slug = re.sub(r"[^a-z0-9]+", "-", titles.get(r, "reading").lower()).strip("-")
    path = os.path.join(out_dir, f"reading-{r}-{slug}.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
    report.append(f"WROTE {os.path.basename(path)}  {len(out)} questions, {sum(1 for q in out if q['answer'])} keyed")
print("\n".join(report))
