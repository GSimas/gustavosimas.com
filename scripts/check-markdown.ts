// Self-check for the parser and chart validator behind Tavo's rich answers.
// Run with: npm run check:markdown
import assert from "node:assert/strict";
import { barOrder, parseChart, parseMarkdown, rank, ticks, toPlainText } from "../src/tavo-markdown.ts";

const types = (text: string, streaming = false) => parseMarkdown(text, streaming).map((block) => block.type);
const chart = { type: "bar", title: "Livros", labels: [2020, "2021"], series: [{ name: "Livros", values: [1, 2] }] };
const fenced = (language: string, body: string) => `\`\`\`${language}\n${body}\n\`\`\``;

// 1. Each block is recognised, including a list right after its intro line.
const answer = `# Título\nIntro:\n- um\n- dois\n\n1. a\n\n2. b\n\n| Ano | Obra \\| nota |\n|---|--:|\n| 2020 | X |\n| 2021 |\n\n${fenced("chart", JSON.stringify(chart))}\n${fenced("mermaid", "flowchart TD\n A --> B")}\n${fenced("bibtex", "@book{x}")}\nfim`;
assert.deepEqual(types(answer), ["heading", "paragraph", "list", "list", "table", "chart", "mermaid", "code", "paragraph"]);
const table = parseMarkdown(answer).find((block) => block.type === "table");
assert.deepEqual(table, { type: "table", header: ["Ano", "Obra | nota"], align: [undefined, "right"], rows: [["2020", "X"], ["2021", ""]] });

// 2. Plain prose with a pipe or a dash isn't mistaken for a table or a rule.
assert.deepEqual(types("isto | aquilo\nsegue"), ["paragraph"]);

// 3. Invalid charts keep their original text.
const invalid = [
  "{", "null", "[]",
  JSON.stringify({ ...chart, type: "script" }),
  JSON.stringify({ ...chart, title: "" }),
  JSON.stringify({ ...chart, labels: [] }),
  JSON.stringify({ ...chart, labels: Array(25).fill("x") }),
  JSON.stringify({ ...chart, series: [{ name: "x", values: [1] }] }),
  JSON.stringify({ ...chart, series: [{ name: "x", values: [1, "2"] }] }),
  JSON.stringify({ ...chart, series: [{ name: "x", values: [1, null] }] }),
  JSON.stringify({ ...chart, series: Array(4).fill(chart.series[0]) }),
  '{"type":"bar","title":"x","labels":["a"],"series":[{"name":"x","values":[1e999]}]}',
];
for (const source of invalid) {
  assert.equal(parseChart(source), null, source);
  assert.deepEqual(parseMarkdown(fenced("chart", source)), [{ type: "code", language: "chart", text: source }]);
}
assert.deepEqual(parseChart(JSON.stringify(chart))?.labels, ["2020", "2021"]);

// 4. However the stream is cut, no half-drawn chart, raw JSON, fence or table
// row reaches the reader; once it stops for good, the text comes back.
for (let end = 1; end < answer.length; end += 1) {
  for (const block of parseMarkdown(answer.slice(0, end), true)) {
    if (block.type === "code") assert.equal(block.language, "bibtex", `cut at ${end}`);
    if (block.type === "paragraph") assert.ok(!/[`|{]/.test(block.lines.join("")), `cut at ${end}: ${block.lines}`);
  }
}
assert.deepEqual(types("```chart\n{\"type\":", true), ["pending"]);
assert.deepEqual(types("```chart\n{\"type\":"), ["code"]);

// 5. Axis marks are round and cover the data, even when it's flat.
for (const [min, max] of [[0, 7], [-3, 12], [5, 5], [0, 0], [0.01, 0.04], [1200, 98000]]) {
  const marks = ticks(min, max);
  assert.ok(marks.length >= 2 && marks.length <= 6 && marks[0] <= min && marks[marks.length - 1] >= max, `${min}..${max}: ${marks}`);
}

// 6. The screen-reader version names drawings instead of reading their source.
const spoken = toPlainText(answer, { chart: "Gráfico", mermaid: "Diagrama" });
assert.ok(spoken.includes("Gráfico: Livros") && spoken.includes("Diagrama") && !spoken.includes("-->"));

// 7. Sorting follows only the series on screen; ties share a place and keep their order.
const pair = { ...parseChart(JSON.stringify(chart))!, labels: ["a", "b", "c"], series: [{ name: "x", values: [1, 3, 3] }, { name: "y", values: [9, 0, 1] }] };
assert.deepEqual(barOrder(pair, [0]), [1, 2, 0]);
assert.deepEqual(barOrder(pair, [0, 1]), [0, 2, 1]);
assert.deepEqual([0, 1, 2].map((i) => rank(pair.series[0].values, i)), [3, 1, 1]);

// 8. Slices and stacks need parts of a whole; anything else falls back to bars.
const typed = (type: string, values: number[], count = 1) =>
  parseChart(JSON.stringify({ type, title: "x", labels: values.map((_, i) => `l${i}`), series: Array(count).fill({ name: "s", values }) }))?.type;
assert.deepEqual(["pie", "donut", "area", "line"].map((type) => typed(type, [1, 0, 2])), ["pie", "donut", "area", "line"]);
assert.equal(typed("stacked", [1, 2], 6), "stacked");
assert.equal(typed("line", [1, 2], 4), undefined);
for (const [values, count] of [[[1, -2], 1], [[0, 0], 1], [[1], 1], [[1, 1, 1, 1, 1, 1, 1], 1], [[1, 2], 2]] as Array<[number[], number]>) {
  assert.equal(typed("pie", values, count), "bar", `pie ${values} x${count}`);
}
assert.equal(typed("stacked", [1, 2]), "bar");
assert.equal(typed("stacked", [1, -2], 2), "bar");

console.log("tavo markdown: ok");
