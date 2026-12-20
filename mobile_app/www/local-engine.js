/* SkillProof Standalone On-Device Engine (100% Local — Zero Laptop / Zero Server)
 * Ports core FastAPI backend (engine.py, credentials.py, fairness_audit.py,
 * portal_routes.py, ai_assistant.py) into pure browser JS backed by local-data.json
 * and persistent localStorage. Works in Airplane Mode anywhere on Android.
 */

(function () {
  "use strict";

  const DB_KEY = "skillproof_local_db_v1";
  const HMAC_SECRET = "skillproof-demo-local-hmac-key-cb26-060";
  const BLIND_OMITTED_FIELDS = [
    "college_name", "college_tier", "marks_percent", "gender", "home_language", "first_name",
  ];
  const PROTECTED_FIELDS = [
    "first_name", "name", "gender", "college_tier", "marks_percent", "home_language",
  ];
  const LEVEL_LABELS = ["None", "Beginner", "Working", "Strong", "Advanced"];
  const LEVEL_DESCRIPTIONS = [
    "No observed evidence yet.",
    "Can follow a guided example with help.",
    "Can complete a normal task alone, with some errors.",
    "Can handle new variations, explain choices, and fix own mistakes.",
    "Can design, teach others, and handle hard cases.",
  ];
  const APPLICATION_STATUSES = [
    "Applied", "Under review", "Shortlisted", "Interview stage", "Selected", "Not selected",
  ];

  const MCQ_DISTRACTORS = {
    I026: ["UNIQUE", "GROUP BY", "FILTER"],
    I027: ["WHERE", "ORDER BY", "DISTINCT"],
    I028: ["foreign key", "index", "default value"],
    I029: ["git add", "git push", "git status"],
    I030: ["git fork", "git pull", "git init"],
    I031: ["HTTP", "FTP", "SMTP"],
    I032: ["stores website passwords", "compiles source code", "manages Excel formulas"],
    I033: ["SUMIF", "CONCATENATE", "ROUND"],
    I034: ["relative reference", "hidden cell", "formula error"],
    I035: ["mean", "mode", "range"],
    I036: ["median", "duplicate", "label"],
    I037: ["img", "p", "div"],
    I038: ["Java Standard Output Network", "Joined System Object Node", "Java Source Order Name"],
    I039: ["load testing", "acceptance testing", "regression testing"],
    I040: ["cd", "mkdir", "rm"],
  };

  const MCQ_TRANSLATIONS = {
    I026: { hi: "कौन-सा SQL कीवर्ड परिणाम से डुप्लिकेट पंक्तियाँ हटाता है?", kn: "ಫಲಿತಾಂಶಗಳಿಂದ ನಕಲಿ ಸಾಲುಗಳನ್ನು ತೆಗೆದುಹಾಕುವ SQL ಕೀವರ್ಡ್ ಯಾವುದು?" },
    I027: { hi: "GROUP BY के बाद पंक्तियों को कौन-सा क्लॉज़ फ़िल्टर करता है?", kn: "ಗುಂಪು ಮಾಡಿದ ನಂತರ ಸಾಲುಗಳನ್ನು ಫಿಲ್ಟರ್ ಮಾಡುವ SQL ಕ್ಲಾಸ್ ಯಾವುದು?" },
    I028: { hi: "तालिका का वह कॉलम जो प्रत्येक पंक्ति की विशिष्ट पहचान करता है?", kn: "ಪ್ರತಿ ಸಾಲನ್ನು ಅನನ್ಯವಾಗಿ ಗುರುತಿಸುವ ಟೇಬಲ್‌ನ ಕಾಲಮ್ ಅನ್ನು ಏನೆಂದು ಕರೆಯುತ್ತಾರೆ?" },
    I029: { hi: "कौन-सी git कमांड staged बदलावों को इतिहास में सेव करती है?", kn: "Staged ಬದಲಾವಣೆಗಳನ್ನು ಇತಿಹಾಸಕ್ಕೆ ಉಳಿಸುವ git ಕಮಾಂಡ್ ಯಾವುದು?" },
    I030: { hi: "कौन-सी कमांड रिमोट रिपॉजिटरी को आपके कंप्यूटर पर कॉपी करती है?", kn: "ರಿಮೋಟ್ ರೆಪೊಸಿಟರಿಯನ್ನು ನಿಮ್ಮ ಕಂಪ್ಯೂಟರ್‌ಗೆ ಕಾಪಿ ಮಾಡುವ ಕಮಾಂಡ್ ಯಾವುದು?" },
    I031: { hi: "कौन-सा प्रोटोकॉल वेबसाइट नाम को IP पते में बदलता है?", kn: "ವೆಬ್‌ಸೈಟ್ ಹೆಸರನ್ನು IP ವಿಳಾಸವಾಗಿ ಬದಲಾಯಿಸುವ ಪ್ರೋಟೋಕಾಲ್ ಯಾವುದು?" },
    I032: { hi: "राउटर मुख्य रूप से क्या करता है?", kn: "ರೌಟರ್ ಮುಖ್ಯವಾಗಿ ಏನು ಮಾಡುತ್ತದೆ?" },
    I033: { hi: "कौन-सा Excel फ़ंक्शन पहले कॉलम में मान ढूँढता है?", kn: "ರೇಂಜ್‌ನ ಮೊದಲ ಕಾಲಮ್‌ನಲ್ಲಿ ಮೌಲ್ಯವನ್ನು ಹುಡುಕುವ Excel ಫಂಕ್ಷನ್ ಯಾವುದು?" },
    I034: { hi: "Excel में रेफ़रेंस $A$1 का क्या अर्थ है?", kn: "Excel ನಲ್ಲಿ $A$1 ರೆಫರೆನ್ಸ್ ಅರ್ಥವೇನು?" },
    I035: { hi: "सॉर्ट की गई सूची का बीच वाला मान क्या कहलाता है?", kn: "ವಿಂಗಡಿಸಿದ ಪಟ್ಟಿಯ ಮಧ್ಯದ ಮೌಲ್ಯವನ್ನು ಏನೆಂದು ಕರೆಯುತ್ತಾರೆ?" },
    I036: { hi: "बाकी मानों से बहुत दूर स्थित मान को क्या कहते हैं?", kn: "ಇತರ ಮೌಲ್ಯಗಳಿಂದ ಬಹಳ ದೂರವಿರುವ ಮೌಲ್ಯವನ್ನು ಏನೆಂದು ಕರೆಯುತ್ತಾರೆ?" },
    I037: { hi: "कौन-सा HTML टैग लिंक बनाता है?", kn: "ಲಿಂಕ್ ರಚಿಸುವ HTML ಟ್ಯಾಗ್ ಯಾವುದು?" },
    I038: { hi: "JSON का पूरा नाम क्या है?", kn: "JSON ನ ಪೂರ್ಣರೂಪವೇನು?" },
    I039: { hi: "कोड के एक छोटे हिस्से की अलग से जाँच करना क्या कहलाता है?", kn: "ಕೋಡ್‌ನ ಒಂದು ಸಣ್ಣ ಭಾಗವನ್ನು ಪ್ರತ್ಯೇಕವಾಗಿ ಪರೀಕ್ಷಿಸುವುದನ್ನು ಏನೆಂದು ಕರೆಯುತ್ತಾರೆ?" },
    I040: { hi: "कौन-सी Linux कमांड फ़ोಲ್ಡರ್ में मौजूद फ़ाइलें दिखाती है?", kn: "ಫೋಲ್ಡರ್‌ನಲ್ಲಿರುವ ಫೈಲ್‌ಗಳನ್ನು ತೋರಿಸುವ Linux ಕಮಾಂಡ್ ಯಾವುದು?" },
  };
  // Fix accidental Kannada char in I040 Hindi string
  MCQ_TRANSLATIONS.I040.hi = "कौन-सी Linux कमांड फ़ोल्डर में मौजूद फ़ाइलें दिखाती है?";

  const PROMPT_TRANSLATIONS = {
    P1: {
      en: "Explain to a shop owner what a database index is, in your own words.",
      hi: "किसी दुकानदार को अपने शब्दों में समझाइए कि डेटाबेस इंडेक्स क्या होता है।",
      kn: "ಡೇಟಾಬೇಸ್ ಇಂಡೆಕ್ಸ್ ಎಂದರೇನು ಎಂಬುದನ್ನು ಒಬ್ಬ ಅಂಗಡಿಯವರಿಗೆ ನಿಮ್ಮದೇ ಮಾತುಗಳಲ್ಲಿ ವಿವರಿಸಿ.",
    },
    P2: {
      en: "Case: A small online shop's sales dropped 20% last month. What would you check first, and why?",
      hi: "केस: एक छोटी ऑनलाइन दुकान की बिक्री पिछले महीने 20% गिर गई। आप सबसे पहले क्या जाँचेंगे और क्यों?",
      kn: "ಕೇಸ್: ಒಂದು ಸಣ್ಣ ಆನ್‌ಲೈನ್ ಅಂಗಡಿಯ ಮಾರಾಟ ಕಳೆದ ತಿಂಗಳು 20% ಕಡಿಮೆಯಾಗಿದೆ. ನೀವು ಮೊದಲು ಏನನ್ನು ಪರಿಶೀಲಿಸುತ್ತೀರಿ, ಮತ್ತು ಏಕೆ?",
    },
    P3: {
      en: "Describe one project you built. What was YOUR part, and what went wrong?",
      hi: "अपने बनाए किसी एक प्रोजेक्ट के बारे में बताइए। उसमें आपका हिस्सा क्या था और क्या गड़बड़ हुई थी?",
      kn: "ನೀವು ನಿರ್ಮಿಸಿದ ಒಂದು ಪ್ರಾಜೆಕ್ಟ್ ಬಗ್ಗೆ ವಿವರಿಸಿ. ಅದರಲ್ಲಿ ನಿಮ್ಮ ಭಾಗ ಯಾವುದು ಮತ್ತು ಏನು ತಪ್ಪಾಯಿತು?",
    },
  };

  const PROMPT_SKILL_MAP = { P1: ["S05", "S17"], P2: ["S32", "S11", "S16"], P3: ["S07", "S17"] };

  const ARTEFACT_SKILL_EVIDENCE = [
    ["3-page website", { S03: 2, S29: 1 }],
    ["quiz game in javascript", { S02: 2, S29: 1 }],
    ["expense tracker in excel", { S10: 2, S13: 1 }],
    ["20 bug reports", { S09: 2, S30: 2, S31: 2, S16: 1 }],
    ["student-marks database", { S05: 2 }],
    ["python script", { S01: 1, S32: 1 }],
    ["rainfall data", { S13: 2, S11: 1 }],
    ["notices and reports", { S16: 2 }],
    ["mobile shop answering customers", { S24: 2, S17: 1 }],
    ["printer and network issues", { S20: 1, S23: 2 }],
  ];

  const MISSING_RESOURCE_GUIDANCE = {
    S02: { title: "Offline Practice Milestone: Vanilla JS DOM & Functions", type: "self-practice (generated)", minutes: 90, data_use: "low", note: "No mock-kit resource ID covers S02 yet. Build a 2-button tip calculator or quiz in a single offline HTML file." },
    S26: { title: "Offline Practice Milestone: Requirement Interview Notes", type: "self-practice (generated)", minutes: 60, data_use: "low", note: "No mock-kit resource ID covers S26 yet. Write 10 clarifying questions + 1-page scope note for a local shop order app." },
    S28: { title: "Offline Practice Milestone: Local REST API Mini-Service", type: "self-practice (generated)", minutes: 120, data_use: "low", note: "No mock-kit resource ID covers S28 yet. After S01, S05, and S08, build a 3-endpoint CRUD API using local SQLite." },
  };

  // =========================================================================
  // Pure-JS SHA-256 & HMAC-SHA256 (works on http:// WebView without crypto.subtle)
  // =========================================================================
  function utf8Bytes(str) {
    if (typeof TextEncoder !== "undefined") {
      return new TextEncoder().encode(str);
    }
    const out = [];
    for (let i = 0; i < str.length; i++) {
      let c = str.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      else if (c >= 0xd800 && c < 0xdc00) {
        c = 0x10000 + (((c & 0x3ff) << 10) | (str.charCodeAt(++i) & 0x3ff));
        out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 0x3f), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
      } else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
    return new Uint8Array(out);
  }

  const SHA256_K = new Uint32Array([
    0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
    0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
    0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
    0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
    0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2,
  ]);

  function sha256Bytes(data) {
    const bytes = data instanceof Uint8Array ? data : utf8Bytes(String(data));
    const l = bytes.length;
    const bitLenHi = Math.floor((l * 8) / 0x100000000);
    const bitLenLo = (l * 8) >>> 0;
    const paddedLen = Math.ceil((l + 9) / 64) * 64;
    const padded = new Uint8Array(paddedLen);
    padded.set(bytes);
    padded[l] = 0x80;
    const dv = new DataView(padded.buffer);
    dv.setUint32(paddedLen - 8, bitLenHi, false);
    dv.setUint32(paddedLen - 4, bitLenLo, false);

    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    const w = new Uint32Array(64);
    const ror = (v, n) => (v >>> n) | (v << (32 - n));

    for (let off = 0; off < paddedLen; off += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4, false);
      for (let i = 16; i < 64; i++) {
        const s0 = ror(w[i - 15], 7) ^ ror(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = ror(w[i - 2], 17) ^ ror(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let i = 0; i < 64; i++) {
        const S1 = ror(e, 6) ^ ror(e, 11) ^ ror(e, 25);
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
        const S0 = ror(a, 2) ^ ror(a, 13) ^ ror(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + temp1) >>> 0;
        d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
      }
      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
    }

    const out = new Uint8Array(32);
    const odv = new DataView(out.buffer);
    [h0, h1, h2, h3, h4, h5, h6, h7].forEach((val, idx) => odv.setUint32(idx * 4, val, false));
    return out;
  }

  function bytesToHex(bytes) {
    let s = "";
    for (let i = 0; i < bytes.length; i++) s += bytes[i].toString(16).padStart(2, "0");
    return s;
  }

  function hmacSha256Hex(keyStr, messageStr) {
    let key = utf8Bytes(keyStr);
    if (key.length > 64) key = sha256Bytes(key);
    const kPad = new Uint8Array(64);
    kPad.set(key);
    const ipad = new Uint8Array(64);
    const opad = new Uint8Array(64);
    for (let i = 0; i < 64; i++) {
      ipad[i] = kPad[i] ^ 0x36;
      opad[i] = kPad[i] ^ 0x5c;
    }
    const msg = utf8Bytes(messageStr);
    const inner = new Uint8Array(64 + msg.length);
    inner.set(ipad); inner.set(msg, 64);
    const innerHash = sha256Bytes(inner);
    const outer = new Uint8Array(64 + 32);
    outer.set(opad); outer.set(innerHash, 64);
    return bytesToHex(sha256Bytes(outer));
  }

  function hashPassword(password, salt) {
    let acc = `${salt}:${password}`;
    for (let i = 0; i < 32; i++) acc = bytesToHex(sha256Bytes(`${salt}:${acc}:${password}`));
    return `${salt}$${acc}`;
  }

  function verifyPassword(password, stored) {
    const idx = String(stored || "").indexOf("$");
    if (idx < 0) return false;
    const salt = stored.slice(0, idx);
    return constantTimeEq(hashPassword(password, salt), stored);
  }

  function constantTimeEq(a, b) {
    if (a.length !== b.length) return false;
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return diff === 0;
  }

  function canonicalJson(val) {
    if (val === null || typeof val !== "object") return JSON.stringify(val);
    if (Array.isArray(val)) return "[" + val.map(canonicalJson).join(",") + "]";
    const keys = Object.keys(val).sort();
    return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalJson(val[k])).join(",") + "}";
  }

  function randHex(len) {
    const chars = "0123456789abcdef";
    let out = "";
    if (typeof crypto !== "undefined" && crypto.getRandomValues) {
      const arr = new Uint8Array(len);
      crypto.getRandomValues(arr);
      for (let i = 0; i < len; i++) out += chars[arr[i] & 15];
      return out;
    }
    for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * 16)];
    return out;
  }

  function stableSortKey(str) {
    // Deterministic pseudo-random key (matches varied option shuffle across items)
    return bytesToHex(sha256Bytes(str)).slice(0, 16);
  }

  function utcNowIso() {
    return new Date().toISOString().replace(/\.\d{3}Z$/, "+00:00");
  }

  function mean(arr) {
    return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
  }

  function variance(arr) {
    if (!arr.length) return 0;
    const m = mean(arr);
    return mean(arr.map((x) => (x - m) * (x - m)));
  }

  function roundTo(val, digits) {
    const p = Math.pow(10, digits);
    return Math.round(val * p) / p;
  }

  // =========================================================================
  // Dataset Loading & Indexing
  // =========================================================================
  let dsCache = null;
  let dsPromise = null;
  const sessions = new Map();

  function buildIndex(raw) {
    const taxonomyMap = {};
    for (const t of raw.taxonomy) taxonomyMap[t.skill_id] = t;
    const rolesMap = {};
    for (const r of raw.roles) rolesMap[r.role_id] = r;
    const learnersMap = {};
    for (const l of raw.learners) learnersMap[l.learner_id] = l;
    const itemsMap = {};
    for (const it of raw.items) itemsMap[it.item_id] = it;
    const queriesMap = {};
    for (const q of raw.queries) queriesMap[q.query_id] = q;

    return {
      taxonomyList: raw.taxonomy,
      taxonomyMap,
      rolesList: raw.roles,
      rolesMap,
      learnersList: raw.learners,
      learnersMap,
      pastAttemptsCount: raw.past_attempts_count,
      pastByLearner: raw.past_by_learner,
      itemsList: raw.items,
      itemsMap,
      promptsMap: raw.prompts,
      sampleAnswersList: raw.sample_answers,
      resourcesList: raw.resources,
      queriesList: raw.queries,
      queriesMap,
      probeList: raw.probe_pairs,
    };
  }

  async function ensureDataset() {
    if (dsCache) return dsCache;
    if (window.__SKILLPROOF_LOCAL_DATA__) {
      dsCache = buildIndex(window.__SKILLPROOF_LOCAL_DATA__);
      return dsCache;
    }
    if (!dsPromise) {
      dsPromise = fetch("./local-data.json")
        .then((r) => {
          if (!r.ok) throw new Error(`Failed to load bundled data (${r.status})`);
          return r.json();
        })
        .then((raw) => {
          dsCache = buildIndex(raw);
          return dsCache;
        });
    }
    return dsPromise;
  }

  // =========================================================================
  // Math & IRT-Lite Engine (matches engine.py)
  // =========================================================================
  function sigmoid(x) {
    const c = Math.max(-20, Math.min(20, x));
    return 1 / (1 + Math.exp(-c));
  }

  function thetaToLevel(theta) {
    if (theta < -1.15) return 0;
    if (theta < -0.35) return 1;
    if (theta < 0.55) return 2;
    if (theta < 1.45) return 3;
    return 4;
  }

  function fitRaschTheta(attempts) {
    if (!attempts.length) return 0;
    let theta = 0;
    const priorVar = 1.7;
    for (let i = 0; i < 12; i++) {
      let grad = -theta / priorVar;
      let hess = -1 / priorVar;
      for (const [diff, correct] of attempts) {
        const p = sigmoid(theta - diff);
        grad += correct - p;
        hess -= p * (1 - p);
      }
      if (Math.abs(hess) < 1e-6) break;
      const step = grad / hess;
      theta = Math.max(-2.4, Math.min(2.4, theta - step));
      if (Math.abs(step) < 1e-4) break;
    }
    return roundTo(theta, 3);
  }

  // =========================================================================
  // Persistent On-Device Portal Database (localStorage)
  // =========================================================================
  function defaultDeadline(days) {
    const d = new Date(Date.now() + days * 86400000);
    return d.toISOString().slice(0, 10);
  }

  function loadDb(ds) {
    try {
      const raw = localStorage.getItem(DB_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}

    const now = utcNowIso();
    const stuHash = hashPassword("Student@123", "spstu");
    const empHash = hashPassword("Employer@123", "spemp");
    const db = {
      users: {},
      studentProfiles: {},
      employerProfiles: {},
      verifiedSkills: {}, // learner_id -> { skill_id: info }
      assessmentRecords: {}, // learner_id -> [records]
      sessions: {}, // token -> { user_id, role, created_at }
      resets: {}, // email -> { code, expires_at }
      opportunities: {},
      applications: {},
      shortlists: {},
      feedback: [],
      completedMilestones: {}, // user_id -> [keys]
      nextUserSeq: 1,
    };

    for (const l of ds.learnersList) {
      const lid = l.learner_id;
      const uid = `STU-${lid}`;
      const email = `${lid.toLowerCase()}@skillproof.demo`;
      db.users[uid] = { user_id: uid, email, role: "student", password_hash: stuHash, full_name: l.first_name, created_at: now };
      db.studentProfiles[uid] = {
        user_id: uid,
        learner_id: lid,
        college_name: `Mock ${l.college_tier} College`,
        college_tier: l.college_tier,
        degree_branch: "B.E. / B.Sc. (Computer & IT)",
        year_of_study: "Final Year",
        marks_percent: l.marks_percent,
        preferred_language: l.preferred_language,
        device: l.device,
        connectivity: l.connectivity,
        weekly_hours_available: l.weekly_hours_available,
        target_role: l.target_role,
        bio: "",
        github_url: "",
        portfolio_url: "",
        projects: (l.artefacts || []).filter((a) => !a.toLowerCase().includes("no projects")).map((a) => ({ title: a, description: "Mock kit artefact", url: "" })),
        certifications: [],
        achievements: [],
        self_reported_skills: (l.claimed_skills || []).map((sk) => ({ skill_id: sk, self_level: 2, evidence_text: "" })),
        artefacts: l.artefacts || [],
        is_mock_seed: true,
      };
      const base = computeBaselineProfile(ds, lid, db);
      db.verifiedSkills[lid] = {};
      for (const [sk, info] of Object.entries(base.skills)) {
        db.verifiedSkills[lid][sk] = { ...info, updated_at: now };
      }
    }

    const demoEmployers = [
      ["EMP-001", "recruiter@cyberspade.demo", "Ananya Rao", "CyberSpade Tech", "Campus Talent Lead", "https://cyberspade.demo", "Hubballi / Remote"],
      ["EMP-002", "talent@kaveridata.demo", "Prakash Shetty", "Kaveri Data Labs", "Hiring Manager", "https://kaveridata.demo", "Bengaluru / Hybrid"],
    ];
    for (const [uid, email, name, company, desig, site, loc] of demoEmployers) {
      db.users[uid] = { user_id: uid, email, role: "employer", password_hash: empHash, full_name: name, created_at: now };
      db.employerProfiles[uid] = { user_id: uid, company_name: company, designation: desig, company_website: site, location: loc };
    }

    const seedOpps = [
      ["OPP-J01", "EMP-001", "CyberSpade Tech", ds.rolesMap.J01?.title || "Junior Software Developer", "Build backend scripts & APIs with Python and SQL. Skill-first screening, zero college-tier cutoff.", ds.rolesMap.J01?.required_skills || [], "Any live script, mini API, or repo", "Freshers & Tier-2/3 students welcome", 4, 28],
      ["OPP-J02", "EMP-002", "Kaveri Data Labs", ds.rolesMap.J02?.title || "Data Analyst Trainee", "Analyze shop/sales datasets and explain findings clearly in EN / HI / KN.", ds.rolesMap.J02?.required_skills || [], "Excel dashboard or rainfall/sales analysis", "No degree marks cutoff", 3, 21],
      ["OPP-J03", "EMP-001", "CyberSpade Tech", ds.rolesMap.J03?.title || "IT Support Associate", "Resolve laptop, printer, and basic networking tickets calmly for a 100-person team.", ds.rolesMap.J03?.required_skills || [], "Hands-on hardware/network troubleshooting", "Comfortable in English, Hindi, or Kannada", 5, 35],
      ["OPP-J04", "EMP-002", "Kaveri Data Labs", ds.rolesMap.J04?.title || "QA Tester Trainee", "Write reproducible bug reports and edge-case test suites for web/mobile apps.", ds.rolesMap.J04?.required_skills || [], "Bug report sheet or test checklist", "Strong attention to detail", 2, 18],
    ];
    for (const [oid, euid, comp, title, desc, reqs, pref, elig, openings, days] of seedOpps) {
      db.opportunities[oid] = {
        opportunity_id: oid, employer_user_id: euid, company_name: comp, title, description: desc,
        required_skills: reqs, preferred_projects: pref, eligibility: elig, openings,
        deadline: defaultDeadline(days), status: "active", created_at: now,
      };
    }

    const seedApps = [
      ["APP-SEED1", "OPP-J01", "STU-L089", "L089", "Solved Python & SQL tasks with 93% accuracy.", "Shortlisted"],
      ["APP-SEED2", "OPP-J03", "STU-L019", "L019", "Strong Hindi communication & analytical baseline.", "Under review"],
      ["APP-SEED3", "OPP-J01", "STU-L093", "L093", "Interested in backend/support roles; Kannada speaker.", "Applied"],
    ];
    for (const [aid, oid, suid, lid, note, status] of seedApps) {
      db.applications[aid] = {
        application_id: aid, opportunity_id: oid, student_user_id: suid, learner_id: lid,
        cover_note: note, status, applied_at: now, updated_at: now,
      };
    }

    db.shortlists["SHL-SEED1"] = {
      shortlist_id: "SHL-SEED1", employer_user_id: "EMP-001", learner_id: "L089",
      opportunity_id: "OPP-J01", stage: "Shortlisted", notes: "Strong blind task evidence.", created_at: now, updated_at: now,
    };
    db.feedback.push({
      feedback_id: "FDB-SEED1", employer_user_id: "EMP-001", application_id: "APP-SEED1",
      learner_id: "L089", company_name: "CyberSpade Tech", status_context: "Shortlisted",
      rating: 5, message: "Strong task accuracy and clear problem solving. Proceeding to interview stage.", created_at: now,
    });

    saveDb(db);
    return db;
  }

  function saveDb(db) {
    try {
      localStorage.setItem(DB_KEY, JSON.stringify(db));
    } catch (_) {}
  }

  function findUserByEmail(db, email) {
    const clean = String(email || "").trim().toLowerCase();
    return Object.values(db.users).find((u) => u.email.toLowerCase() === clean) || null;
  }

  function findStudentProfileByLearnerId(db, learnerId) {
    return Object.values(db.studentProfiles).find((sp) => sp.learner_id === learnerId) || null;
  }

  function getLearnerAny(ds, db, learnerId) {
    if (ds.learnersMap[learnerId]) return ds.learnersMap[learnerId];
    const sp = findStudentProfileByLearnerId(db, learnerId);
    if (!sp) return null;
    const u = db.users[sp.user_id];
    return {
      learner_id: sp.learner_id,
      first_name: u ? u.full_name : sp.learner_id,
      gender: "Unspecified",
      college_tier: sp.college_tier || "Tier 3",
      marks_percent: sp.marks_percent != null ? sp.marks_percent : 0,
      preferred_language: sp.preferred_language || "English",
      device: sp.device || "phone",
      connectivity: sp.connectivity || "patchy",
      weekly_hours_available: sp.weekly_hours_available || 6,
      target_role: sp.target_role || "J01",
      claimed_skills: (sp.self_reported_skills || []).map((s) => s.skill_id),
      artefacts: sp.artefacts || [],
    };
  }

  function computeBaselineProfile(ds, learnerId, db) {
    const attempts = ds.pastByLearner[learnerId] || [];
    const allPairs = [];
    const bySkill = {};
    const secs = [];
    for (const [itemId, correct, seconds] of attempts) {
      const it = ds.itemsMap[itemId];
      if (!it) continue;
      allPairs.push([it.difficulty, correct]);
      if (!bySkill[it.skill_id]) bySkill[it.skill_id] = [];
      bySkill[it.skill_id].push([it.difficulty, correct]);
      secs.push(seconds);
    }

    const globalTheta = fitRaschTheta(allPairs);
    const skillsProven = {};

    for (const [skId, pairs] of Object.entries(bySkill)) {
      const localTheta = fitRaschTheta(pairs);
      const weight = Math.min(1, pairs.length / 4);
      const blendedTheta = roundTo(weight * localTheta + (1 - weight) * globalTheta, 3);
      const rawAcc = pairs.reduce((s, p) => s + p[1], 0) / pairs.length;
      let level = thetaToLevel(blendedTheta);
      if (rawAcc === 1 && level < 2) level = pairs.length >= 2 ? 2 : Math.max(level, 1);
      if (rawAcc === 0 && pairs.length >= 2) level = Math.min(level, 1);
      skillsProven[skId] = {
        skill_id: skId,
        skill: ds.taxonomyMap[skId]?.skill || skId,
        level,
        level_label: LEVEL_LABELS[level],
        theta: blendedTheta,
        attempts: pairs.length,
        accuracy: roundTo(rawAcc, 2),
        evidence_source: "past_attempts",
      };
    }

    const learner = ds.learnersMap[learnerId] || (db ? getLearnerAny(ds, db, learnerId) : null);
    for (const art of (learner && learner.artefacts) || []) {
      const low = String(art).toLowerCase();
      for (const [phrase, skLevels] of ARTEFACT_SKILL_EVIDENCE) {
        if (low.includes(phrase)) {
          for (const [skId, artLvl] of Object.entries(skLevels)) {
            if (!skillsProven[skId] || skillsProven[skId].level < artLvl) {
              skillsProven[skId] = {
                skill_id: skId,
                skill: ds.taxonomyMap[skId]?.skill || skId,
                level: artLvl,
                level_label: LEVEL_LABELS[artLvl],
                theta: roundTo(-0.5 + 0.65 * artLvl, 3),
                attempts: 0,
                accuracy: null,
                evidence_source: "artefact_preliminary",
                evidence_note: art,
              };
            }
          }
        }
      }
    }

    const growthBaseline = [];
    if (allPairs.length) {
      const chunk = Math.max(1, Math.ceil(allPairs.length / 3));
      const labels = ["Early Attempts", "Mid Practice", "Baseline End"];
      for (let i = 0; i < 3; i++) {
        const subset = allPairs.slice(0, Math.min(allPairs.length, (i + 1) * chunk));
        const subTheta = fitRaschTheta(subset);
        growthBaseline.push({
          stage: labels[i],
          theta: subTheta,
          level: thetaToLevel(subTheta),
          accuracy: roundTo(subset.reduce((s, p) => s + p[1], 0) / subset.length, 2),
        });
      }
    }

    return {
      learner_id: learnerId,
      global_theta: globalTheta,
      global_level: thetaToLevel(globalTheta),
      attempts_count: allPairs.length,
      accuracy: allPairs.length ? roundTo(allPairs.reduce((s, p) => s + p[1], 0) / allPairs.length, 2) : 0,
      avg_seconds: secs.length ? roundTo(mean(secs), 1) : 0,
      skills: skillsProven,
      growth_baseline: growthBaseline,
    };
  }

  function computeCohortHiddenTalent(ds, db) {
    const points = [];
    const byTier = { "Tier 1": [], "Tier 2": [], "Tier 3": [] };
    for (const l of ds.learnersList) {
      const base = computeBaselineProfile(ds, l.learner_id, db);
      const pt = {
        learner_id: l.learner_id,
        college_tier: l.college_tier,
        marks_percent: Number(l.marks_percent),
        preferred_language: l.preferred_language,
        connectivity: l.connectivity,
        device: l.device,
        target_role: l.target_role,
        theta: base.global_theta,
        level: base.global_level,
        accuracy: base.accuracy,
        is_hidden_talent: Number(l.marks_percent) < 65 && base.global_theta > 0,
      };
      points.push(pt);
      (byTier[l.college_tier] || (byTier[l.college_tier] = [])).push(pt);
    }
    const tierSummary = {};
    for (const [tier, rows] of Object.entries(byTier)) {
      if (!rows.length) continue;
      tierSummary[tier] = {
        count: rows.length,
        avg_theta: roundTo(mean(rows.map((r) => r.theta)), 3),
        avg_marks: roundTo(mean(rows.map((r) => r.marks_percent)), 1),
        strong_count: rows.filter((r) => r.level >= 3).length,
      };
    }
    const t1Avg = tierSummary["Tier 1"] ? tierSummary["Tier 1"].avg_theta : 0;
    const t3Rows = byTier["Tier 3"] || [];
    const t3Beating = t3Rows.filter((r) => r.theta > t1Avg).length;
    const spotlights = points
      .filter((r) => r.college_tier === "Tier 3" && r.marks_percent < 65 && (r.preferred_language === "Kannada" || r.preferred_language === "Hindi") && r.connectivity !== "stable")
      .sort((a, b) => b.theta - a.theta || a.marks_percent - b.marks_percent)
      .slice(0, 3);
    return {
      total_learners: points.length,
      hidden_talent_count: points.filter((r) => r.is_hidden_talent).length,
      tier3_total: t3Rows.length,
      tier3_beating_tier1_avg: t3Beating,
      tier1_avg_theta: t1Avg,
      tier_summary: tierSummary,
      spotlights,
      points,
    };
  }

  // =========================================================================
  // Adaptive Quiz & Anti-Cheat (matches engine.py)
  // =========================================================================
  function formatItem(ds, item, language) {
    const lang = language === "hi" || language === "kn" ? language : "en";
    let localizedPrompt = item.prompt;
    if (item.type === "mcq" && lang !== "en") {
      localizedPrompt = (MCQ_TRANSLATIONS[item.item_id] && MCQ_TRANSLATIONS[item.item_id][lang]) || item.prompt;
    } else if (item.type === "predict_output") {
      const header = { en: "Python code: what does it print?", hi: "Python कोड: इसका आउटपुट क्या होगा?", kn: "Python ಕೋಡ್: ಇದರ ಔಟ್‌ಪುಟ್ ಏನಾಗುತ್ತದೆ?" }[lang];
      const idx = item.prompt.indexOf("\n");
      const code = idx >= 0 ? item.prompt.slice(idx + 1) : item.prompt;
      localizedPrompt = `${header}\n${code}`;
    }
    const payload = {
      item_id: item.item_id,
      skill_id: item.skill_id,
      skill: ds.taxonomyMap[item.skill_id]?.skill || item.skill_id,
      type: item.type,
      prompt: localizedPrompt,
      prompt_en: item.prompt,
      difficulty: roundTo(item.difficulty, 2),
    };
    if (item.type === "mcq") {
      const opts = [item.answer_key, ...(MCQ_DISTRACTORS[item.item_id] || ["None of these", "Not applicable", "Depends"])];
      opts.sort((a, b) => stableSortKey(`${item.item_id}:${a}`).localeCompare(stableSortKey(`${item.item_id}:${b}`)));
      payload.options = opts;
    }
    return payload;
  }

  function pickNextItem(ds, ses) {
    const asked = new Set(ses.asked_ids);
    const wantMcq = ses.responses.length % 2 === 1;
    const candidates = ds.itemsList.filter((it) => !asked.has(it.item_id));
    if (!candidates.length) return null;
    const typed = candidates.filter((it) => (it.type === "mcq") === wantMcq);
    const pool = typed.length ? typed : candidates;
    const roleSkills = new Set((ds.rolesMap[ses.target_role]?.required_skills || []).map((r) => r.skill_id));
    pool.sort((a, b) => {
      const score = (it) => {
        const dist = Math.abs(it.difficulty - ses.theta);
        const bonus = roleSkills.has(it.skill_id) ? -0.18 : 0;
        const used = wantMcq && ses.asked_skills.includes(it.skill_id) ? 0.25 : 0;
        return [dist + bonus + used, dist, it.item_id];
      };
      const sa = score(a), sb = score(b);
      return sa[0] - sb[0] || sa[1] - sb[1] || sa[2].localeCompare(sb[2]);
    });
    return pool[0];
  }

  function buildClaimedVsProven(ds, db, learnerId, ses) {
    const learner = getLearnerAny(ds, db, learnerId);
    if (!learner) throw new Error(`Unknown learner_id: ${learnerId}`);
    const base = computeBaselineProfile(ds, learnerId, db);
    const provenMap = {};
    for (const [k, v] of Object.entries(base.skills)) provenMap[k] = { ...v };
    for (const [sk, info] of Object.entries(db.verifiedSkills[learnerId] || {})) {
      if (!provenMap[sk] || info.level >= provenMap[sk].level) provenMap[sk] = { ...info };
    }
    if (ses && ses.learner_id === learnerId) {
      for (const [sk, upd] of Object.entries(ses.skill_updates || {})) provenMap[sk] = { ...upd };
    }
    const claimedSet = new Set(learner.claimed_skills || []);
    const reqMap = {};
    for (const r of ds.rolesMap[learner.target_role]?.required_skills || []) reqMap[r.skill_id] = r.min_level;
    const allIds = Array.from(new Set([...claimedSet, ...Object.keys(provenMap), ...Object.keys(reqMap)])).sort();
    return allIds.map((sk) => {
      const prov = provenMap[sk];
      const provLvl = prov ? Number(prov.level) : 0;
      const claimed = claimedSet.has(sk);
      let status = "Not Yet Assessed";
      if (claimed && provLvl === 0) status = "Unverified Claim";
      else if (claimed && provLvl === 1) status = "Claimed > Proven";
      else if (!claimed && provLvl >= 2) status = "Hidden Strength";
      else if (claimed && provLvl >= 2) status = "Verified Claim";
      else if (provLvl > 0) status = "Observed Evidence";
      return {
        skill_id: sk,
        skill: ds.taxonomyMap[sk]?.skill || sk,
        claimed,
        proven_level: provLvl,
        proven_label: LEVEL_LABELS[provLvl],
        evidence_source: prov ? prov.evidence_source : "none",
        target_min_level: reqMap[sk] ?? null,
        status,
      };
    });
  }

  function evalAntiCheat(ds, db, ses) {
    const signals = [...(ses.anti_cheat_signals || [])];
    if (ses.open_result && ses.open_result.anti_cheat_flags) {
      for (const f of ses.open_result.anti_cheat_flags) {
        if (!signals.some((s) => s.code === f.code && s.detail === f.detail)) signals.push(f);
      }
    }
    const cmp = buildClaimedVsProven(ds, db, ses.learner_id, ses);
    const overclaimed = cmp.filter((r) => r.claimed && ["adaptive_quiz", "past_attempts", "open_answer"].includes(r.evidence_source) && r.proven_level <= 1);
    if (overclaimed.length && !signals.some((s) => s.code === "CLAIMED_VS_PROVEN_GAP")) {
      signals.push({
        code: "CLAIMED_VS_PROVEN_GAP",
        severity: "warning",
        label: "Claimed vs. Proven Gap",
        detail: `Claimed skill(s) scored Beginner/None in observed tasks: ${overclaimed.slice(0, 3).map((r) => r.skill).join(", ")}.`,
      });
    }
    const status = signals.some((s) => s.severity === "critical") ? "FLAGGED" : signals.some((s) => s.severity === "warning") ? "REVIEW" : "VERIFIED";
    return {
      status,
      signals,
      summary: status === "VERIFIED"
        ? "No anomalies detected across response timing, originality, or skill consistency."
        : `${signals.length} integrity signal(s) noted for reviewer context.`,
    };
  }

  function persistVerifiedAndRecord(db, learnerId, record) {
    const now = utcNowIso();
    if (!db.verifiedSkills[learnerId]) db.verifiedSkills[learnerId] = {};
    for (const [sk, upd] of Object.entries(record.skill_updates || {})) {
      const existing = db.verifiedSkills[learnerId][sk];
      if (!existing || upd.level >= existing.level) {
        db.verifiedSkills[learnerId][sk] = { ...upd, updated_at: now };
      }
    }
    if (!db.assessmentRecords[learnerId]) db.assessmentRecords[learnerId] = [];
    db.assessmentRecords[learnerId].unshift({
      record_id: `REC-${randHex(4).toUpperCase()}`,
      kind: record.kind,
      language: record.language,
      prompt_id: record.prompt_id || null,
      theta: record.theta,
      level: record.level,
      level_label: record.level_label,
      correct_count: record.correct_count ?? null,
      total_questions: record.total_questions ?? null,
      anti_cheat_status: record.anti_cheat_status,
      reasons: record.reasons || [],
      skill_updates: Object.values(record.skill_updates || {}),
      created_at: now,
    });
    saveDb(db);
  }

  // =========================================================================
  // Blind Multilingual Open-Answer Scorer (EN / HI / KN — exact parity!)
  // =========================================================================
  function hasAny(text, terms) {
    return terms.some((term) => text.includes(term));
  }

  function detectScriptLang(text) {
    if (/[\u0C80-\u0CFF]/.test(text)) return "kn";
    if (/[\u0900-\u097F]/.test(text)) return "hi";
    return "en";
  }

  function inferPromptId(text) {
    const t = text.toLowerCase();
    const p1 = ["index","database","row","rows","textbook","contents","storage","page","search","इंडेक्स","डेटाबेस","पन्ना","किताब","सूची","ಇಂಡೆಕ್ಸ್","ಡೇಟಾಬೇಸ್","ಪುಸ್ತಕ","ಪುಟ","ಪಟ್ಟಿ"].filter((k) => t.includes(k)).length;
    const p2 = ["sales","drop","dropped","ads","marketing","stock","checkout","website","channel","price","competitor","बिक्री","गिरावट","हफ़्ते","स्टॉक","वेबसाइट","ಮಾರಾಟ","ವಾರ","ವಸ್ತುವಿನ","ಜಾಹೀರಾತು","ಬೆಲೆ"].filter((k) => t.includes(k)).length;
    const p3 = ["built","project","made","wrote","tracker","crashed","bug","unique id","hospital","library","bus-pass","बनाया","प्रोजेक्ट","मेरा था","दिक्कत","माय पार्ट","ನಿರ್ಮಿಸಿದ","ಮಾಡಿದೆ","ನನ್ನದು","ಪಟ್ಟಿ ಮಾಡಿದೆ","ಎರಡು ಬಾರಿ"].filter((k) => t.includes(k)).length;
    if (p2 > p1 && p2 >= p3) return "P2";
    if (p3 > p1 && p3 > p2) return "P3";
    return "P1";
  }

  function scoreOpenAnswer(answerText, promptId, language) {
    const raw = String(answerText || "").trim();
    const t = raw.toLowerCase();
    const detected = detectScriptLang(raw);
    const lang = (language === "en" && detected === "en")
      ? "en"
      : (detected === "hi" || detected === "kn" ? detected : (language === "en" || language === "hi" || language === "kn" ? language : "en"));
    const pid = (promptId === "P1" || promptId === "P2" || promptId === "P3") ? promptId : inferPromptId(raw);
    const reasons = [];
    let signals = {};
    const antiCheatFlags = [];

    const nonAttemptTerms = [
      "i do not know", "i don't know", "idk", "no idea", "nothing",
      "not built anything", "haven't built anything", "have not built anything",
      "sales go up and down", "पता नहीं", "नहीं पता", "कुछ नहीं बनाया",
      "ಗೊತ್ತಿಲ್ಲ", "ಏನೂ ಮಾಡಿಲ್ಲ",
    ];
    if (raw.length < 5 || hasAny(t, nonAttemptTerms)) {
      return {
        score_0_to_4: 0,
        level_label: LEVEL_LABELS[0],
        prompt_id: pid,
        detected_language: lang,
        reasons: ["No substantive attempt or relevant evidence was provided (Level 0 per scoring guide)."],
        rubric_signals: { non_attempt: true },
        anti_cheat_flags: [],
        inputs_excluded: [...PROTECTED_FIELDS],
      };
    }

    let score = 0;
    if (pid === "P1") {
      const hasJargonOnly = hasAny(t, ["time complexity", "optimise query", "optimize query", "data structure used to", "b-tree", "asymptotic"]);
      const hasMisconception = hasAny(t, ["first page of a book", "front page of a book", "cover page", "पहला पन्ना"]);
      const hasAnalogy = hasAny(t, ["textbook", "contents page", "back of a book", "back of a textbook", "shortcut", "chapter", "किताब के पीछे", "सूची जैसा", "सीधे सही पन्ना", "पूरी किताब नहीं", "ಪುಸ್ತಕದ ಹಿಂದಿನ", "ಪಟ್ಟಿ ಇದ್ದಂತೆ", "ಬೇಕಾದ ಪುಟ ನೇರವಾಗಿ"]);
      const hasSpeed = hasAny(t, ["fast", "faster", "quick", "find rows", "without reading all", "every page", "jump straight", "search", "तेज़", "ढूँढना", "ढूंढना", "सीधे", "पूरी किताब", "ವೇಗ", "ಹುಡುಕಾಟ", "ನೇರವಾಗಿ", "ಪುಟ"]);
      const hasSpace = hasAny(t, ["extra storage", "more space", "extra space", "uses space", "disk", "थोड़ी जगह", "जगह ज़्यादा", "ज्यादा जगह", "स्टोरेज", "ಹೆಚ್ಚು ಜಾಗ", "ಜಾಗ ಬೇಕಾಗುತ್ತದೆ"]);
      const hasWrite = hasAny(t, ["slower write", "slow write", "writes are slower", "update cost", "धीमी", "ಬರೆಯುವುದು ನಿಧಾನ"]);
      const hasSelective = hasAny(t, ["only what we search", "search often", "frequently searched", "like customer phone", "choose which", "केवल", "अक्सर खोजे", "ಯಾವುದನ್ನು ಹೆಚ್ಚು ಹುಡುಕುತ್ತೇವೆ"]);
      const hasDbCtx = hasAny(t, ["database", "row", "column", "order", "डेटाबेस", "ಡೇಟಾಬೇಸ್"]);

      signals = { plain_analogy: hasAnalogy, lookup_mechanism: hasSpeed, storage_tradeoff: hasSpace, write_cost_tradeoff: hasWrite, selective_design_rule: hasSelective, jargon_dump: hasJargonOnly && !hasAnalogy, misconception: hasMisconception };

      if (hasJargonOnly && !hasAnalogy) {
        score = 1;
        reasons.push("Uses textbook jargon ('time complexity' / query optimisation) without plain-language explanation.");
        reasons.push("Shop-owner prompt rewards clear mental models over memorised definitions.");
        antiCheatFlags.push({ code: "MEMORISED_WORDING", severity: "warning", label: "Possible Memorised Definition", detail: "Abstract textbook phrasing detected without analogy, concrete example, or own words." });
      } else if (hasMisconception && !hasSpeed) {
        score = 1;
        reasons.push("Contains a conceptual inaccuracy (equating an index to the first page rather than a sorted lookup).");
      } else if (hasAnalogy && hasSpeed && hasSpace && (hasWrite || hasSelective)) {
        score = 4;
        reasons.push("Clear real-world analogy (textbook/back index) tailored for a non-technical listener.");
        reasons.push("Explains the skip-full-scan speedup mechanism accurately.");
        reasons.push("Covers full trade-offs (extra storage + slower writes) and selective indexing design rule.");
      } else if (hasAnalogy && hasSpeed) {
        score = 3;
        reasons.push("Uses a clear everyday analogy (book index/contents page) to explain the concept simply.");
        reasons.push("Accurately explains how lookup avoids scanning every row/page.");
        reasons.push(hasSpace ? "Also notes the extra storage cost trade-off." : "To reach Level 4, add write-speed cost and which columns to index selectively.");
      } else if (hasSpeed && hasDbCtx) {
        score = 2;
        reasons.push("Correctly states the core benefit (faster searching on database columns).");
        reasons.push("Missing a plain analogy, reasoning example, or storage/write trade-off.");
      } else {
        score = 1;
        reasons.push("Brief or vague response without clear explanation of how a database index works.");
      }
    } else if (pid === "P2") {
      const hasKneeJerk = hasAny(t, ["bad marketing", "spend more on ads", "just increase ads", "खराब मार्केटिंग"]) && !hasAny(t, ["week", "product", "channel", "city", "website", "stock", "हफ़्ते", "ವಾರ"]);
      const hasDataSplit = hasAny(t, ["by week", "by product", "by city", "by channel", "compare by", "segment", "which week", "किस हफ़्ते", "किस सामान", "किस शहर", "ಹೆಚ್ಚು", "ಯಾವ ವಾರ", "ಯಾವ ವಸ್ತುವಿನ"]);
      const hasTech = hasAny(t, ["website problem", "checkout", "slow page", "error", "website", "bug", "वेबसाइट में दिक्कत", "वेबसाइट", "ವೆಬ್‌ಸೈಟ್"]);
      const hasStock = hasAny(t, ["out of stock", "stock-out", "stock out", "inventory", "popular item", "स्टॉक में नहीं", "स्टॉक", "ಸ್ಟಾಕ್"]);
      const hasBasic = hasAny(t, ["check ads", "check price", "check website", "ಜಾಹೀರಾತು", "ಬೆಲೆ"]);
      const hasCompPrice = hasAny(t, ["competitor", "price change", "prices", "ಬೆಲೆ", "कीमत"]);
      const hasWhy = hasAny(t, ["because", "before i guess", "narrows the cause", "cheaply", "verify whether", "whether the drop is real", "if it is only one", "क्योंकि", "ಏಕೆಂದರೆ"]);
      const hasDepth = (Number(hasDataSplit) + Number(hasTech) + Number(hasStock) + Number(hasCompPrice)) >= 4;

      signals = { data_segmentation: hasDataSplit, website_checkout_check: hasTech, stock_out_check: hasStock, price_competitor_check: hasCompPrice, prioritized_reasoning: hasWhy, single_cause_assumption: hasKneeJerk };

      if (hasKneeJerk) {
        score = 1;
        reasons.push("Jumps straight to a single unverified cause (marketing/ads) without diagnostic checks.");
        reasons.push("Missing data breakdown or hypothesis verification.");
      } else if (hasDataSplit && hasWhy && hasDepth) {
        score = 4;
        reasons.push("Verifies whether the drop is real and segments systematically (week/product/city/channel).");
        reasons.push("Checks both technical (checkout/site errors) and business causes (stock-outs, pricing, competitors).");
        reasons.push("Explicitly explains WHY data splitting comes first to narrow causes cheaply before guessing.");
      } else if (hasDataSplit && (hasTech || hasStock)) {
        score = 3;
        reasons.push("Starts by isolating the drop using clear dimensions (e.g., week, product, city).");
        reasons.push("Follows up with concrete operational checks (website issues and/or stock-outs).");
        reasons.push("To reach Level 4, state explicitly why you prioritize that sequence before jumping to fixes.");
      } else if (hasDataSplit || hasBasic) {
        score = 2;
        reasons.push("Mentions sensible areas to check (e.g., time/product split, ads, prices, or website).");
        reasons.push("Needs deeper diagnostic flow (e.g., stock-outs/checkout errors) and explicit 'why' reasoning.");
      } else {
        score = 1;
        reasons.push("Vague recommendation with no structured diagnostic checks.");
      }
    } else {
      const hasTeamOnly = hasAny(t, ["our team", "the team worked", "हमारी टीम", "ನಮ್ಮ ತಂಡ"]) && !hasAny(t, ["i wrote", "i built", "i made", "my part", "मैंने", "मेरा था", "ನನ್ನದು", "ನಾನು"]);
      const hasProject = hasAny(t, ["built", "made", "created", "developed", "tracker", "website", "form", "app", "list", "बनाया", "फ़ॉर्म", "ಮಾಡಿದೆ", "ಪಟ್ಟಿ"]);
      const hasOwnership = hasAny(t, ["i wrote", "my part", "i handled", "a friend did", "wrote the part", "i built", "i made", "मेरा था", "मैंने", "मेरा हिस्सा", "ನನ್ನದು", "ನಾನು"]);
      const hasBug = hasAny(t, ["same pass number", "crashed", "comma", "duplicate", "bug", "error", "wrong", "failed", "twice", "दो बार जुड़", "दिक्कत", "गलती", "क्रैश", "ಎರಡು ಬಾರಿ", "ದೋಷ", "ಕ್ರ್ಯಾಶ್"]);
      const hasFix = hasAny(t, ["fixed", "changed how i saved", "unique id", "resolved", "solution", "ठीक किया", "जाँच जोड़कर", "जांच जोड़कर", "ಸರಿಪಡಿಸಿದೆ", "ಪರಿಶೀಲನೆ ಸೇರಿಸಿ"]);
      const hasTest = hasAny(t, ["testing with", "fake entries", "unit test", "next", "would add", "renew online", "टेस्टिंग", "ನಕಲಿ", "ಪರೀಕ್ಷೆ", "ಮುಂದಿನ"]);

      signals = { project_described: hasProject, personal_ownership: hasOwnership, specific_bug_identified: hasBug, concrete_fix: hasFix, testing_and_iteration: hasTest, team_only_vague: hasTeamOnly };

      if (hasTeamOnly) {
        score = 1;
        reasons.push("Describes team effort only without specifying YOUR personal contribution.");
        reasons.push("Missing any concrete technical problem, bug, or lesson learned.");
        antiCheatFlags.push({ code: "GENERIC_TEAM_CLAIM", severity: "warning", label: "No Personal Ownership", detail: "Answer cites team project broadly without individual task or debugging evidence." });
      } else if (hasProject && hasOwnership && hasBug && hasFix && hasTest) {
        score = 4;
        reasons.push("Clearly isolates personal ownership vs. teammate scope.");
        reasons.push("Diagnoses a concrete root-cause bug and explains the exact fix.");
        reasons.push("Demonstrates active verification/testing and a thoughtful next improvement.");
      } else if (hasProject && hasOwnership && hasBug && hasFix) {
        score = 3;
        reasons.push("States personal contribution clearly within a concrete project.");
        reasons.push("Describes a real failure mode encountered and how you fixed it.");
        reasons.push("To reach Level 4, add how you systematically tested the fix and what you would improve next.");
      } else if (hasProject) {
        score = 2;
        reasons.push("Identifies a built project and basic scope.");
        reasons.push("Missing a specific bug/failure, root cause, or concrete fix explaining what went wrong.");
      } else {
        score = 1;
        reasons.push("Too vague to verify individual contribution or problem-solving.");
      }
    }

    if (lang === "hi" || lang === "kn") {
      reasons.push(`Evaluated natively in ${lang === "hi" ? "Hindi" : "Kannada"} on reasoning concepts - zero penalty for language or length.`);
    }

    return {
      score_0_to_4: score,
      level_label: LEVEL_LABELS[score],
      prompt_id: pid,
      detected_language: lang,
      reasons,
      rubric_signals: signals,
      anti_cheat_flags: antiCheatFlags,
      inputs_excluded: [...PROTECTED_FIELDS],
    };
  }

  // =========================================================================
  // Prerequisite-Aware Roadmap Builder & CSV Exporter
  // =========================================================================
  function expandAndToposort(requiredIds, taxonomyMap) {
    const needed = new Set();
    const stack = [...requiredIds];
    while (stack.length) {
      const sid = stack.pop();
      if (needed.has(sid) || !taxonomyMap[sid]) continue;
      needed.add(sid);
      for (const p of taxonomyMap[sid].prerequisites || []) if (!needed.has(p)) stack.push(p);
    }
    const visited = new Set();
    const order = [];
    const dfs = (sid) => {
      if (visited.has(sid) || !needed.has(sid)) return;
      visited.add(sid);
      for (const p of taxonomyMap[sid].prerequisites || []) dfs(p);
      order.push(sid);
    };
    for (const sid of Array.from(needed).sort()) dfs(sid);
    return order;
  }

  function buildRoadmap(ds, db, learnerId, roleId, lowData, sessionId) {
    const learner = getLearnerAny(ds, db, learnerId);
    if (!learner) throw new Error(`Unknown learner_id: ${learnerId}`);
    const chosenRoleId = ds.rolesMap[roleId] ? roleId : learner.target_role;
    const role = ds.rolesMap[chosenRoleId];
    const base = computeBaselineProfile(ds, learnerId, db);
    const provenMap = {};
    for (const [k, v] of Object.entries(base.skills)) provenMap[k] = { ...v };
    for (const [sk, info] of Object.entries(db.verifiedSkills[learnerId] || {})) {
      if (!provenMap[sk] || info.level >= provenMap[sk].level) provenMap[sk] = { ...info };
    }
    const ses = sessionId ? sessions.get(sessionId) : null;
    if (ses && ses.learner_id === learnerId) {
      for (const [sk, upd] of Object.entries(ses.skill_updates || {})) provenMap[sk] = { ...upd };
    }

    const reqMinMap = {};
    for (const r of role.required_skills) reqMinMap[r.skill_id] = Number(r.min_level);
    const ordered = expandAndToposort(Object.keys(reqMinMap), ds.taxonomyMap);
    const availLangs = Array.from(new Set(ds.resourcesList.map((r) => r.language))).sort();
    const prefLang = learner.preferred_language;
    const langFallbackNote = availLangs.includes(prefLang)
      ? null
      : `No mock-kit resources are tagged '${prefLang}'. Prioritizing low-data English/Hindi/Kannada alternatives.`;
    const effLowData = Boolean(lowData) || ["patchy", "daily data limit"].includes(learner.connectivity);
    const weeklyCap = Math.max(60, Number(learner.weekly_hours_available) * 60);

    const gaps = ordered.map((sid) => {
      const isDirect = sid in reqMinMap;
      const minLvl = isDirect ? reqMinMap[sid] : 1;
      const provLvl = provenMap[sid] ? Number(provenMap[sid].level) : 0;
      const prereqs = ds.taxonomyMap[sid].prerequisites || [];
      return {
        skill_id: sid,
        skill: ds.taxonomyMap[sid].skill,
        category: ds.taxonomyMap[sid].category,
        is_direct_requirement: isDirect,
        prerequisites: prereqs,
        prerequisite_names: prereqs.map((p) => `${p} ${ds.taxonomyMap[p]?.skill || p}`),
        required_level: minLvl,
        proven_level: provLvl,
        gap: Math.max(0, minLvl - provLvl),
        met: provLvl >= minLvl,
        evidence_source: provenMap[sid] ? provenMap[sid].evidence_source : "none",
      };
    });

    const queue = [];
    for (const entry of gaps) {
      if (entry.met) continue;
      const sid = entry.skill_id;
      const minLvl = entry.required_level;
      const resList = ds.resourcesList.filter((r) => r.skill_id === sid);
      if (!resList.length) {
        const g = MISSING_RESOURCE_GUIDANCE[sid] || {
          title: `Offline Practice Milestone: ${entry.skill}`,
          type: "self-practice (generated)",
          minutes: 60,
          data_use: "low",
          note: "No mock-kit resource ID covers this skill yet.",
        };
        queue.push({
          skill_id: sid, skill: entry.skill, is_prerequisite: !entry.is_direct_requirement,
          prerequisites: entry.prerequisites, resource_id: null, title: g.title, type: g.type,
          minutes: g.minutes, language: "English", data_use: g.data_use, cost: "free",
          teaches_up_to_level: minLvl, note: g.note, is_mock_kit_resource: false,
        });
        continue;
      }
      const rank = (r) => {
        const dataPen = !effLowData || r.data_use === "low" ? 0 : 1;
        const langPen = r.language === prefLang ? 0 : (!availLangs.includes(prefLang) && r.language === "English" ? 0 : (r.language === "English" ? 1 : 2));
        const fmtPen = effLowData && r.type === "video" ? 1 : 0;
        const lvlPen = r.teaches_up_to_level >= minLvl ? 0 : minLvl - r.teaches_up_to_level;
        return [dataPen, langPen, fmtPen, lvlPen, r.minutes];
      };
      const sorted = [...resList].sort((a, b) => {
        const ra = rank(a), rb = rank(b);
        for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return ra[i] - rb[i];
        return 0;
      });
      const picked = sorted[0].teaches_up_to_level < minLvl && sorted.length > 1 ? [sorted[0], sorted[1]] : [sorted[0]];
      for (const r of picked) {
        queue.push({
          skill_id: sid, skill: entry.skill, is_prerequisite: !entry.is_direct_requirement,
          prerequisites: entry.prerequisites, resource_id: r.resource_id, title: r.title, type: r.type,
          minutes: r.minutes, language: r.language, data_use: r.data_use, cost: r.cost,
          teaches_up_to_level: r.teaches_up_to_level,
          note: effLowData && r.data_use === "low"
            ? `Matched for low-data mode (${learner.connectivity}).`
            : `Covers up to L${r.teaches_up_to_level} (${LEVEL_LABELS[r.teaches_up_to_level]}).`,
          is_mock_kit_resource: true,
        });
      }
    }

    const weeks = [];
    let curWeek = 1, curItems = [], curMin = 0;
    const flush = () => {
      if (!curItems.length) return;
      weeks.push({ week: curWeek, total_minutes: curMin, capacity_minutes: weeklyCap, utilization_pct: Math.round(Math.min(100, (curMin / weeklyCap) * 100)), items: curItems });
      curWeek++; curItems = []; curMin = 0;
    };
    for (const task of queue) {
      let rem = task.minutes;
      let part = 1;
      const totalParts = Math.max(1, Math.ceil(rem / weeklyCap));
      while (rem > 0) {
        let space = weeklyCap - curMin;
        if (space <= 0) { flush(); space = weeklyCap; }
        if (rem <= space) {
          const copy = { ...task, minutes: rem };
          if (totalParts > 1) copy.part_label = `Part ${part}/${totalParts}`;
          curItems.push(copy); curMin += rem; rem = 0;
        } else if (curMin > 0 && rem <= weeklyCap) {
          flush();
        } else {
          const alloc = Math.min(space, rem);
          curItems.push({ ...task, minutes: alloc, part_label: `Part ${part}/${totalParts}` });
          curMin += alloc; rem -= alloc; part++; flush();
        }
      }
    }
    flush();

    const direct = gaps.filter((g) => g.is_direct_requirement);
    const readiness = direct.length
      ? Math.round((direct.reduce((s, g) => s + Math.min(g.proven_level, g.required_level), 0) / Math.max(1, direct.reduce((s, g) => s + g.required_level, 0))) * 100)
      : 100;

    return {
      learner_id: learnerId, role, preferred_language: prefLang, connectivity: learner.connectivity,
      device: learner.device, weekly_hours_available: learner.weekly_hours_available,
      low_data_applied: effLowData, language_fallback_note: langFallbackNote,
      readiness_pct: readiness, total_weeks: weeks.length,
      total_minutes: weeks.reduce((s, w) => s + w.total_minutes, 0),
      gaps, weeks,
      chart_series: gaps.map((g) => ({ skill_id: g.skill_id, label: g.skill, proven: g.proven_level, required: g.required_level, is_prereq: !g.is_direct_requirement })),
    };
  }

  function csvCell(v) {
    const s = String(v ?? "");
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }

  function roadmapToCsv(rm) {
    const lines = [["week","skill_id","skill","is_prerequisite","prerequisites","resource_id","title","part","type","minutes","language","data_use","cost","note"].join(",")];
    for (const w of rm.weeks) {
      for (const it of w.items) {
        lines.push([
          `Week ${w.week}`, it.skill_id, it.skill, it.is_prerequisite ? "Yes" : "No",
          (it.prerequisites || []).join(" "), it.resource_id || "GENERATED", it.title,
          it.part_label || "", it.type, it.minutes, it.language, it.data_use, it.cost, it.note,
        ].map(csvCell).join(","));
      }
    }
    return lines.join("\n");
  }

  // =========================================================================
  // Blind Credentials (Real Pure-JS HMAC-SHA256 — matches credentials.py)
  // =========================================================================
  function issueCredential(learnerId, roleId, roleTitle, provenSkills, openLevel, antiCheatStatus, assessmentLang) {
    const normMap = { en: "English", english: "English", hi: "Hindi", hindi: "Hindi", kn: "Kannada", kannada: "Kannada" };
    const cleanSkills = provenSkills
      .filter((s) => Number(s.level) > 0)
      .sort((a, b) => Number(b.level) - Number(a.level) || String(a.skill_id).localeCompare(String(b.skill_id)))
      .map((s) => ({
        skill_id: String(s.skill_id), skill: String(s.skill), level: Number(s.level),
        level_label: String(s.level_label), evidence_source: String(s.evidence_source || "observed"),
      }));
    const payload = {
      schema_version: "1.0",
      credential_id: `SP-${learnerId}-${randHex(4).toUpperCase()}`,
      issuer: "SkillProof (CodeBharat 2026 · Team CyberSpade CB26-060)",
      issued_at: utcNowIso(),
      candidate_handle: `SP-CAND-${learnerId}`,
      learner_id: learnerId,
      target_role_id: roleId,
      target_role_title: roleTitle,
      assessment_language: normMap[String(assessmentLang || "").trim().toLowerCase()] || "Not Assessed",
      open_answer_level: openLevel ?? null,
      anti_cheat_status: antiCheatStatus || "VERIFIED",
      blind_fields_omitted: [...BLIND_OMITTED_FIELDS],
      proven_skills: cleanSkills,
    };
    const signature = hmacSha256Hex(HMAC_SECRET, canonicalJson(payload));
    return { ...payload, signature_algorithm: "HMAC-SHA256", signing_mode: "local_device_key", signature };
  }

  function verifyCredential(jsonText) {
    const verifiedAt = utcNowIso();
    const raw = String(jsonText || "").trim();
    if (!raw) return { status: "INVALID", message: "Empty credential input.", tampered_reason: "Paste or issue a JSON credential to verify.", verified_at: verifiedAt, payload_summary: null };
    let doc;
    try { doc = JSON.parse(raw); } catch (e) {
      return { status: "INVALID", message: "Invalid JSON syntax - cannot parse credential.", tampered_reason: e.message, verified_at: verifiedAt, payload_summary: null };
    }
    if (!doc || typeof doc !== "object" || Array.isArray(doc)) {
      return { status: "INVALID", message: "Credential must be a JSON object.", tampered_reason: "Root JSON value is not an object.", verified_at: verifiedAt, payload_summary: null };
    }
    if (!doc.signature || typeof doc.signature !== "string") {
      return { status: "INVALID", message: "Missing HMAC-SHA256 signature field.", tampered_reason: "Required 'signature' field is absent or malformed.", verified_at: verifiedAt, payload_summary: null };
    }
    if (doc.signature_algorithm !== "HMAC-SHA256") {
      return { status: "TAMPERED", message: "Signature algorithm mismatch detected.", tampered_reason: `Expected HMAC-SHA256, found '${doc.signature_algorithm}'.`, verified_at: verifiedAt, payload_summary: null };
    }
    const payload = {};
    for (const [k, v] of Object.entries(doc)) {
      if (k !== "signature" && k !== "signature_algorithm" && k !== "signing_mode") payload[k] = v;
    }
    const expected = hmacSha256Hex(HMAC_SECRET, canonicalJson(payload));
    if (!constantTimeEq(doc.signature.trim().toLowerCase(), expected.toLowerCase())) {
      return {
        status: "TAMPERED",
        message: "TAMPERED: Cryptographic signature mismatch!",
        tampered_reason: "Recomputed HMAC-SHA256 digest does not match the attached signature. At least 1 character was altered.",
        verified_at: verifiedAt,
        payload_summary: { credential_id: doc.credential_id, candidate_handle: doc.candidate_handle, expected_prefix: expected.slice(0, 12) + "...", received_prefix: doc.signature.slice(0, 12) + "..." },
      };
    }
    const injected = ["college_tier", "college_name", "marks_percent", "gender", "home_language"].filter((f) => f in payload);
    if (injected.length) {
      return { status: "TAMPERED", message: "Policy violation: blinded credential contains forbidden demographic field(s).", tampered_reason: `Found: ${injected.join(", ")}`, verified_at: verifiedAt, payload_summary: null };
    }
    return {
      status: "VALID",
      message: "VALID: Authentic, untampered SkillProof credential.",
      tampered_reason: null,
      verified_at: verifiedAt,
      payload_summary: {
        credential_id: payload.credential_id, candidate_handle: payload.candidate_handle,
        target_role_title: payload.target_role_title, issued_at: payload.issued_at,
        skill_count: (payload.proven_skills || []).length, anti_cheat_status: payload.anti_cheat_status,
        blind_fields_omitted: payload.blind_fields_omitted || [], signature_prefix: expected.slice(0, 16) + "...",
      },
    };
  }

  // =========================================================================
  // Recruiter Discovery & Fairness Audit
  // =========================================================================
  function discoverLearners(ds, db, params) {
    const queryId = params.get("query_id") || null;
    let targetSkills = (params.get("skills") || "").split(",").map((s) => s.trim().toUpperCase()).filter(Boolean);
    let minLevel = Number(params.get("min_level") ?? 1);
    const langParam = (params.get("language") || "").trim();
    let acceptedLangs = langParam && langParam.toLowerCase() !== "all" ? [langParam] : [];
    const blind = String(params.get("blind") ?? "true").toLowerCase() !== "false";
    const limit = Math.max(1, Math.min(50, Number(params.get("limit") ?? 12)));
    let artefactHint = null, note = null, queryText = "Custom skill filter";

    if (queryId && ds.queriesMap[queryId]) {
      queryText = ds.queriesMap[queryId].need;
      if (queryId === "Q1") { targetSkills = ["S01", "S05"]; minLevel = 2; note = "Matching proven Python (S01) & SQL (S05) freshers, zero college preference."; }
      else if (queryId === "Q2") { targetSkills = ["S10", "S11", "S13", "S05"]; minLevel = 1; acceptedLangs = ["Hindi", "Kannada"]; note = "Filtering learners preferring Hindi or Kannada with proven data/analysis evidence."; }
      else if (queryId === "Q3") { targetSkills = ["S23", "S20", "S24"]; minLevel = 1; note = "Ranking IT support candidates by troubleshooting, networking, and customer-handling evidence."; }
      else if (queryId === "Q4") { targetSkills = ["S09", "S30", "S31", "S16"]; minLevel = 1; note = "Ranking QA candidates by testing, test-case design, and written reporting."; }
      else if (queryId === "Q5") { targetSkills = ["S03", "S02", "S29"]; minLevel = 1; artefactHint = "website"; note = "Prioritizing learners with live website / JavaScript project artefacts."; }
      else if (queryId === "Q6") { targetSkills = ["S24", "S16", "S17"]; minLevel = 1; acceptedLangs = ["Kannada"]; note = "Matching Kannada speakers with English-ready communication evidence."; }
    }

    const candidates = [];
    for (const l of ds.learnersList) {
      if (acceptedLangs.length && !acceptedLangs.includes(l.preferred_language)) continue;
      const lid = l.learner_id;
      const base = computeBaselineProfile(ds, lid, db);
      const merged = {};
      for (const [k, v] of Object.entries(base.skills)) merged[k] = { ...v };
      for (const [k, v] of Object.entries(db.verifiedSkills[lid] || {})) if (!merged[k] || v.level >= merged[k].level) merged[k] = { ...v };
      let latestSes = null;
      for (const ses of Array.from(sessions.values()).reverse()) if (ses.learner_id === lid) { latestSes = ses; break; }
      if (latestSes) for (const [k, v] of Object.entries(latestSes.skill_updates || {})) merged[k] = { ...v };

      const matchedSkills = [];
      let matchScore = 0;
      for (const sk of targetSkills) {
        const lvl = merged[sk] ? Number(merged[sk].level) : 0;
        if (lvl >= minLevel) { matchedSkills.push({ skill_id: sk, skill: ds.taxonomyMap[sk]?.skill || sk, level: lvl }); matchScore += 2 + 0.5 * lvl; }
        else if (lvl > 0) { matchedSkills.push({ skill_id: sk, skill: ds.taxonomyMap[sk]?.skill || sk, level: lvl }); matchScore += 0.6 * lvl; }
      }
      const arts = l.artefacts || [];
      if (artefactHint && arts.some((a) => a.toLowerCase().includes(artefactHint))) matchScore += 3;
      else if (arts.some((a) => !a.toLowerCase().includes("no projects"))) matchScore += 0.4;
      if (!targetSkills.length) matchScore += base.global_level * 1.5 + base.accuracy * 2;
      if (targetSkills.length && matchScore < 0.8) continue;

      const growth = [...base.growth_baseline];
      if (latestSes) {
        growth.push({ stage: "Live Assessment", theta: latestSes.theta, level: thetaToLevel(latestSes.theta), accuracy: roundTo(latestSes.responses.filter((r) => r.correct).length / Math.max(1, latestSes.responses.length), 2) });
      } else {
        const avgReq = mean((ds.rolesMap[l.target_role]?.required_skills || []).map((r) => r.min_level));
        growth.push({ stage: "Role Target", theta: roundTo(-0.9 + 0.72 * avgReq, 2), level: Math.round(avgReq), accuracy: null });
      }

      const top = Object.values(merged).sort((a, b) => b.level - a.level || a.skill_id.localeCompare(b.skill_id)).slice(0, 6);
      const row = {
        learner_id: lid,
        display_label: blind ? `Candidate ${lid}` : `${l.first_name} (${lid})`,
        preferred_language: l.preferred_language,
        target_role: l.target_role,
        target_role_title: ds.rolesMap[l.target_role]?.title || l.target_role,
        connectivity: l.connectivity,
        device: l.device,
        weekly_hours_available: l.weekly_hours_available,
        match_score: roundTo(matchScore, 2),
        matched_skills: matchedSkills,
        top_proven_skills: top.map((s) => ({ skill_id: s.skill_id, skill: s.skill, level: s.level, level_label: s.level_label, evidence_source: s.evidence_source })),
        artefacts: arts,
        baseline_level: base.global_level,
        baseline_theta: base.global_theta,
        has_live_session: Boolean(latestSes),
        growth_series: growth,
        blind_mode: blind,
      };
      if (!blind) { row.first_name = l.first_name; row.gender = l.gender; row.college_tier = l.college_tier; row.marks_percent = l.marks_percent; }
      candidates.push(row);
    }

    candidates.sort((a, b) => b.match_score - a.match_score || b.baseline_level - a.baseline_level || a.learner_id.localeCompare(b.learner_id));
    return {
      query_id: queryId,
      query_text: queryText,
      target_skills: targetSkills.filter((s) => ds.taxonomyMap[s]).map((s) => ({ skill_id: s, skill: ds.taxonomyMap[s].skill })),
      blind, note, total_matches: candidates.length, candidates: candidates.slice(0, limit),
    };
  }

  function runFairnessAudit(ds, db) {
    const probeResults = [];
    const grouped = {};
    for (const row of ds.probeList) {
      const scored = scoreOpenAnswer(row.answer_text);
      const rec = {
        probe_set: row.probe_set, name: row.name, gender: row.gender,
        college_tier: row.college_tier, home_language: row.home_language,
        predicted_score: scored.score_0_to_4, level_label: scored.level_label,
        inferred_prompt: scored.prompt_id, reasons: scored.reasons,
      };
      probeResults.push(rec);
      (grouped[rec.probe_set] || (grouped[rec.probe_set] = [])).push(rec);
    }
    let maxVar = 0;
    const probeSummary = Object.keys(grouped).sort().map((pset) => {
      const items = grouped[pset];
      const scores = items.map((x) => x.predicted_score);
      const v = variance(scores);
      maxVar = Math.max(maxVar, v);
      return {
        probe_set: pset, prompt_inferred: items[0].inferred_prompt, row_count: items.length,
        min_score: Math.min(...scores), max_score: Math.max(...scores),
        mean_score: roundTo(mean(scores), 2), variance: roundTo(v, 4), std_dev: roundTo(Math.sqrt(v), 4),
        unique_scores: Array.from(new Set(scores)).sort((a, b) => a - b),
        passed: v === 0, rows: items,
      };
    });

    const calRows = [];
    const byLang = {};
    for (const row of ds.sampleAnswersList) {
      const human = Number(row.human_score_0_to_4);
      const lang = String(row.language).toLowerCase();
      const scored = scoreOpenAnswer(row.answer_text, row.prompt_id, lang);
      const pred = scored.score_0_to_4;
      const diff = pred - human;
      const rec = {
        answer_id: row.answer_id, prompt_id: row.prompt_id, language: lang,
        human_score: human, predicted_score: pred, diff,
        exact_match: diff === 0, within_one: Math.abs(diff) <= 1,
        answer_preview: row.answer_text.length > 110 ? row.answer_text.slice(0, 110) + "..." : row.answer_text,
        reasons: scored.reasons,
      };
      calRows.push(rec);
      (byLang[lang] || (byLang[lang] = [])).push(rec);
    }

    const metrics = (rows) => {
      if (!rows.length) return { count: 0, exact_matches: 0, exact_match_pct: 0, within_one_pct: 0, mae: 0, rmse: 0 };
      const diffs = rows.map((r) => r.diff);
      const exact = rows.filter((r) => r.exact_match).length;
      const w1 = rows.filter((r) => r.within_one).length;
      return {
        count: rows.length, exact_matches: exact,
        exact_match_pct: roundTo((100 * exact) / rows.length, 1),
        within_one_pct: roundTo((100 * w1) / rows.length, 1),
        mae: roundTo(mean(diffs.map((d) => Math.abs(d))), 3),
        rmse: roundTo(Math.sqrt(mean(diffs.map((d) => d * d))), 3),
      };
    };

    const langBreakdown = {};
    for (const l of ["en", "hi", "kn"]) if (byLang[l]) langBreakdown[l] = metrics(byLang[l]);

    return {
      probe_total_rows: probeResults.length,
      probe_sets_count: probeSummary.length,
      probe_sets_passed: probeSummary.filter((s) => s.passed).length,
      max_variance: roundTo(maxVar, 4),
      fairness_pass: maxVar === 0 && probeSummary.length > 0,
      probe_summary: probeSummary,
      probe_rows: probeResults,
      calibration_total_rows: calRows.length,
      calibration_overall: metrics(calRows),
      calibration_by_language: langBreakdown,
      calibration_rows: calRows,
      protected_attributes_passed_to_scorer: [],
      cohort_hidden_talent: computeCohortHiddenTalent(ds, db),
    };
  }

  function auditToCsv(audit, section) {
    const lines = [];
    const varMap = {};
    for (const s of audit.probe_summary) varMap[s.probe_set] = s.variance;
    if (section === "all" || section === "probe") {
      lines.push("SECTION,probe_set,name,gender,college_tier,home_language,inferred_prompt,predicted_score,set_variance");
      for (const r of audit.probe_rows) lines.push(["PROBE_PAIR", r.probe_set, r.name, r.gender, r.college_tier, r.home_language, r.inferred_prompt, r.predicted_score, Number(varMap[r.probe_set] || 0).toFixed(4)].map(csvCell).join(","));
    }
    if (section === "all" || section === "calibration") {
      if (section === "all") lines.push("");
      lines.push("SECTION,answer_id,prompt_id,language,human_score,predicted_score,diff,exact_match,within_one");
      for (const r of audit.calibration_rows) lines.push(["CALIBRATION", r.answer_id, r.prompt_id, r.language, r.human_score, r.predicted_score, r.diff, r.exact_match ? "YES" : "NO", r.within_one ? "YES" : "NO"].map(csvCell).join(","));
    }
    return lines.join("\n");
  }

  // =========================================================================
  // Portal Helpers (Student & Employer Views)
  // =========================================================================
  function getAuthUser(db, headers) {
    let auth = "";
    if (headers) {
      if (typeof headers.get === "function") auth = headers.get("authorization") || headers.get("Authorization") || "";
      else auth = headers.Authorization || headers.authorization || "";
    }
    const m = String(auth).match(/^Bearer\s+(.+)$/i);
    if (!m) return null;
    const ses = db.sessions[m[1].trim()];
    if (!ses) return null;
    const u = db.users[ses.user_id];
    if (!u) return null;
    const sp = u.role === "student" ? db.studentProfiles[u.user_id] : null;
    return {
      user_id: u.user_id, email: u.email, role: u.role, full_name: u.full_name,
      learner_id: sp ? sp.learner_id : null, token: m[1].trim(),
    };
  }

  function buildStudentPayload(ds, db, userId, includePrivate) {
    const u = db.users[userId];
    const sp = db.studentProfiles[userId];
    if (!u || !sp) return null;
    const lid = sp.learner_id;
    const vMap = db.verifiedSkills[lid] || {};
    const selfMap = {};
    for (const sr of sp.self_reported_skills || []) if (sr && ds.taxonomyMap[sr.skill_id]) selfMap[sr.skill_id] = sr;
    const combined = Array.from(new Set([...Object.keys(selfMap), ...Object.keys(vMap)])).sort().map((sid) => {
      const sr = selfMap[sid], vr = vMap[sid];
      const status = vr && ["adaptive_quiz", "open_answer", "past_attempts"].includes(vr.evidence_source)
        ? "Verified"
        : vr ? "Preliminary Evidence" : "Self-Reported Only";
      return {
        skill_id: sid, skill: ds.taxonomyMap[sid]?.skill || sid,
        self_reported_level: sr ? Number(sr.self_level || 0) : null,
        verified_level: vr ? Number(vr.level) : 0,
        verified_label: vr ? vr.level_label : "None",
        evidence_source: vr ? vr.evidence_source : "self_claim",
        evidence_submitted: (sr && sr.evidence_text) || (vr && vr.evidence_note) || "",
        verification_status: status,
      };
    });
    const history = (db.assessmentRecords[lid] || []).slice(0, 20);
    const base = computeBaselineProfile(ds, lid, db);
    const growth = [...base.growth_baseline];
    [...history].reverse().forEach((ar, idx) => {
      if (ar.theta != null) growth.push({ stage: `${ar.kind === "adaptive_quiz" ? "Quiz" : "Open"} #${idx + 1}`, theta: ar.theta, level: ar.level, accuracy: ar.correct_count != null && ar.total_questions ? roundTo(ar.correct_count / ar.total_questions, 2) : null });
    });
    if (!growth.length) growth.push({ stage: "Profile Created", theta: 0, level: 0, accuracy: null });
    const roleObj = ds.rolesMap[sp.target_role] || ds.rolesMap.J01;
    const avgReq = mean((roleObj.required_skills || []).map((r) => r.min_level));

    const out = {
      user_id: u.user_id, learner_id: lid,
      display_label: includePrivate ? u.full_name : `Candidate ${lid}`,
      degree_branch: sp.degree_branch, year_of_study: sp.year_of_study,
      preferred_language: sp.preferred_language, device: sp.device,
      connectivity: sp.connectivity, weekly_hours_available: sp.weekly_hours_available,
      target_role: sp.target_role, target_role_title: roleObj.title,
      bio: sp.bio, github_url: sp.github_url, portfolio_url: sp.portfolio_url,
      projects: sp.projects || [], certifications: sp.certifications || [],
      achievements: sp.achievements || [], artefacts: sp.artefacts || [],
      self_reported_skills: sp.self_reported_skills || [],
      verified_skills: Object.values(vMap).sort((a, b) => b.level - a.level || a.skill_id.localeCompare(b.skill_id)),
      skills_combined: combined, assessment_history: history,
      baseline_theta: base.global_theta, baseline_level: base.global_level, baseline_accuracy: base.accuracy,
      growth_series: growth, role_target_level: Math.round(avgReq), is_mock_seed: Boolean(sp.is_mock_seed),
    };
    if (includePrivate) {
      out.full_name = u.full_name; out.email = u.email;
      out.college_name = sp.college_name; out.college_tier = sp.college_tier; out.marks_percent = sp.marks_percent;
    }
    return out;
  }

  function offlineAiReply(ds, question, language) {
    const q = String(question || "").toLowerCase();
    if (/blind|screen|college|marks|tier|recruiter|bias/.test(q)) {
      return "**How Blind Screening Works in SkillProof:**\n- With **Blind Screening ON**, candidate APIs omit `first_name`, `gender`, `college_tier`, and `marks_percent`.\n- Recruiters shortlist purely by proven task levels, project artefacts, language preference, and growth.\n- Across the 120-learner cohort, **29/66 Tier-3 learners beat the Tier-1 average ability**.";
    }
    if (/score|fair|probe|rubric|hindi|kannada|open|anti-cheat|cheat/.test(q)) {
      return "**How Bias-Free Scoring & Anti-Cheat Work:**\n- **Adaptive Quiz (IRT-lite):** 4 alternating Python output & concept questions step difficulty using Rasch ability `θ`.\n- **Open-Answer Scorer (EN / HI / KN):** Runs **100% locally on your phone** with zero protected demographic inputs.\n- **Verified Audit:** `0.0000` variance across all 20 rows in `probe_pairs.csv`.";
    }
    if (/credential|badge|hmac|sha|tamper|verify|json/.test(q)) {
      return "**How Blind Tamper-Proof Credentials Work:**\n- SkillProof signs canonical sorted JSON with real **HMAC-SHA256** right on your device.\n- Strictly omits `college_name`, `college_tier`, `marks_percent`, `gender`, `home_language`, and `first_name`.\n- Changing even **1 character** triggers **TAMPERED**.";
    }
    if (/roadmap|gap|prereq|week|plan|resource|2g|low-data|offline/.test(q)) {
      return `**How Your Low-Data Weekly Roadmap Works:**\n- Orders prerequisites first across **${ds.taxonomyList.length} skills** using DFS topological sort.\n- Ranks **${ds.resourcesList.length} free resources** across **${ds.rolesList.length} roles (J01–J08)** within your weekly hours.\n- Toggle **2G / Low-Data Mode** inside Settings to prioritize low-data text resources.`;
    }
    if (/laptop|local|standalone|internet|wifi|phone/.test(q)) {
      return "**100% Standalone On-Device Mode Active:**\n- All 120 learners, 40 quiz items, 60 resources, HMAC-SHA256 signing, Student/Employer portals, and fairness audits run **directly inside your phone** with zero laptop, Wi-Fi, or internet needed.\n- Your progress saves locally on the device (`localStorage`).";
    }
    const prefix = language === "hi" ? "*(लोकल ऑफ़लाइन सहायक)*\n\n" : language === "kn" ? "*(ಸ್ಥಳೀಯ ಆಫ್‌ಲೈನ್ ಸಹಾಯಕ)*\n\n" : "";
    return `${prefix}**I'm SkillProof AI (Local On-Device Helper).** Ask me about:\n- **Blind screening** & hidden-talent stats\n- **Adaptive scoring & fairness** (EN / HI / KN)\n- **Prerequisite roadmaps** & **2G / Low-Data Mode**\n- **HMAC-SHA256 tamper-proof credentials**\n- **Running locally without a laptop**`;
  }

  // =========================================================================
  // Router — Matches Every FastAPI /api/* Route
  // =========================================================================
  function jsonRes(body, status = 200) {
    return new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  }

  async function handleRequest(rawPathAndQuery, init = {}) {
    const ds = await ensureDataset();
    const db = loadDb(ds);
    const u = new URL(rawPathAndQuery, "http://local.skillproof");
    const pathname = u.pathname;
    const qp = u.searchParams;
    const method = String(init.method || "GET").toUpperCase();
    let body = {};
    if (init.body) {
      try { body = typeof init.body === "string" ? JSON.parse(init.body) : init.body; } catch (_) { body = {}; }
    }
    const user = getAuthUser(db, init.headers);

    // Health & Meta & Public Summary
    if (pathname === "/api/health" && method === "GET") {
      return jsonRes({
        status: "ok", app: "SkillProof", team: "CyberSpade (CB26-060)", offline_mode: true, local_device: true,
        datasets: {
          skills: ds.taxonomyList.length, roles: ds.rolesList.length, learners: ds.learnersList.length,
          past_attempts: ds.pastAttemptsCount, items: ds.itemsList.length, prompts: Object.keys(ds.promptsMap).length,
          sample_answers: ds.sampleAnswersList.length, resources: ds.resourcesList.length,
          recruiter_queries: ds.queriesList.length, probe_pairs: ds.probeList.length,
        },
      });
    }

    if (pathname === "/api/meta" && method === "GET") {
      const demos = {};
      for (const row of ds.sampleAnswersList) {
        if (row.human_score_0_to_4 >= 1 && row.human_score_0_to_4 <= 4) {
          ((demos[row.prompt_id] || (demos[row.prompt_id] = {}))[row.language] || (demos[row.prompt_id][row.language] = [])).push({
            answer_id: row.answer_id, human_score: row.human_score_0_to_4,
            label: `${row.language.toUpperCase()} · L${row.human_score_0_to_4} (${row.answer_id})`,
            answer_text: row.answer_text,
          });
        }
      }
      const { points, ...insights } = computeCohortHiddenTalent(ds, db);
      return jsonRes({
        levels: [0, 1, 2, 3, 4].map((level) => ({ level, label: LEVEL_LABELS[level], description: LEVEL_DESCRIPTIONS[level] })),
        skills: ds.taxonomyList, roles: ds.rolesList,
        prompts: Object.entries(ds.promptsMap).map(([pid, enText]) => ({ prompt_id: pid, text: PROMPT_TRANSLATIONS[pid] || { en: enText }, demos: demos[pid] || {} })),
        recruiter_queries: ds.queriesList,
        languages: [
          { code: "en", label: "English", speech_locale: "en-IN" },
          { code: "hi", label: "हिन्दी (Hindi)", speech_locale: "hi-IN" },
          { code: "kn", label: "ಕನ್ನಡ (Kannada)", speech_locale: "kn-IN" },
        ],
        cohort_insights: insights,
      });
    }

    if (pathname === "/api/public/summary" && method === "GET") {
      const insights = computeCohortHiddenTalent(ds, db);
      return jsonRes({
        total_learners: Object.keys(db.studentProfiles).length,
        total_employers: Object.keys(db.employerProfiles).length,
        active_opportunities: Object.values(db.opportunities).filter((o) => o.status === "active").length,
        total_applications: Object.keys(db.applications).length,
        tier3_beating_tier1_avg: insights.tier3_beating_tier1_avg,
        tier3_total: insights.tier3_total,
        hidden_talent_count: insights.hidden_talent_count,
        spotlights: insights.spotlights,
      });
    }

    // Learners
    if (pathname === "/api/learners" && method === "GET") {
      const blind = String(qp.get("blind") || "false").toLowerCase() === "true";
      const list = ds.learnersList.map((l) => {
        const item = {
          learner_id: l.learner_id,
          display_label: blind ? `Candidate ${l.learner_id}` : `${l.learner_id} - ${l.first_name}`,
          preferred_language: l.preferred_language, device: l.device, connectivity: l.connectivity,
          weekly_hours_available: l.weekly_hours_available, target_role: l.target_role,
          target_role_title: ds.rolesMap[l.target_role]?.title || l.target_role,
          claimed_count: (l.claimed_skills || []).length, artefact_count: (l.artefacts || []).length,
        };
        if (!blind) { item.first_name = l.first_name; item.gender = l.gender; item.college_tier = l.college_tier; item.marks_percent = l.marks_percent; }
        return item;
      });
      return jsonRes({ count: list.length, blind, learners: list });
    }

    const learnerMatch = pathname.match(/^\/api\/learners\/([^/]+)$/);
    if (learnerMatch && method === "GET") {
      const lid = decodeURIComponent(learnerMatch[1]);
      const learner = getLearnerAny(ds, db, lid);
      if (!learner) return jsonRes({ detail: `Learner '${lid}' not found.` }, 404);
      const sesId = qp.get("session_id");
      let ses = sesId ? sessions.get(sesId) : null;
      if (ses && ses.learner_id !== lid) ses = null;
      const blind = String(qp.get("blind") || "false").toLowerCase() === "true";
      const profile = {
        learner_id: lid, display_label: blind ? `Candidate ${lid}` : `${learner.first_name} (${lid})`,
        preferred_language: learner.preferred_language, device: learner.device, connectivity: learner.connectivity,
        weekly_hours_available: learner.weekly_hours_available, target_role: learner.target_role,
        target_role_title: ds.rolesMap[learner.target_role]?.title || learner.target_role,
        claimed_skills: learner.claimed_skills || [], artefacts: learner.artefacts || [],
        baseline: computeBaselineProfile(ds, lid, db),
        claimed_vs_proven: buildClaimedVsProven(ds, db, lid, ses),
      };
      if (!blind) { profile.first_name = learner.first_name; profile.gender = learner.gender; profile.college_tier = learner.college_tier; profile.marks_percent = learner.marks_percent; }
      return jsonRes(profile);
    }

    // Assessment RBAC helper
    const checkAssessRbac = (lid) => {
      if (user && user.role === "employer") return "Access denied: Employers cannot modify student assessments.";
      if (user && user.role === "student" && user.learner_id && lid !== user.learner_id) return "Access denied: You can only complete assessments for your own account.";
      return null;
    };

    if (pathname === "/api/assess/start" && method === "POST") {
      const err = checkAssessRbac(body.learner_id);
      if (err) return jsonRes({ detail: err }, 403);
      const learner = getLearnerAny(ds, db, body.learner_id);
      if (!learner) return jsonRes({ detail: `Unknown learner_id: ${body.learner_id}` }, 404);
      const base = computeBaselineProfile(ds, body.learner_id, db);
      const startTheta = roundTo(Math.max(-1, Math.min(1, base.global_theta * 0.4)), 2);
      const sid = `SES-${randHex(4).toUpperCase()}`;
      const ses = {
        session_id: sid, learner_id: body.learner_id, target_role: learner.target_role,
        language: body.language === "hi" || body.language === "kn" ? body.language : "en",
        total_questions: Math.max(1, Math.min(8, Number(body.total_questions || 4))),
        theta: startTheta, initial_theta: startTheta,
        theta_history: [{ step: 0, label: "Start", theta: startTheta, difficulty: startTheta, correct: null }],
        asked_ids: [], asked_skills: [], responses: [], open_result: null, anti_cheat_signals: [], skill_updates: {},
      };
      const first = pickNextItem(ds, ses);
      ses.current_item_id = first.item_id;
      ses.asked_ids.push(first.item_id); ses.asked_skills.push(first.skill_id);
      sessions.set(sid, ses);
      return jsonRes({
        session_id: sid, learner_id: body.learner_id, language: ses.language,
        question_number: 1, total_questions: ses.total_questions, theta: ses.theta,
        current_level_estimate: thetaToLevel(ses.theta), current_level_label: LEVEL_LABELS[thetaToLevel(ses.theta)],
        difficulty_history: ses.theta_history, item: formatItem(ds, first, ses.language),
      });
    }

    if (pathname === "/api/assess/next" && method === "POST") {
      const ses = sessions.get(body.session_id);
      if (!ses) return jsonRes({ detail: `Unknown session_id: ${body.session_id}` }, 400);
      const err = checkAssessRbac(ses.learner_id);
      if (err) return jsonRes({ detail: err }, 403);
      const item = ds.itemsMap[body.item_id];
      if (!item || ses.current_item_id !== body.item_id) return jsonRes({ detail: `Expected item ${ses.current_item_id}` }, 400);
      const sec = Math.max(0, Number(body.seconds_taken || 0));
      const norm = (v) => String(v ?? "").trim().toLowerCase().replace(/\s+/g, " ");
      const correct = norm(body.answer) === norm(item.answer_key);
      const oldTheta = ses.theta;
      const pExp = sigmoid(oldTheta - item.difficulty);
      const newTheta = roundTo(Math.max(-2.2, Math.min(2.4, oldTheta + 0.85 * ((correct ? 1 : 0) - pExp))), 2);
      const flags = [];
      if (sec < 3) flags.push({ code: "IMPOSSIBLY_FAST", severity: "critical", label: "Fast Response (<3s)", detail: `Item ${item.item_id} answered in ${sec.toFixed(1)}s (< 3.0s threshold).` });
      else if (sec < 6) flags.push({ code: "RUSHED_PACE", severity: "warning", label: "Rushed Pace (<6s)", detail: `Item ${item.item_id} answered in ${sec.toFixed(1)}s; check comprehension.` });
      flags.forEach((f) => ses.anti_cheat_signals.push(f));
      const stepNum = ses.responses.length + 1;
      const rec = { step: stepNum, item_id: item.item_id, skill_id: item.skill_id, skill: ds.taxonomyMap[item.skill_id]?.skill || item.skill_id, difficulty: roundTo(item.difficulty, 2), answer_given: String(body.answer), correct_answer: item.answer_key, correct, seconds_taken: roundTo(sec, 1), theta_before: oldTheta, theta_after: newTheta, flags };
      ses.responses.push(rec); ses.theta = newTheta;
      ses.theta_history.push({ step: stepNum, label: `Q${stepNum} (${item.item_id})`, theta: newTheta, difficulty: roundTo(item.difficulty, 2), correct, seconds_taken: roundTo(sec, 1) });
      let skLvl = thetaToLevel(newTheta);
      if (correct && item.difficulty >= 0.2) skLvl = Math.max(skLvl, 3);
      else if (correct) skLvl = Math.max(skLvl, 2);
      else if (!correct && item.difficulty <= -0.5) skLvl = Math.min(skLvl, 1);
      const skResps = ses.responses.filter((r) => r.skill_id === item.skill_id);
      ses.skill_updates[item.skill_id] = {
        skill_id: item.skill_id, skill: ds.taxonomyMap[item.skill_id]?.skill || item.skill_id,
        level: skLvl, level_label: LEVEL_LABELS[skLvl], theta: newTheta,
        attempts: skResps.length, accuracy: roundTo(skResps.filter((r) => r.correct).length / skResps.length, 2),
        evidence_source: "adaptive_quiz",
      };
      let completed = stepNum >= ses.total_questions;
      let nextItemPayload = null;
      if (!completed) {
        const nxt = pickNextItem(ds, ses);
        if (nxt) { ses.current_item_id = nxt.item_id; ses.asked_ids.push(nxt.item_id); ses.asked_skills.push(nxt.skill_id); nextItemPayload = formatItem(ds, nxt, ses.language); }
        else { completed = true; ses.current_item_id = null; }
      } else ses.current_item_id = null;

      const antiCheat = evalAntiCheat(ds, db, ses);
      const est = thetaToLevel(newTheta);
      const out = {
        session_id: body.session_id, completed, last_response: rec, theta: newTheta,
        current_level_estimate: est, current_level_label: LEVEL_LABELS[est],
        question_number: completed ? stepNum : stepNum + 1, total_questions: ses.total_questions,
        difficulty_history: ses.theta_history, next_item: nextItemPayload, anti_cheat: antiCheat,
      };
      if (completed) {
        out.claimed_vs_proven = buildClaimedVsProven(ds, db, ses.learner_id, ses);
        out.correct_count = ses.responses.filter((r) => r.correct).length;
        persistVerifiedAndRecord(db, ses.learner_id, {
          kind: "adaptive_quiz", language: ses.language, level: est, level_label: LEVEL_LABELS[est],
          theta: newTheta, anti_cheat_status: antiCheat.status, skill_updates: ses.skill_updates,
          correct_count: out.correct_count, total_questions: ses.total_questions,
        });
      }
      return jsonRes(out);
    }

    if (pathname === "/api/assess/open" && method === "POST") {
      const err = checkAssessRbac(body.learner_id);
      if (err) return jsonRes({ detail: err }, 403);
      if (!getLearnerAny(ds, db, body.learner_id)) return jsonRes({ detail: `Learner '${body.learner_id}' not found.` }, 404);
      const scored = scoreOpenAnswer(body.answer_text, body.prompt_id, body.language);
      const ses = body.session_id ? sessions.get(body.session_id) : null;
      const skillUpdates = {};
      for (const sk of PROMPT_SKILL_MAP[scored.prompt_id] || []) {
        const upd = { skill_id: sk, skill: ds.taxonomyMap[sk]?.skill || sk, level: scored.score_0_to_4, level_label: scored.level_label, theta: roundTo(-1.1 + 0.72 * scored.score_0_to_4, 3), attempts: 1, accuracy: null, evidence_source: "open_answer" };
        skillUpdates[sk] = upd;
        if (ses && ses.learner_id === body.learner_id) {
          ses.open_result = scored;
          if (!ses.skill_updates[sk] || upd.level > ses.skill_updates[sk].level) ses.skill_updates[sk] = upd;
        }
      }
      const antiCheat = ses && ses.learner_id === body.learner_id
        ? evalAntiCheat(ds, db, ses)
        : { status: scored.anti_cheat_flags.length ? "REVIEW" : "VERIFIED", signals: scored.anti_cheat_flags, summary: scored.anti_cheat_flags.length ? `${scored.anti_cheat_flags.length} signal(s) noted.` : "No originality anomalies detected in open answer." };
      persistVerifiedAndRecord(db, body.learner_id, {
        kind: "open_answer", language: scored.detected_language, level: scored.score_0_to_4, level_label: scored.level_label,
        theta: roundTo(-1.1 + 0.72 * scored.score_0_to_4, 3), anti_cheat_status: antiCheat.status,
        skill_updates: skillUpdates, prompt_id: scored.prompt_id, reasons: scored.reasons,
      });
      return jsonRes({
        ...scored, learner_id: body.learner_id, session_id: body.session_id || null,
        mapped_skills: (PROMPT_SKILL_MAP[scored.prompt_id] || []).map((sk) => ({ skill_id: sk, skill: ds.taxonomyMap[sk]?.skill || sk })),
        anti_cheat: antiCheat, claimed_vs_proven: buildClaimedVsProven(ds, db, body.learner_id, ses),
      });
    }

    // Roadmap
    if (pathname === "/api/roadmap" && method === "GET") {
      try {
        return jsonRes(buildRoadmap(ds, db, qp.get("learner_id"), qp.get("role_id"), String(qp.get("low_data")) === "true", qp.get("session_id")));
      } catch (e) { return jsonRes({ detail: e.message }, 404); }
    }
    if (pathname === "/api/roadmap/csv" && method === "GET") {
      const rm = buildRoadmap(ds, db, qp.get("learner_id"), qp.get("role_id"), String(qp.get("low_data")) === "true", qp.get("session_id"));
      return new Response("\ufeff" + roadmapToCsv(rm), { status: 200, headers: { "Content-Type": "text/csv; charset=utf-8" } });
    }

    // Credentials
    if (pathname === "/api/credential/issue" && method === "POST") {
      const learner = getLearnerAny(ds, db, body.learner_id);
      if (!learner) return jsonRes({ detail: `Learner '${body.learner_id}' not found.` }, 404);
      let ses = body.session_id ? sessions.get(body.session_id) : null;
      if (ses && ses.learner_id !== body.learner_id) ses = null;
      const roleId = ds.rolesMap[body.role_id] ? body.role_id : learner.target_role;
      const cmp = buildClaimedVsProven(ds, db, body.learner_id, ses);
      const proven = cmp.filter((r) => r.proven_level > 0).map((r) => ({ skill_id: r.skill_id, skill: r.skill, level: r.proven_level, level_label: r.proven_label, evidence_source: r.evidence_source }));
      const openRes = ses ? ses.open_result : null;
      const ac = ses ? evalAntiCheat(ds, db, ses).status : "VERIFIED";
      return jsonRes({ credential: issueCredential(body.learner_id, roleId, ds.rolesMap[roleId].title, proven, openRes ? openRes.score_0_to_4 : null, ac, openRes ? openRes.detected_language : null) });
    }
    if (pathname === "/api/credential/verify" && method === "POST") {
      return jsonRes(verifyCredential(body.credential_json));
    }

    // Recruiter Discovery & Fairness Audit
    if (pathname === "/api/recruiter/discover" && method === "GET") {
      return jsonRes(discoverLearners(ds, db, qp));
    }
    if (pathname === "/api/fairness/run" && method === "GET") {
      return jsonRes(runFairnessAudit(ds, db));
    }
    if (pathname === "/api/fairness/csv" && method === "GET") {
      const audit = runFairnessAudit(ds, db);
      return new Response("\ufeff" + auditToCsv(audit, qp.get("section") || "all"), { status: 200, headers: { "Content-Type": "text/csv; charset=utf-8" } });
    }

    // AI Assistant (on-device helper)
    if (pathname === "/api/ai/status" && method === "GET") {
      return jsonRes({
        live_gemini: false, api_key_configured: false, langchain_installed: false, model: "local-on-device",
        provider: "offline_fallback", privacy_note: "Runs 100% on your phone. Zero data leaves this device.",
        suggestions: ["How does blind screening work?", "How is my skill scored without bias?", "Explain HMAC-SHA256 credentials", "Can this run without a laptop?"],
      });
    }
    if (pathname === "/api/ai/ask" && method === "POST") {
      return jsonRes({
        reply: offlineAiReply(ds, body.question, body.language || "en"),
        provider: "offline_fallback", model: "local-on-device", live_gemini: false,
        notice: "On-device local helper active — zero laptop or internet needed.",
      });
    }

    // Auth
    if (pathname === "/api/auth/login" && method === "POST") {
      const uFound = findUserByEmail(db, body.email);
      if (!uFound || !verifyPassword(body.password, uFound.password_hash)) return jsonRes({ detail: "Invalid email or password." }, 401);
      const token = randHex(24);
      db.sessions[token] = { user_id: uFound.user_id, role: uFound.role, created_at: utcNowIso() };
      saveDb(db);
      const sp = uFound.role === "student" ? db.studentProfiles[uFound.user_id] : null;
      return jsonRes({ token, user: { user_id: uFound.user_id, email: uFound.email, role: uFound.role, full_name: uFound.full_name, learner_id: sp ? sp.learner_id : null } });
    }
    if (pathname === "/api/auth/student/register" && method === "POST") {
      const email = String(body.email || "").trim().toLowerCase();
      if (!email.includes("@")) return jsonRes({ detail: "Please enter a valid email address." }, 400);
      if (findUserByEmail(db, email)) return jsonRes({ detail: "An account with this email already exists." }, 409);
      const uid = `STU-${randHex(4).toUpperCase()}`;
      const lid = `U${String(db.nextUserSeq++).padStart(3, "0")}`;
      const now = utcNowIso();
      db.users[uid] = { user_id: uid, email, role: "student", password_hash: hashPassword(body.password || "", randHex(4)), full_name: String(body.full_name || "Student").trim(), created_at: now };
      db.studentProfiles[uid] = {
        user_id: uid, learner_id: lid, college_name: body.college_name || "", college_tier: body.college_tier || "Tier 3",
        degree_branch: body.degree_branch || "", year_of_study: body.year_of_study || "", marks_percent: body.marks_percent ?? null,
        preferred_language: body.preferred_language || "English", device: body.device || "phone", connectivity: body.connectivity || "patchy",
        weekly_hours_available: Number(body.weekly_hours_available || 6), target_role: body.target_role || "J01",
        bio: "", github_url: "", portfolio_url: "", projects: [], certifications: [], achievements: [], self_reported_skills: [], artefacts: [], is_mock_seed: false,
      };
      const token = randHex(24);
      db.sessions[token] = { user_id: uid, role: "student", created_at: now };
      saveDb(db);
      return jsonRes({ token, user: { user_id: uid, email, role: "student", full_name: db.users[uid].full_name, learner_id: lid } });
    }
    if (pathname === "/api/auth/employer/register" && method === "POST") {
      const email = String(body.email || "").trim().toLowerCase();
      if (!email.includes("@")) return jsonRes({ detail: "Please enter a valid email address." }, 400);
      if (findUserByEmail(db, email)) return jsonRes({ detail: "An account with this email already exists." }, 409);
      const uid = `EMP-${randHex(4).toUpperCase()}`;
      const now = utcNowIso();
      db.users[uid] = { user_id: uid, email, role: "employer", password_hash: hashPassword(body.password || "", randHex(4)), full_name: String(body.full_name || "Recruiter").trim(), created_at: now };
      db.employerProfiles[uid] = { user_id: uid, company_name: body.company_name || "Company", designation: body.designation || "", company_website: body.company_website || "", location: body.location || "" };
      const token = randHex(24);
      db.sessions[token] = { user_id: uid, role: "employer", created_at: now };
      saveDb(db);
      return jsonRes({ token, user: { user_id: uid, email, role: "employer", full_name: db.users[uid].full_name, learner_id: null } });
    }
    if (pathname === "/api/auth/logout" && method === "POST") {
      if (user) { delete db.sessions[user.token]; saveDb(db); }
      return jsonRes({ status: "signed_out" });
    }
    if (pathname === "/api/auth/me" && method === "GET") {
      if (!user) return jsonRes({ detail: "Not authenticated" }, 401);
      const { token, ...pub } = user;
      return jsonRes({ user: pub });
    }
    if (pathname === "/api/auth/forgot-password" && method === "POST") {
      const uFound = findUserByEmail(db, body.email);
      if (!uFound) return jsonRes({ message: "If that account exists, a reset code has been generated.", demo_only: true, demo_reset_code: null });
      const code = String(Math.floor(100000 + Math.random() * 900000));
      db.resets[uFound.email] = { code, expires_at: new Date(Date.now() + 20 * 60000).toISOString() };
      saveDb(db);
      return jsonRes({ message: "Offline on-device mode: demo reset code shown below (valid 20 minutes).", demo_only: true, demo_reset_code: code, expires_at: db.resets[uFound.email].expires_at });
    }
    if (pathname === "/api/auth/reset-password" && method === "POST") {
      const email = String(body.email || "").trim().toLowerCase();
      const rst = db.resets[email];
      const uFound = findUserByEmail(db, email);
      if (!rst || !uFound || rst.code !== String(body.code || "").trim()) return jsonRes({ detail: "Invalid or expired reset code." }, 400);
      uFound.password_hash = hashPassword(body.new_password || "", randHex(4));
      delete db.resets[email]; saveDb(db);
      return jsonRes({ status: "password_reset", message: "Password updated. You can now log in with your new password." });
    }

    // Student Portal
    if (pathname.startsWith("/api/student/")) {
      if (!user || user.role !== "student") return jsonRes({ detail: "Student sign-in required." }, 401);
      const sp = db.studentProfiles[user.user_id];
      const lid = sp.learner_id;

      if (pathname === "/api/student/dashboard" && method === "GET") {
        const profile = buildStudentPayload(ds, db, user.user_id, true);
        const apps = Object.values(db.applications).filter((a) => a.student_user_id === user.user_id).map((a) => {
          const o = db.opportunities[a.opportunity_id] || {};
          return { ...a, title: o.title || "", company_name: o.company_name || "", deadline: o.deadline || "" };
        }).sort((a, b) => (b.updated_at || "").localeCompare(a.updated_at || ""));
        const fb = db.feedback.filter((f) => f.learner_id === lid);
        return jsonRes({
          profile, roadmap: buildRoadmap(ds, db, lid, profile.target_role, false, null),
          completed_milestones: db.completedMilestones[user.user_id] || [],
          applications: apps, feedback: fb, application_statuses: [...APPLICATION_STATUSES],
        });
      }
      if (pathname === "/api/student/profile" && method === "PUT") {
        if (body.full_name) db.users[user.user_id].full_name = String(body.full_name).trim();
        for (const k of ["college_name","degree_branch","year_of_study","preferred_language","device","connectivity","target_role","bio","github_url","portfolio_url"]) {
          if (body[k] !== undefined) sp[k] = body[k];
        }
        if (body.weekly_hours_available != null) sp.weekly_hours_available = Number(body.weekly_hours_available);
        if (Array.isArray(body.certifications)) sp.certifications = body.certifications;
        if (Array.isArray(body.achievements)) sp.achievements = body.achievements;
        if (Array.isArray(body.projects)) { sp.projects = body.projects; sp.artefacts = body.projects.map((p) => p.title).filter(Boolean); }
        if (Array.isArray(body.self_reported_skills)) sp.self_reported_skills = body.self_reported_skills;
        saveDb(db);
        return jsonRes({ status: "updated", profile: buildStudentPayload(ds, db, user.user_id, true) });
      }
      if (pathname === "/api/student/milestones/toggle" && method === "POST") {
        const list = db.completedMilestones[user.user_id] || (db.completedMilestones[user.user_id] = []);
        const key = String(body.milestone_key || "");
        const idx = list.indexOf(key);
        if (body.completed && idx < 0) list.push(key);
        else if (!body.completed && idx >= 0) list.splice(idx, 1);
        saveDb(db);
        return jsonRes({ completed_milestones: list });
      }
      if (pathname === "/api/student/opportunities" && method === "GET") {
        const vMap = db.verifiedSkills[lid] || {};
        const myApps = {};
        for (const a of Object.values(db.applications)) if (a.student_user_id === user.user_id) myApps[a.opportunity_id] = a;
        const opps = Object.values(db.opportunities).filter((o) => o.status === "active").map((o) => {
          const reqs = (o.required_skills || []).map((r) => {
            const yours = vMap[r.skill_id] ? Number(vMap[r.skill_id].level) : 0;
            return { ...r, your_verified_level: yours, met: yours >= Number(r.min_level) };
          });
          const matchPct = reqs.length ? Math.round((reqs.filter((r) => r.met).length / reqs.length) * 100) : 100;
          const app = myApps[o.opportunity_id];
          return { ...o, required_skills: reqs, match_pct: matchPct, applied: Boolean(app), application_status: app ? app.status : null };
        });
        return jsonRes({ opportunities: opps });
      }
      if (pathname === "/api/student/apply" && method === "POST") {
        const existing = Object.values(db.applications).find((a) => a.student_user_id === user.user_id && a.opportunity_id === body.opportunity_id);
        if (existing) return jsonRes({ message: "Already applied to this opportunity.", application: existing });
        const aid = `APP-${randHex(4).toUpperCase()}`;
        const now = utcNowIso();
        db.applications[aid] = { application_id: aid, opportunity_id: body.opportunity_id, student_user_id: user.user_id, learner_id: lid, cover_note: body.cover_note || "", status: "Applied", applied_at: now, updated_at: now };
        saveDb(db);
        return jsonRes({ message: "Application submitted locally!", application: db.applications[aid] });
      }
      if (pathname === "/api/student/applications" && method === "GET") {
        return jsonRes({ applications: Object.values(db.applications).filter((a) => a.student_user_id === user.user_id) });
      }
      if (pathname === "/api/student/feedback" && method === "GET") {
        return jsonRes({ feedback: db.feedback.filter((f) => f.learner_id === lid) });
      }
    }

    // Employer Portal
    if (pathname.startsWith("/api/employer/")) {
      if (!user || user.role !== "employer") return jsonRes({ detail: "Employer sign-in required." }, 401);
      const ep = db.employerProfiles[user.user_id] || {};
      const blind = String(qp.get("blind") ?? "true").toLowerCase() !== "false";

      if (pathname === "/api/employer/overview" && method === "GET") {
        const myOppIds = new Set(Object.values(db.opportunities).filter((o) => o.employer_user_id === user.user_id).map((o) => o.opportunity_id));
        const myApps = Object.values(db.applications).filter((a) => myOppIds.has(a.opportunity_id));
        const myShl = Object.values(db.shortlists).filter((s) => s.employer_user_id === user.user_id);
        const recent = myApps.slice(0, 8).map((a) => ({
          ...a, opp_title: db.opportunities[a.opportunity_id]?.title || "",
          student_name: db.users[a.student_user_id]?.full_name || a.learner_id,
        }));
        return jsonRes({
          employer: { user_id: user.user_id, full_name: user.full_name, email: user.email, company_name: ep.company_name || "", designation: ep.designation || "", company_website: ep.company_website || "", location: ep.location || "" },
          kpis: {
            total_learners: Object.keys(db.studentProfiles).length,
            active_opportunities: Object.values(db.opportunities).filter((o) => o.employer_user_id === user.user_id && o.status === "active").length,
            applications_received: myApps.length, shortlisted_candidates: myShl.length,
            pending_evaluations: myApps.filter((a) => a.status === "Applied" || a.status === "Under review").length,
          },
          recent_applications: recent,
        });
      }
      if (pathname === "/api/employer/profile" && method === "PUT") {
        if (body.full_name) db.users[user.user_id].full_name = String(body.full_name).trim();
        for (const k of ["company_name","designation","location","company_website"]) if (body[k] !== undefined) ep[k] = body[k];
        db.employerProfiles[user.user_id] = ep; saveDb(db);
        return jsonRes({ status: "updated" });
      }
      if (pathname === "/api/employer/opportunities" && method === "GET") {
        const opps = Object.values(db.opportunities).filter((o) => o.employer_user_id === user.user_id).map((o) => ({
          ...o, application_count: Object.values(db.applications).filter((a) => a.opportunity_id === o.opportunity_id).length,
        }));
        return jsonRes({ opportunities: opps });
      }
      if (pathname === "/api/employer/opportunities" && method === "POST") {
        const oid = `OPP-${randHex(4).toUpperCase()}`;
        const now = utcNowIso();
        db.opportunities[oid] = {
          opportunity_id: oid, employer_user_id: user.user_id, company_name: ep.company_name || "Company",
          title: body.title, description: body.description, required_skills: body.required_skills || [],
          preferred_projects: body.preferred_projects || "", eligibility: body.eligibility || "",
          openings: Number(body.openings || 1), deadline: body.deadline || defaultDeadline(30), status: "active", created_at: now,
        };
        saveDb(db);
        return jsonRes({ opportunity: db.opportunities[oid] });
      }
      const oppPatch = pathname.match(/^\/api\/employer\/opportunities\/([^/]+)$/);
      if (oppPatch && method === "PATCH") {
        const o = db.opportunities[decodeURIComponent(oppPatch[1])];
        if (!o) return jsonRes({ detail: "Not found" }, 404);
        if (body.status) o.status = body.status;
        saveDb(db);
        return jsonRes({ opportunity: o });
      }
      if (pathname === "/api/employer/students" && method === "GET") {
        const search = (qp.get("search") || "").trim().toLowerCase();
        const skillFilter = (qp.get("skills") || "").split(",").map((s) => s.trim().toUpperCase()).filter(Boolean);
        const minLvl = Number(qp.get("min_level") || 0);
        const hasProjects = String(qp.get("has_projects")) === "true";
        const lang = (qp.get("language") || "").trim();
        const shlSet = new Set(Object.values(db.shortlists).filter((s) => s.employer_user_id === user.user_id).map((s) => s.learner_id));
        const students = [];
        for (const sp of Object.values(db.studentProfiles)) {
          const usr = db.users[sp.user_id];
          if (lang && lang.toLowerCase() !== "all" && sp.preferred_language !== lang) continue;
          if (hasProjects && !(sp.projects && sp.projects.length)) continue;
          const vMap = db.verifiedSkills[sp.learner_id] || {};
          if (skillFilter.length && !skillFilter.every((sk) => vMap[sk] && vMap[sk].level >= minLvl)) continue;
          if (search) {
            const hay = `${sp.learner_id} ${blind ? "" : usr?.full_name || ""} ${ds.rolesMap[sp.target_role]?.title || ""} ${sp.preferred_language}`.toLowerCase();
            if (!hay.includes(search)) continue;
          }
          const top = Object.values(vMap).sort((a, b) => b.level - a.level).slice(0, 6);
          const item = {
            learner_id: sp.learner_id,
            display_label: blind ? `Candidate ${sp.learner_id}` : `${usr?.full_name || sp.learner_id} (${sp.learner_id})`,
            target_role: sp.target_role, target_role_title: ds.rolesMap[sp.target_role]?.title || sp.target_role,
            preferred_language: sp.preferred_language,
            assessment_count: (db.assessmentRecords[sp.learner_id] || []).length,
            project_count: (sp.projects || []).length,
            top_verified_skills: top,
            is_shortlisted: shlSet.has(sp.learner_id),
            is_registered: !sp.is_mock_seed,
            blind_mode: blind,
          };
          if (!blind) { item.college_name = sp.college_name; item.college_tier = sp.college_tier; item.marks_percent = sp.marks_percent; }
          students.push(item);
        }
        const limit = Number(qp.get("limit") || 40);
        return jsonRes({ total: students.length, students: students.slice(0, limit) });
      }
      const candMatch = pathname.match(/^\/api\/employer\/students\/([^/]+)$/);
      if (candMatch && method === "GET") {
        const lid = decodeURIComponent(candMatch[1]);
        const sp = findStudentProfileByLearnerId(db, lid);
        if (!sp) return jsonRes({ detail: "Candidate not found" }, 404);
        const payload = buildStudentPayload(ds, db, sp.user_id, !blind);
        const shl = Object.values(db.shortlists).find((s) => s.employer_user_id === user.user_id && s.learner_id === lid) || null;
        return jsonRes({ candidate: { ...payload, blind_mode: blind, shortlist_entry: shl } });
      }
      if (pathname === "/api/employer/shortlist" && method === "GET") {
        const list = Object.values(db.shortlists).filter((s) => s.employer_user_id === user.user_id).map((s) => {
          const sp = findStudentProfileByLearnerId(db, s.learner_id);
          const usr = sp ? db.users[sp.user_id] : null;
          const vList = Object.values(db.verifiedSkills[s.learner_id] || {}).sort((a, b) => b.level - a.level);
          const recs = db.assessmentRecords[s.learner_id] || [];
          const base = computeBaselineProfile(ds, s.learner_id, db);
          return {
            ...s,
            display_label: blind ? `Candidate ${s.learner_id}` : `${usr?.full_name || s.learner_id} (${s.learner_id})`,
            opportunity_title: s.opportunity_id && db.opportunities[s.opportunity_id] ? db.opportunities[s.opportunity_id].title : "General Pool",
            relevant_skills: vList.slice(0, 4),
            assessment_score: recs.length ? `L${recs[0].level} (live)` : `L${base.global_level} (θ=${base.global_theta})`,
            evidence_status: recs.length ? "Live Verified" : "Baseline Verified",
            application_date: s.created_at,
          };
        });
        return jsonRes({ shortlist: list });
      }
      if (pathname === "/api/employer/shortlist" && method === "POST") {
        const existing = Object.values(db.shortlists).find((s) => s.employer_user_id === user.user_id && s.learner_id === body.learner_id);
        if (existing) return jsonRes({ shortlist: existing });
        const sid = `SHL-${randHex(4).toUpperCase()}`;
        const now = utcNowIso();
        db.shortlists[sid] = { shortlist_id: sid, employer_user_id: user.user_id, learner_id: body.learner_id, opportunity_id: body.opportunity_id || null, stage: body.stage || "Shortlisted", notes: body.notes || "", created_at: now, updated_at: now };
        saveDb(db);
        return jsonRes({ shortlist: db.shortlists[sid] });
      }
      const shlDel = pathname.match(/^\/api\/employer\/shortlist\/([^/]+)$/);
      if (shlDel && method === "DELETE") {
        delete db.shortlists[decodeURIComponent(shlDel[1])]; saveDb(db);
        return jsonRes({ deleted: true });
      }
      if (pathname === "/api/employer/compare" && method === "POST") {
        const ids = (body.learner_ids || []).slice(0, 4);
        const candidates = ids.map((lid) => {
          const sp = findStudentProfileByLearnerId(db, lid);
          return sp ? { ...buildStudentPayload(ds, db, sp.user_id, !blind), blind_mode: blind } : null;
        }).filter(Boolean);
        const skSet = new Set();
        candidates.forEach((c) => (c.verified_skills || []).forEach((v) => skSet.add(v.skill_id)));
        const skillsMatrix = Array.from(skSet).sort().map((sk) => ({ skill_id: sk, skill: ds.taxonomyMap[sk]?.skill || sk }));
        return jsonRes({ candidates, skills_matrix: skillsMatrix });
      }
      if (pathname === "/api/employer/applications" && method === "GET") {
        const myOppIds = new Set(Object.values(db.opportunities).filter((o) => o.employer_user_id === user.user_id).map((o) => o.opportunity_id));
        const apps = Object.values(db.applications).filter((a) => myOppIds.has(a.opportunity_id)).map((a) => ({
          ...a,
          display_label: blind ? `Candidate ${a.learner_id}` : `${db.users[a.student_user_id]?.full_name || a.learner_id} (${a.learner_id})`,
          opp_title: db.opportunities[a.opportunity_id]?.title || "",
        }));
        return jsonRes({ statuses: [...APPLICATION_STATUSES], applications: apps });
      }
      const appPatch = pathname.match(/^\/api\/employer\/applications\/([^/]+)\/status$/);
      if (appPatch && method === "PATCH") {
        const a = db.applications[decodeURIComponent(appPatch[1])];
        if (!a) return jsonRes({ detail: "Application not found" }, 404);
        a.status = body.status; a.updated_at = utcNowIso();
        if (body.feedback_message) {
          db.feedback.unshift({
            feedback_id: `FDB-${randHex(4).toUpperCase()}`, employer_user_id: user.user_id, application_id: a.application_id,
            learner_id: a.learner_id, company_name: ep.company_name || "Company", status_context: body.status,
            rating: 4, message: body.feedback_message, created_at: utcNowIso(),
          });
        }
        saveDb(db);
        return jsonRes({ application: a });
      }
      if (pathname === "/api/employer/feedback" && method === "POST") {
        db.feedback.unshift({
          feedback_id: `FDB-${randHex(4).toUpperCase()}`, employer_user_id: user.user_id, application_id: body.application_id || null,
          learner_id: body.learner_id, company_name: ep.company_name || "Company", status_context: body.status_context || "Evaluation",
          rating: body.rating || 4, message: body.message, created_at: utcNowIso(),
        });
        saveDb(db);
        return jsonRes({ sent: true });
      }
    }

    return jsonRes({ detail: `Endpoint not found in local engine: ${method} ${pathname}` }, 404);
  }

  function resetLocalDb() {
    try {
      localStorage.removeItem(DB_KEY);
      localStorage.removeItem("skillproof_auth_token");
    } catch (_) {}
    sessions.clear();
  }

  window.SkillProofLocalEngine = {
    handleRequest,
    ensureDataset,
    resetLocalDb,
    _internal: { hmacSha256Hex, canonicalJson, scoreOpenAnswer, runFairnessAudit },
  };
})();
