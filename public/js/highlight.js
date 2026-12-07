const JAVA_KW = new Set(
  ("abstract assert break case catch class const continue default do else enum " +
   "extends final finally for goto if implements import instanceof interface native new " +
   "package private protected public return static strictfp super switch synchronized " +
   "this throw throws transient try volatile while boolean byte char double float " +
   "int long short void true false null").split(" ")
);

function javaTokens(line, state) {
  const tokens = [];
  let i = 0;
  const n = line.length;
  const push = (cls, text) => {
    if (!text) return;
    const prev = tokens[tokens.length - 1];
    if (prev && prev.cls === cls) prev.text += text;
    else tokens.push({ cls: cls, text: text });
  };
  const word = (from) => {
    let j = from + 1;
    while (j < n && /[A-Za-z0-9_$]/.test(line[j])) j++;
    return j;
  };

  if (state === "block") {
    const end = line.indexOf("*/");
    if (end < 0) {
      push("com", line);
      return { tokens: tokens, state: "block" };
    }
    push("com", line.slice(0, end + 2));
    i = end + 2;
    state = "";
  } else if (state === "text") {
    const end = line.indexOf('"""');
    if (end < 0) {
      push("str", line);
      return { tokens: tokens, state: "text" };
    }
    push("str", line.slice(0, end + 3));
    i = end + 3;
    state = "";
  }

  while (i < n) {
    const c = line[i];
    const nxt = line[i + 1];
    if (c === "/" && nxt === "/") {
      push("com", line.slice(i));
      break;
    }
    if (c === "/" && nxt === "*") {
      const end = line.indexOf("*/", i + 2);
      if (end < 0) {
        push("com", line.slice(i));
        return { tokens: tokens, state: "block" };
      }
      push("com", line.slice(i, end + 2));
      i = end + 2;
      continue;
    }
    if (c === '"' && line.slice(i, i + 3) === '"""') {
      const end = line.indexOf('"""', i + 3);
      if (end < 0) {
        push("str", line.slice(i));
        return { tokens: tokens, state: "text" };
      }
      push("str", line.slice(i, end + 3));
      i = end + 3;
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < n) {
        if (line[j] === "\\") { j += 2; continue; }
        if (line[j] === c) { j++; break; }
        j++;
      }
      push("str", line.slice(i, j));
      i = j;
      continue;
    }
    if (c === "@") {
      const j = word(i);
      push("ann", line.slice(i, j));
      i = j;
      continue;
    }
    if (/[0-9]/.test(c) || (c === "." && nxt && /[0-9]/.test(nxt))) {
      let j = i + 1;
      while (j < n && /[0-9a-fA-FxX._]/.test(line[j])) j++;
      if (j < n && /[lLfFdD]/.test(line[j])) j++;
      push("num", line.slice(i, j));
      i = j;
      continue;
    }
    if (/[A-Za-z_$]/.test(c)) {
      const j = word(i - 1);
      const text = line.slice(i, j);
      let k = j;
      while (k < n && (line[k] === " " || line[k] === "\t")) k++;
      let cls = "var";
      if (JAVA_KW.has(text)) cls = "kw";
      else if (line[k] === "(") cls = "fn";
      else if (/^[A-Z]/.test(text)) cls = "type";
      push(cls, text);
      i = j;
      continue;
    }
    push("", c);
    i++;
  }
  return { tokens: tokens, state: "" };
}
