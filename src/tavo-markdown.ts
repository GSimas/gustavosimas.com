// Turns Tavo's markdown into typed blocks. No DOM and no React here, so
// `npm run check:markdown` can exercise it in plain Node. Everything in the
// input was written by a language model: it is data to be checked, and the
// blocks hold nothing but strings and numbers.

export type Chart = {
  type: "bar" | "stacked" | "line" | "area" | "pie" | "donut";
  title: string;
  unit?: string;
  labels: string[];
  series: Array<{ name: string; values: number[] }>;
};
export type Align = "left" | "center" | "right" | undefined;
export type Block =
  | { type: "paragraph"; lines: string[] }
  | { type: "heading"; level: number; text: string }
  | { type: "list"; ordered: boolean; start: number; items: string[] }
  | { type: "table"; header: string[]; align: Align[]; rows: string[][] }
  | { type: "code"; language: string; text: string }
  | { type: "chart"; chart: Chart }
  | { type: "mermaid"; source: string }
  // Still arriving: the reader sees a placeholder, never half a chart.
  | { type: "pending"; what: "table" | "chart" | "mermaid" };

const FENCE = /^\s*(`{3,}|~{3,})\s*([\w-]*)/;
const HEADING = /^(#{1,6})\s+(.+?)\s*#*$/;
const ITEM = /^\s*([-*•]|(\d{1,9})[.)])\s+(.*)$/;
const RULE = /^\s*([-*_])\s*(\1\s*){2,}$/;
const MAX_MERMAID = 4_000;

const cells = (line: string) =>
  line.trim().replace(/^\|/, "").replace(/(?<!\\)\|$/, "").split(/(?<!\\)\|/).map((cell) => cell.trim().replace(/\\\|/g, "|"));
const isSeparator = (line: string | undefined, columns: number) => {
  if (!line?.includes("-") || !line.includes("|")) return false;
  const marks = cells(line);
  return marks.length === columns && marks.every((mark) => /^:?-+:?$/.test(mark));
};

export function parseMarkdown(text: string, streaming = false): Block[] {
  const lines = text.split("\n");
  // The last line may be a fence whose marker or language is still being
  // typed; showing it would flash backticks at the reader.
  if (streaming && /^\s*(`{1,2}|`{3,}[\w-]*)$/.test(lines[lines.length - 1])) lines.pop();
  const blocks: Block[] = [];
  const tableAt = (i: number) => lines[i].includes("|") && isSeparator(lines[i + 1], cells(lines[i]).length);
  const startsBlock = (i: number) =>
    !lines[i].trim() || FENCE.test(lines[i]) || HEADING.test(lines[i]) || ITEM.test(lines[i]) || RULE.test(lines[i]) || tableAt(i);

  for (let i = 0; i < lines.length; ) {
    const line = lines[i];
    if (!line.trim() || RULE.test(line)) {
      i += 1;
      continue;
    }

    const fence = line.match(FENCE);
    if (fence) {
      const [, marker, name] = fence;
      const language = name.toLowerCase();
      const body: string[] = [];
      const closes = (candidate: string) => candidate.trim().length >= marker.length && candidate.trim().split("").every((c) => c === marker[0]);
      for (i += 1; i < lines.length && !closes(lines[i]); i += 1) body.push(lines[i]);
      const open = i >= lines.length;
      i += 1;
      const source = body.join("\n");
      if (language === "chart" || language === "mermaid") {
        if (open && streaming) {
          blocks.push({ type: "pending", what: language });
          continue;
        }
        const chart = language === "chart" ? parseChart(source) : null;
        if (chart) {
          blocks.push({ type: "chart", chart });
          continue;
        }
        if (language === "mermaid" && source.trim() && source.length <= MAX_MERMAID) {
          blocks.push({ type: "mermaid", source });
          continue;
        }
      }
      blocks.push({ type: "code", language, text: source });
      continue;
    }

    const heading = line.match(HEADING);
    if (heading) {
      blocks.push({ type: "heading", level: heading[1].length, text: heading[2] });
      i += 1;
      continue;
    }

    if (tableAt(i)) {
      const header = cells(line);
      const align = cells(lines[i + 1]).map((mark): Align =>
        mark.endsWith(":") ? (mark.startsWith(":") ? "center" : "right") : mark.startsWith(":") ? "left" : undefined);
      const rows: string[][] = [];
      for (i += 2; i < lines.length && lines[i].includes("|"); i += 1) {
        const row = cells(lines[i]);
        rows.push(header.map((_, column) => row[column] ?? ""));
      }
      blocks.push({ type: "table", header, align, rows });
      continue;
    }
    // A header row whose separator hasn't fully arrived yet.
    if (streaming && line.trim().startsWith("|") && i >= lines.length - 2 && /^[\s|:-]*$/.test(lines[i + 1] ?? "")) {
      blocks.push({ type: "pending", what: "table" });
      break;
    }

    const item = line.match(ITEM);
    if (item) {
      const ordered = item[2] !== undefined;
      const items: string[] = [];
      while (i < lines.length) {
        const next = lines[i].match(ITEM);
        if (next && !RULE.test(lines[i]) && (next[2] !== undefined) === ordered) items.push(next[3]);
        else if (!lines[i].trim()) {
          // A blank line only ends the list if what follows isn't another item.
          const after = lines[i + 1]?.match(ITEM);
          if (!after || (after[2] !== undefined) !== ordered) break;
        } else if (!startsBlock(i) && /^\s/.test(lines[i])) items[items.length - 1] += ` ${lines[i].trim()}`;
        else break;
        i += 1;
      }
      blocks.push({ type: "list", ordered, start: Number(item[2] ?? 1), items });
      continue;
    }

    const paragraph = [line];
    for (i += 1; i < lines.length && !startsBlock(i); i += 1) paragraph.push(lines[i]);
    blocks.push({ type: "paragraph", lines: paragraph });
  }
  return blocks;
}

// The only chart format the client draws; the system prompt teaches the same
// one. Anything outside these bounds returns null and is shown as text.
export function parseChart(source: string): Chart | null {
  let raw: unknown;
  try {
    raw = JSON.parse(source);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object") return null;
  const { type, title, unit, labels, series } = raw as Record<string, unknown>;
  const text = (value: unknown, max: number): value is string => typeof value === "string" && !!value.trim() && value.length <= max;
  if (!["bar", "stacked", "line", "area", "pie", "donut"].includes(type as string)) return null;
  if (!text(title, 140) || (unit !== undefined && unit !== "" && !text(unit, 24))) return null;
  if (!Array.isArray(labels) || labels.length < 1 || labels.length > 24) return null;
  // Years often come as numbers.
  const names = labels.map((label) => (typeof label === "number" ? String(label) : label));
  if (!names.every((name) => text(name, 80))) return null;
  if (!Array.isArray(series) || series.length < 1 || series.length > (type === "stacked" ? 6 : 3)) return null;
  const clean: Chart["series"] = [];
  for (const entry of series) {
    if (!entry || typeof entry !== "object") return null;
    const { name, values } = entry as Record<string, unknown>;
    if (!text(name, 60) || !Array.isArray(values) || values.length !== names.length) return null;
    if (!values.every((value) => typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= 1e15)) return null;
    clean.push({ name, values });
  }
  // Slices and stacks only make sense for parts of a whole. Data that isn't
  // (negatives, nothing to add up, too many slices to tell apart) becomes bars.
  const values = clean.flatMap((entry) => entry.values);
  const parts = values.every((value) => value >= 0) && values.some((value) => value > 0);
  const drawable =
    type === "pie" || type === "donut" ? parts && clean.length === 1 && names.length >= 2 && names.length <= 6
    : type === "stacked" ? parts && clean.length > 1
    : true;
  return { type: drawable ? (type as Chart["type"]) : "bar", title, unit: unit ? (unit as string) : undefined, labels: names, series: clean };
}

// Round axis marks (0, 5, 10…) that cover every value.
export function ticks(min: number, max: number): number[] {
  const span = max - min || Math.abs(max) || 1;
  const power = 10 ** Math.floor(Math.log10(span / 3));
  const step = power * ([1, 2, 5, 10].find((factor) => factor * power >= span / 3) ?? 10);
  const first = Math.floor(min / step);
  const last = Math.max(first + 1, Math.ceil(max / step));
  return Array.from({ length: last - first + 1 }, (_, i) => Number(((first + i) * step).toPrecision(12)));
}

// Labels from the largest to the smallest total of the visible series. Ties
// keep the order the answer gave them.
export function barOrder({ labels, series }: Chart, visible: number[]): number[] {
  const total = (i: number) => visible.reduce((sum, s) => sum + series[s].values[i], 0);
  return labels.map((_, i) => i).sort((a, b) => total(b) - total(a));
}

// 1 for the largest value; equal values share a place.
export const rank = (values: number[], i: number) => 1 + values.filter((value) => value > values[i]).length;

// What screen readers hear when an answer finishes: prose stays, and drawings
// are named instead of having their source read aloud.
export function toPlainText(text: string, names: { chart: string; mermaid: string }): string {
  const plain = (value: string) => value.replace(/\*\*|\*|`|\[([^\]]+)\]\([^)]*\)/g, "$1");
  return parseMarkdown(text)
    .map((block) => {
      switch (block.type) {
        case "paragraph": return plain(block.lines.join(" "));
        case "heading": return plain(block.text);
        case "list": return plain(block.items.join("; "));
        case "table": return plain([block.header, ...block.rows].map((row) => row.join(", ")).join("; "));
        case "chart": return `${names.chart}: ${block.chart.title}`;
        case "mermaid": return names.mermaid;
        case "code": return block.text;
        default: return "";
      }
    })
    .join("\n");
}
