// Local retrieval with opt-in Gemini generation.
const browserApi = (() => {
  let docs = [],
    pdfs = new Map(),
    current = "demo",
    vectors,
    encoderPromise,
    dbPromise;
  const ignore = new Set(
    "a an the and or of i my your are am is for to how when what which on with it this can do does must may should there in at from that they their them where who why would could please".split(
      " ",
    ),
  );
  const tokens = (t) =>
    (t.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [])
      .filter((w) => !ignore.has(w))
      .map((w) => (w.length > 4 ? w.replace(/s$/, "") : w));
  const counts = (t) => {
    const c = new Map();
    for (const w of tokens(t)) c.set(w, (c.get(w) || 0) + 1);
    return c;
  };
  const sentences = (t) => t.split(/(?<=[.!?])\s+/).filter(Boolean);
  const dot = (a, b) => a.reduce((v, x, i) => v + x * b[i], 0);
  const elapsed = (t) => Number((performance.now() - t).toFixed(2));
  function store(key, value) {
    if (!dbPromise)
      dbPromise = new Promise((ok, no) => {
        const req = indexedDB.open("contextiq-pages-v1", 1);
        req.onupgradeneeded = () => req.result.createObjectStore("data");
        req.onsuccess = () => ok(req.result);
        req.onerror = () => no(req.error);
      });
    return dbPromise.then(
      (db) =>
        new Promise((ok, no) => {
          let tx = db.transaction(
              "data",
              value === undefined ? "readonly" : "readwrite",
            ),
            s = tx.objectStore("data");
          let r =
            value === null
              ? s.delete(key)
              : value === undefined
                ? s.get(key)
                : s.put(value, key);
          tx.oncomplete = () => ok(r.result);
          tx.onabort = () => no(Error("Browser storage unavailable or full."));
        }),
    );
  }
  const saved = async () => (await store("saved").catch(() => [])) || [];
  const history = async () =>
    (await store("history:" + current).catch(() => [])) || [];
  async function parse(files, size, overlap) {
    if (
      !files?.length ||
      new Set(files.map((x) => x.name)).size !== files.length
    )
      throw Error("Select files with distinct names.");
    if (!(size >= 60 && size <= 240 && overlap >= 0 && overlap < size))
      throw Error("Check passage size and overlap.");
    const rows = [],
      opened = new Map();
    for (const { name, data } of files) {
      const bytes = Uint8Array.from(atob(data), (s) => s.charCodeAt(0));
      const start = rows.length;
      function add(page, text) {
        const words = text.trim().split(/\s+/);
        if (!text.trim()) return;
        for (let i = 0; i < words.length; i += size - overlap) {
          rows.push([name, page, words.slice(i, i + size).join(" ")]);
          if (rows.length > 2000)
            throw Error("Use fewer than 2,000 passages per library.");
          if (i + size >= words.length) break;
        }
      }
      if (/\.pdf$/i.test(name)) {
        const pdf = await import("./pdf.min.mjs");
        pdf.GlobalWorkerOptions.workerSrc = new URL(
          "./pdf.worker.min.mjs",
          location.href,
        ).href;
        let file = await pdf.getDocument({
          data: bytes,
          isEvalSupported: false,
          useSystemFonts: true,
        }).promise;
        if (file.numPages > 350)
          throw Error("Please use PDFs under 351 pages.");
        opened.set(name, file);
        for (let i = 1; i <= file.numPages; i++) {
          const p = await file.getPage(i);
          add(i, (await p.getTextContent()).items.map((i) => i.str).join(" "));
        }
      } else if (/\.(txt|md)$/i.test(name))
        add(1, new TextDecoder("utf-8", { fatal: true }).decode(bytes));
      else throw Error("Use PDF, TXT or Markdown.");
      if (rows.length === start)
        throw Error("No searchable text in " + name + ". Scans require OCR.");
    }
    return { rows, opened };
  }
  async function view(row, n) {
    let file = pdfs.get(row[0]);
    const p = await file.getPage(n),
      base = p.getViewport({ scale: 1 });
    const v = p.getViewport({
      scale: Math.min(2, 1800 / Math.max(base.width, base.height)),
    });
    const cv = document.createElement("canvas");
    cv.width = v.width;
    cv.height = v.height;
    const ctx = cv.getContext("2d");
    await p.render({ canvasContext: ctx, viewport: v }).promise;
    const text = await p.getTextContent();
    let found = false;
    ctx.fillStyle = "rgba(255,195,0,.33)";
    const parts = text.items.filter((i) => i.str?.trim()),
      flat = parts.map((i) => i.str.trim().replace(/\s+/g, " ")).join(" ");
    const pos = flat.indexOf(row[2].trim());
    let offset = 0;
    for (const item of parts) {
      const end = offset + item.str.trim().replace(/\s+/g, " ").length;
      if (
        n === row[1] &&
        pos >= 0 &&
        end > pos &&
        offset < pos + row[2].length
      ) {
        const [x, y] = v.convertToViewportPoint(
          item.transform[4],
          item.transform[5],
        );
        ctx.fillRect(
          x,
          y - item.height * v.scale,
          item.width * v.scale,
          item.height * v.scale * 1.2,
        );
        found = true;
      }
      offset = end + 1;
    }
    return { image: cv.toDataURL().split(",")[1], found, total: file.numPages };
  }
  function graph() {
    const names = [...new Set(docs.map((d) => d[0]))].slice(0, 24);
    return Object.fromEntries(
      names.map((n) => [
        n,
        [
          ...counts(
            docs
              .filter((d) => d[0] === n)
              .map((d) => d[2])
              .join(" "),
          ),
        ]
          .filter(([w]) => w.length > 3)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 5)
          .map((x) => x[0]),
      ]),
    );
  }
  function scan(rows, q = "") {
    const entries = rows
      .flatMap(([n, p, t], i) => sentences(t).map((s) => [i, n, p, s]))
      .slice(0, 350);
    const terms = entries.map(
      (r) =>
        new Set(
          tokens(r[3]).filter(
            (w) => !/^(not|no|never|cannot|prohibited|\d+)$/.test(w),
          ),
        ),
    );
    let pairs = 0,
      items = [];
    const negative = (s) =>
      /\b(not|no|never|cannot|prohibited|forbidden)\b|n['’]t\b/i.test(s);
    const nums = (s) => (s.match(/\d+(?:\.\d+)?/g) || []).join(",");
    for (let i = 0; i < entries.length; i++)
      for (let j = 0; j < i; j++) {
        const a = entries[i],
          b = entries[j];
        if (a[1] === b[1]) continue;
        const common = [...terms[i]].filter((x) => terms[j].has(x));
        if (
          common.length < 2 ||
          (q &&
            tokens(q).filter((x) => common.includes(x)).length <
              Math.max(1, Math.ceil(tokens(q).length / 2)))
        )
          continue;
        const score = common.length / Math.min(terms[i].size, terms[j].size);
        if (score < 0.65) continue;
        pairs++;
        if (
          negative(a[3]) !== negative(b[3]) ||
          (nums(a[3]) && nums(b[3]) && nums(a[3]) !== nums(b[3]))
        )
          items.push({ a, b, score });
      }
    return {
      scanned: entries.length,
      pairs,
      items: items.sort((a, b) => b.score - a.score).slice(0, 12),
    };
  }
  function rank(q, method, k) {
    let start = performance.now();
    const indexed = docs.map(([name, , text]) => counts(name + " " + text)),
      query = counts(q),
      df = new Map(),
      length = indexed.map((m) => [...m.values()].reduce((a, b) => a + b, 0));
    for (const m of indexed)
      for (const w of m.keys()) df.set(w, (df.get(w) || 0) + 1);
    const avg = length.reduce((a, b) => a + b, 0) / docs.length || 1;
    const idf = (w) => Math.log((docs.length + 1) / (df.get(w) || 1)) + 1;
    const mag = (m) => Math.hypot(...[...m].map(([w, n]) => n * idf(w))) || 1;
    const qm = mag(query);
    let hits = docs
      .map((row, i) => {
        const m = indexed[i];
        let bm = 0,
          cos = 0;
        for (const [w, n] of query) {
          const f = m.get(w) || 0;
          if (!f) continue;
          bm +=
            (Math.log((docs.length + 1) / df.get(w)) * 2.5 * f) /
            (f + 1.5 * (0.25 + (0.75 * length[i]) / avg));
          cos += n * f * idf(w) ** 2;
        }
        return [row, cos / (qm * mag(m)), bm, 0, null];
      })
      .filter((h) => h[2] > 0);
    for (const col of [1, 2])
      hits
        .sort((a, b) => b[col] - a[col])
        .forEach((h, i) => (h[3] += 1 / (61 + i)));
    const idx = { "BM25+": 2, "TF-IDF": 1, Hybrid: 3 }[method];
    // Repeated digits in worked examples should not outrank explanatory prose.
    const definition = /^\s*(?:what (?:is|are)|define|explain|describe|meaning of)\b/i.test(q);
    const terms = [...query.keys()].filter(w => /\p{L}/u.test(w) &&
      !["define", "explain", "describe", "meaning"].includes(w));
    if (definition && terms.length) {
      const peak = hits.reduce((max,h) => Math.max(max,h[idx]),0) || 1;
      const score = new Map();
      for (const h of hits) {
        const text = h[0][2];
        const words = tokens(text);
        const body = new Set(words);
        const coverage = terms.filter(w => body.has(w)).length / terms.length;
        const prose = words.filter(w => /\p{L}{3}/u.test(w)).length;
        const density = Math.min(1, prose / Math.max(10, words.length * 0.55));
        const cue = /\b(?:definition|defined as|refers to|what is|goal|objective|either|means|consists of|such that)\b/i.test(text);
        score.set(h, h[idx] / peak * 0.45 + coverage * density * (cue ? 1.4 : 1));
      }
      hits.sort((a,b) => score.get(b) - score.get(a));
    } else hits.sort((a, b) => b[idx] - a[idx]);
    return { hits: hits.slice(0, k), ms: elapsed(start), method,
      why: definition && terms.length ? method + " · Prioritized explanatory passages over numeric tables." : undefined };
  }

  async function semantic(q, mode, priority, k) {
    if (docs.length > 100)
      throw Error("Use Hybrid for libraries over 100 passages.");
    $("toast").textContent = "Loading MiniLM and encoding passages locally…";
    const started = performance.now();
    if (!encoderPromise)
      encoderPromise = new Worker("./embeddings.js?v=3", { type: "module" });
    const worker = encoderPromise;
    const embed = (text) =>
      new Promise((resolve, reject) => {
        const fail = () => {
          worker.terminate();
          clearTimeout(timer);
          reject(Error("Embedding unavailable"));
        };
        const timer = setTimeout(fail, 60000);
        worker.onerror = fail;
        worker.onmessage = ({ data }) => {
          if (!data) return fail();
          clearTimeout(timer);
          resolve(data);
        };
        worker.postMessage(text);
      });
    const [v] = await embed([q]);
    let method = "MiniLM",
      why = "Cosine similarity over MiniLM sentence embeddings.";
    if (mode === "Learned") {
      const w = await (await fetch("./router.json")).json(),
        words = q.split(/\s+/);
      const input = v.concat(
        [
          Math.min(1, words.length / 25),
          new Set(words).size / words.length,
          /\d/.test(q),
          /\b[A-Z]{2,}\b/.test(q),
          /\b(no|not|never|without)\b/i.test(q),
          /[-/]/.test(q),
          Math.min(q.length / 180, 1),
        ].map((n) => 0.35 * n),
      );
      const values = w.mean.map(
        (mean, j) =>
          mean +
          input.reduce((s, x, i) => s + (x - w.center[i]) * w.coef[i][j], 0) -
          ({ Fast: 0.15, Balanced: 0.025, Thorough: 0 }[priority] || 0) *
            Math.log1p(w.cost[j] / 25),
      );
      const selected = values.indexOf(Math.max(...values));
      method = ["BM25+", "MiniLM", "Hybrid", "Hybrid"][selected];
      why =
        "Learned routing · " +
        priority +
        ". Browser equivalents use exact cosine search and rank fusion. No cross-encoder.";
      if (selected === 0 && rank(q, method, k).hits.length)
        return { ...rank(q, method, k), why, ms: elapsed(started) };
      if (selected === 0) method = "MiniLM";
    }
    if (!vectors) {
      const tmp = [];
      for (let i = 0; i < docs.length; i += 5)
        tmp.push(...(await embed(docs.slice(i, i + 5).map((r) => r[2]))));
      vectors = tmp;
    }
    const hits = docs
      .map((r, i) => [r, dot(v, vectors[i]), 0, 0, null])
      .sort((a, b) => b[1] - a[1]);
    if (method === "Hybrid") {
      const lexical = rank(q, "BM25+", docs.length).hits;
      hits.forEach((h, i) => {
        let j = lexical.findIndex((x) => x[0] === h[0]);
        h[2] = lexical[j]?.[2] || 0;
        h[3] = 1 / (61 + i) + (j < 0 ? 0 : 1 / (61 + j));
      });
      hits.sort((a, b) => b[3] - a[3]);
    }
    return { method, hits: hits.slice(0, k), ms: elapsed(started), why };
  }
  return async function request(op, b) {
    if (op === "page") return view(b.row, b.page);
    if (op === "graph") return graph();
    if (op === "scan") return scan(docs, b.q);
    if (op === "preview")
      return docs.filter((d) => d[0] === b.name).slice(0, 40);
    if (op === "clear") {
      await store("history:" + current, null);
      return [];
    }
    if (op === "compare")
      return ["BM25+", "TF-IDF", "Hybrid"].map((method) => {
        const { hits, ms } = rank(b.q, method, 5);
        return { method, ms, rows: hits.map((h) => h[0]) };
      });
    if (op === "ask") {
      const q = b.q.trim(),
        search =
          b.last && /\b(it|this|them|that|they|its|those)\b/i.test(q)
            ? b.last.q + " " + q
            : q;
      let result;
      if (["MiniLM", "Learned"].includes(b.method)) {
        try {
          result = await semantic(search, b.method, b.priority, +b.k);
        } catch (e) {
          encoderPromise = null;
          result = {
            ...rank(search, "Hybrid", +b.k),
            why: "MiniLM unavailable. Using browser keyword fusion instead.",
          };
        }
      } else result = rank(search, b.method, +b.k);
      const { hits, method, ms } = result,
        flags = scan(
          hits.map((h) => h[0]),
          q,
        ).items;
      let best = "",
        top = 0;
      const match = (t) =>
        tokens(q).filter((x) => tokens(t).includes(x)).length;
      hits.forEach(([r, cos], i) => {
        sentences(r[2]).forEach((s, j) => {
          const score =
            (match(s) +
              0.24 * match(r[0]) +
              (cos > 0.35 && method === "MiniLM" ? 0.1 : 0)) /
            (1 + i * 0.09 + j * 0.015);
          if (score > top) {
            top = score;
            best = "“" + s + "” [" + (i + 1) + "]";
          }
        });
      });
      let turn = {
        q,
        search,
        hits,
        method,
        ms,
        flags,
        tag: "Browser · source excerpts",
        why:
          result.why ||
          "Browser search · " +
            (method === "Hybrid"
              ? "Fusion of BM25+ and TF-IDF rankings."
              : method + " keyword ranking."),
        answer: flags.length
          ? "These passages may disagree. Check both originals."
          : best || "No matching evidence found. Try more specific terms.",
      };
      if (b.mode === "Gemini") await gemini.answer(turn, b.session);
      if (b.remember)
        await store(
          "history:" + current,
          [...(await history()), turn].slice(-50),
        );
      return turn;
    }
    if (op === "remove") {
      await store(
        "saved",
        (await saved()).filter((x) => x[0] !== b.id),
      );
      await store("data:" + b.id, null);
      await store("history:" + b.id, null);
    } else {
      if (op === "info" || op === "demo") {
        docs = Object.entries(samples.docs).map(([n, t]) => [n, 1, t]);
        current = "demo";
        pdfs = new Map();
      } else {
        if (op === "load") b = await store("data:" + b.id);
        if (op === "example") {
          const files = await Promise.all(
            samples.pdf.map(async (name) => ({
              name,
              data: await read(
                await (await fetch("./" + encodeURIComponent(name))).blob(),
              ).then((x) => x.data),
            })),
          );
          b = { files, size: 125, overlap: 25 };
        }
        const { rows, opened } = await parse(b.files, +b.size, +b.overlap);
        const id = Array.from(
          new Uint8Array(
            await crypto.subtle.digest(
              "SHA-256",
              new TextEncoder().encode(JSON.stringify(rows)),
            ),
          ),
        )
          .map((n) => n.toString(16).padStart(2, "0"))
          .join("");
        if (b.save && op === "upload") {
          await store("data:" + id, b);
          await store("saved", [
            [
              id,
              b.files
                .map((f) => f.name)
                .join(" + ")
                .slice(0, 60),
            ],
            ...(await saved()).filter((x) => x[0] !== id),
          ]);
        }
        current = id;
        docs = rows;
        pdfs = opened;
      }
      vectors = null;
    }
    const sizes = new Map();
    docs.forEach(([n]) => sizes.set(n, (sizes.get(n) || 0) + 1));
    return {
      demo: current === "demo",
      pdf: [...pdfs.keys()],
      files: [...sizes],
      history: await history(),
      saved: await saved(),
      stats: samples.stats,
    };
  };
})();
