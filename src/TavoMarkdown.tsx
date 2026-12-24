import { Fragment, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { ArrowDownWideNarrow, Check, Copy } from "lucide-react";
import type { Language } from "./content";
import { barOrder, parseMarkdown, rank, ticks, type Align, type Chart } from "./tavo-markdown";

// Draws Tavo's answers. Text becomes React nodes and diagrams become <img>,
// so nothing the model writes is ever parsed as HTML by this page.

type Navigate = (path: string) => void;

const copy = {
  pt: {
    copy: "Copiar",
    copied: "Copiado",
    table: "Tabela",
    code: "Bloco de código",
    data: "Ver dados em tabela",
    source: "Ver diagrama como texto",
    diagram: "Diagrama",
    bar: "Gráfico de barras",
    stacked: "Gráfico de barras empilhadas",
    line: "Gráfico de linhas",
    area: "Gráfico de área",
    pie: "Gráfico de pizza",
    donut: "Gráfico de rosca",
    total: "total",
    category: "Item",
    explore: "Use as setas para percorrer os valores.",
    series: "Séries visíveis",
    sort: "Ordenar por valor",
    rank: (place: number, total: number) => `${place}º de ${total}`,
    failed: "Não consegui desenhar este bloco. Aqui está o texto original:",
    pending: { table: "Montando a tabela…", chart: "Desenhando o gráfico…", mermaid: "Desenhando o diagrama…" },
  },
  en: {
    copy: "Copy",
    copied: "Copied",
    table: "Table",
    code: "Code block",
    data: "View data as a table",
    source: "View diagram as text",
    diagram: "Diagram",
    bar: "Bar chart",
    stacked: "Stacked bar chart",
    line: "Line chart",
    area: "Area chart",
    pie: "Pie chart",
    donut: "Donut chart",
    total: "total",
    category: "Item",
    explore: "Use the arrow keys to go through the values.",
    series: "Visible series",
    sort: "Sort by value",
    rank: (place: number, total: number) => `#${place} of ${total}`,
    failed: "I couldn't draw this block. Here is the original text:",
    pending: { table: "Building the table…", chart: "Drawing the chart…", mermaid: "Drawing the diagram…" },
  },
};
type Copy = (typeof copy)["pt"];

export function TavoMarkdown({ text, streaming, language, navigate }: { text: string; streaming: boolean; language: Language; navigate: Navigate }) {
  const t = copy[language];
  return parseMarkdown(text, streaming).map((block, index) => {
    switch (block.type) {
      case "heading": {
        const Tag = block.level <= 2 ? "h3" : "h4";
        return <Tag key={index}>{inline(block.text, navigate)}</Tag>;
      }
      case "list": {
        const items = block.items.map((item, i) => <li key={i}>{inline(item, navigate)}</li>);
        return block.ordered ? <ol key={index} start={block.start}>{items}</ol> : <ul key={index}>{items}</ul>;
      }
      case "table":
        return (
          <Table
            key={index}
            label={t.table}
            header={block.header.map((cell) => inline(cell, navigate))}
            align={block.align}
            rows={block.rows.map((row) => row.map((cell) => inline(cell, navigate)))}
          />
        );
      case "code":
        // Only a chart or diagram that failed its checks lands here by name.
        return <Code key={index} t={t} text={block.text} language={block.language} failed={!streaming && /^(chart|mermaid)$/.test(block.language)} />;
      case "chart":
        return <ChartFigure key={index} t={t} chart={block.chart} language={language} />;
      case "mermaid":
        return <Diagram key={index} t={t} source={block.source} />;
      case "pending":
        return <p key={index} className="tavo-pending">{t.pending[block.what]}</p>;
      default:
        return (
          <p key={index}>
            {block.lines.map((line, i) => (
              <Fragment key={i}>
                {i > 0 && <br />}
                {inline(line, navigate)}
              </Fragment>
            ))}
          </p>
        );
    }
  });
}

function inline(text: string, navigate: Navigate): ReactNode[] {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*\s][^*]*\*|\[[^\]]+\]\([^)\s]+\))/g);
  return parts.map((part, i) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) return <code key={i}>{part.slice(1, -1)}</code>;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) return <em key={i}>{part.slice(1, -1)}</em>;
    const link = part.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
    if (link) {
      const [, label, href] = link;
      // Internal routes go through the SPA router, so following one doesn't
      // reload the page and cut off a reply that is still streaming.
      if (/^\/(curriculo|criacoes)?$/.test(href)) {
        return (
          <a key={i} href={href} onClick={(event) => { event.preventDefault(); navigate(href); }}>{label}</a>
        );
      }
      if (/^(https?:\/\/|mailto:)/i.test(href)) {
        return <a key={i} href={href} target="_blank" rel="noopener noreferrer nofollow">{label}</a>;
      }
      return label;
    }
    return part;
  });
}

// Wide content scrolls inside its own box; tabIndex lets the keyboard do it.
function Table({ label, header, align = [], rows }: { label: string; header: ReactNode[]; align?: Align[]; rows: ReactNode[][] }) {
  return (
    <div className="tavo-scroll" role="group" aria-label={label} tabIndex={0}>
      <table>
        <thead>
          <tr>{header.map((cell, i) => <th key={i} scope="col" style={{ textAlign: align[i] }}>{cell}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, r) => <tr key={r}>{row.map((cell, i) => <td key={i} style={{ textAlign: align[i] }}>{cell}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}

function Code({ t, text, language, failed = false }: { t: Copy; text: string; language: string; failed?: boolean }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);
  return (
    <>
      {failed && <p className="tavo-note">{t.failed}</p>}
      <div className="tavo-code">
        <div>
          <span>{language}</span>
          <button type="button" onClick={() => navigator.clipboard?.writeText(text).then(() => setCopied(true), () => {})}>
            {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
            <span aria-live="polite">{copied ? t.copied : t.copy}</span>
          </button>
        </div>
        <pre className="tavo-scroll" role="group" aria-label={t.code} tabIndex={0}><code>{text}</code></pre>
      </div>
    </>
  );
}

function ChartFigure({ t, chart, language }: { t: Copy; chart: Chart; language: Language }) {
  const [active, setActive] = useState<number | null>(null);
  const [hidden, setHidden] = useState<number[]>([]);
  const [sorted, setSorted] = useState(false);
  const locale = language === "pt" ? "pt-BR" : "en";
  const format = (value: number) => value.toLocaleString(locale, { maximumFractionDigits: 2 });
  const percent = (part: number, whole: number) => (whole ? part / whole : 0).toLocaleString(locale, { style: "percent", maximumFractionDigits: 1 });
  const isBar = chart.type === "bar" || chart.type === "stacked";
  const isPie = chart.type === "pie" || chart.type === "donut";
  const visible = chart.series.map((_, s) => s).filter((s) => !hidden.includes(s));
  const byValue = barOrder(chart, visible);
  const original = chart.labels.map((_, i) => i);
  const order = isBar && sorted ? byValue : original;
  const Plot = isPie ? Slices : isBar ? Bars : Lines;

  // What the numbers on screen don't say: a part's share, a bar's place, a point's change.
  const note = (s: number, i: number) => {
    const { values } = chart.series[s];
    if (isPie) return `(${percent(values[i], sum(values))})`;
    if (chart.type === "stacked") return `(${percent(values[i], sum(visible.map((other) => chart.series[other].values[i])))})`;
    if (isBar) return values.length > 2 ? `(${t.rank(rank(values, i), values.length)})` : "";
    if (i === 0) return "";
    const change = values[i] - values[i - 1];
    return `(${change > 0 ? "+" : ""}${format(change)} vs. ${chart.labels[i - 1]})`;
  };
  const tip = (i: number) => (
    <span className="tavo-tip">
      <strong>{chart.labels[i]}</strong>
      {visible.map((s) => (
        <span key={s} data-series={s}>
          <b>{format(chart.series[s].values[i])}</b> {chart.series.length > 1 && chart.series[s].name} <small>{note(s, i)}</small>
        </span>
      ))}
    </span>
  );

  const onKeyDown = (event: KeyboardEvent) => {
    const at = active === null ? -1 : order.indexOf(active);
    const last = order.length - 1;
    const to = { ArrowRight: at + 1, ArrowDown: at + 1, ArrowLeft: at - 1, ArrowUp: at - 1, Home: 0, End: last }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    setActive(order[Math.min(last, Math.max(0, to))]);
  };

  return (
    <figure className="tavo-chart">
      <figcaption>{chart.title}{chart.unit && <small> ({chart.unit})</small>}</figcaption>
      {(chart.series.length > 1 || (isBar && byValue.some((i, at) => i !== at))) && (
        <div className="tavo-chart-tools">
          {chart.series.length > 1 && (
            <div className="tavo-legend" role="group" aria-label={t.series}>
              {chart.series.map((series, s) => {
                const on = visible.includes(s);
                return (
                  <button
                    key={s}
                    type="button"
                    data-series={s}
                    aria-pressed={on}
                    disabled={on && visible.length === 1}
                    onClick={() => setHidden(on ? [...hidden, s] : hidden.filter((other) => other !== s))}
                  >
                    {series.name}
                  </button>
                );
              })}
            </div>
          )}
          {isBar && byValue.some((i, at) => i !== at) && (
            <button type="button" className="tavo-sort" aria-pressed={sorted} onClick={() => setSorted(!sorted)}>
              <ArrowDownWideNarrow size={14} aria-hidden="true" /> {t.sort}
            </button>
          )}
        </div>
      )}
      {/* One tab stop; the arrows walk the values and the live region says them. */}
      <div
        className="tavo-explore"
        role="group"
        tabIndex={0}
        aria-label={`${t[chart.type]}: ${chart.title}. ${t.explore}`}
        onKeyDown={onKeyDown}
        onFocus={(event) => event.currentTarget.matches(":focus-visible") && setActive((current) => current ?? order[0])}
        onBlur={() => setActive(null)}
        // A finger "leaves" as soon as it lifts, so a tapped value stays until the next tap.
        onPointerLeave={(event: PointerEvent) => event.pointerType === "mouse" && setActive(null)}
      >
        <div aria-hidden="true">
          <Plot chart={chart} format={format} visible={visible} order={order} active={active} onActive={setActive} tip={tip} percent={percent} total={t.total} />
        </div>
        <span className="visually-hidden" aria-live="polite">
          {active !== null && `${chart.labels[active]}: ${visible.map((s) => `${chart.series.length > 1 ? `${chart.series[s].name} ` : ""}${format(chart.series[s].values[active])} ${note(s, active)}`).join("; ")}`}
        </span>
      </div>
      <details>
        <summary>{t.data}</summary>
        <Table
          label={chart.title}
          header={[t.category, ...chart.series.map((series) => series.name)]}
          align={[undefined, ...chart.series.map((): Align => "right")]}
          rows={chart.labels.map((label, i) => [label, ...chart.series.map((series) => format(series.values[i]))])}
        />
      </details>
    </figure>
  );
}

type PlotProps = {
  chart: Chart;
  format: (value: number) => string;
  /** Series being shown, by their original position, which also fixes their colour. */
  visible: number[];
  order: number[];
  active: number | null;
  onActive: (index: number) => void;
  tip: (index: number) => ReactNode;
  percent: (part: number, whole: number) => string;
  total: string;
};

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

// Horizontal, so long names fit a narrow panel, and every bar carries its value.
function Bars({ chart, format, visible, order, active, onActive, tip }: PlotProps) {
  const stacked = chart.type === "stacked";
  const totals = chart.labels.map((_, i) => sum(visible.map((s) => chart.series[s].values[i])));
  const values = stacked ? totals : visible.flatMap((s) => chart.series[s].values);
  const low = Math.min(0, ...values);
  const span = Math.max(0, ...values) - low || 1;

  // Sorting slides each row from where it was to where it goes.
  const box = useRef<HTMLDivElement>(null);
  const tops = useRef(new Map<Element, number>());
  const sequence = order.join();
  useLayoutEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    for (const row of box.current?.children ?? []) {
      const top = (row as HTMLElement).offsetTop;
      const before = tops.current.get(row);
      if (!still && before !== undefined && before !== top) {
        row.animate([{ transform: `translateY(${before - top}px)` }, { transform: "none" }], { duration: 380, easing: "cubic-bezier(0.2, 0, 0.1, 1)" });
      }
      tops.current.set(row, top);
    }
  }, [sequence, visible.length]);

  return (
    <div className="tavo-bars" ref={box} data-active={active !== null || undefined}>
      {order.map((i, at) => (
        <div key={i} className={`tavo-row${i === active ? " on" : ""}${at > 0 && at >= order.length / 2 ? " end" : ""}`} onPointerEnter={() => onActive(i)} onClick={() => onActive(i)}>
          <span>{chart.labels[i]}</span>
          <div>
            {stacked && (
              <div className="tavo-stack">
                <span>
                  {visible.map((s) => <i key={s} data-series={s} style={{ width: `${(chart.series[s].values[i] / span) * 100}%`, animationDelay: `${i * 40}ms` }} />)}
                </span>
                <b>{format(totals[i])}</b>
              </div>
            )}
            {!stacked && visible.map((s) => {
              const value = chart.series[s].values[i];
              return (
                <div key={s} data-series={s}>
                  <span>
                    <i className={value < 0 ? "negative" : undefined} style={{ left: `${((Math.min(0, value) - low) / span) * 100}%`, width: `${(Math.abs(value) / span) * 100}%`, animationDelay: `${i * 40}ms` }} />
                  </span>
                  <b>{format(value)}</b>
                </div>
              );
            })}
          </div>
          {i === active && tip(i)}
        </div>
      ))}
    </div>
  );
}

// The SVG stretches to the panel while its strokes don't; labels and dots are
// HTML laid over it, so text keeps the reader's font size at any width.
function Lines({ chart, format, visible, active, onActive, tip }: PlotProps) {
  const area = chart.type === "area";
  // A filled shape is read by its height, so it has to stand on zero.
  const values = [...visible.flatMap((s) => chart.series[s].values), ...(area ? [0] : [])];
  const marks = ticks(Math.min(...values), Math.max(...values));
  const low = marks[0];
  const span = marks[marks.length - 1] - low;
  const count = chart.labels.length;
  const x = (i: number) => ((i + 0.5) / count) * 100;
  const y = (value: number) => 100 - ((value - low) / span) * 100;
  const every = Math.ceil(count / 6);
  return (
    <div className="tavo-lines">
      <div className="tavo-axis">{marks.map((mark) => <span key={mark} style={{ top: `${y(mark)}%` }}>{format(mark)}</span>)}</div>
      {/* A new set of series means a new scale: the key redraws the lines. */}
      <div className="tavo-plot" key={visible.join()}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          {marks.map((mark) => <line key={mark} x1="0" x2="100" y1={y(mark)} y2={y(mark)} />)}
          <g>
            {area && visible.map((s) => (
              <polygon key={s} data-series={s} points={[`${x(0)},${y(0)}`, ...chart.series[s].values.map((value, i) => `${x(i)},${y(value)}`), `${x(count - 1)},${y(0)}`].join(" ")} />
            ))}
            {visible.map((s) => (
              <polyline key={s} data-series={s} points={chart.series[s].values.map((value, i) => `${x(i)},${y(value)}`).join(" ")} />
            ))}
          </g>
        </svg>
        {chart.labels.map((label, i) => (
          <div
            key={i}
            className={`tavo-point${i >= count / 2 ? " end" : ""}${i === active ? " on" : ""}`}
            style={{ left: `${(i / count) * 100}%`, width: `${100 / count}%` }}
            onPointerEnter={() => onActive(i)}
            onClick={() => onActive(i)}
          >
            {visible.map((s) => <i key={s} data-series={s} style={{ top: `${y(chart.series[s].values[i])}%`, animationDelay: `${(i / count) * 600}ms` }} />)}
            {i === active && tip(i)}
            {i % every === 0 && <small style={{ width: `${every * 100}%` }}>{label}</small>}
          </div>
        ))}
      </div>
    </div>
  );
}

// Every slice is also a named row with its value, so nobody has to match
// colours or judge angles to read the chart.
function Slices({ chart, format, active, onActive, percent, total }: PlotProps) {
  const { values } = chart.series[0];
  const whole = sum(values);
  const inner = chart.type === "donut" ? 27 : 0;
  const point = (turn: number, radius: number) => {
    const angle = (turn - 0.25) * 2 * Math.PI;
    return `${(Math.cos(angle) * radius).toFixed(3)} ${(Math.sin(angle) * radius).toFixed(3)}`;
  };
  let turn = 0;
  const slices = values.map((value) => {
    const from = turn;
    // An arc that ends where it starts draws nothing, so a lone slice stops just short.
    const share = Math.min(value / whole, 0.9999);
    turn += value / whole;
    const to = from + share;
    const large = share > 0.5 ? 1 : 0;
    const back = inner ? `L${point(to, inner)}A${inner} ${inner} 0 ${large} 0 ${point(from, inner)}` : "L0 0";
    return { d: `M${point(from, 45)}A45 45 0 ${large} 1 ${point(to, 45)}${back}Z`, out: point((from + to) / 2, 3).split(" ") };
  });
  const pick = (i: number) => ({ onPointerEnter: () => onActive(i), onClick: () => onActive(i) });
  return (
    <div className="tavo-slices" data-active={active !== null || undefined}>
      <svg viewBox="-50 -50 100 100">
        {slices.map(({ d, out }, i) => values[i] > 0 && (
          <path key={i} data-series={i} d={d} className={i === active ? "on" : undefined} style={i === active ? { transform: `translate(${out[0]}px, ${out[1]}px)` } : undefined} {...pick(i)} />
        ))}
        {inner > 0 && (
          <text textAnchor="middle">
            <tspan x="0" y="2">{format(active === null ? whole : values[active])}</tspan>
            <tspan x="0" y="12">{active === null ? total : percent(values[active], whole)}</tspan>
          </text>
        )}
      </svg>
      <ul>
        {chart.labels.map((label, i) => (
          <li key={i} data-series={i} className={i === active ? "on" : undefined} {...pick(i)}>
            <span>{label}</span>
            {/* Shares that arrive as percentages aren't written twice. */}
            {!chart.unit?.startsWith("%") && <b>{format(values[i])}</b>}
            <small>{percent(values[i], whole)}</small>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Mermaid is only downloaded when an answer has a diagram. Colours are fixed
// because the drawing always sits on paper, whatever the site's theme.
let mermaidLoad: Promise<typeof import("mermaid").default> | undefined;
const loadMermaid = () =>
  (mermaidLoad ??= import("mermaid").then(
    ({ default: mermaid }) => {
      mermaid.initialize({
        securityLevel: "strict",
        theme: "base",
        fontFamily: "Arial, sans-serif",
        // Tighter than the defaults: the chat is a narrow column.
        flowchart: { nodeSpacing: 20, rankSpacing: 36, minNodeWidth: 0, padding: 10 },
        themeVariables: {
          primaryColor: "#efe4fb",
          primaryBorderColor: "#7410d8",
          primaryTextColor: "#161616",
          lineColor: "#45414d",
          secondaryColor: "#e3f5d9",
          tertiaryColor: "#fbeecb",
        },
      });
      return mermaid;
    },
    (error) => {
      mermaidLoad = undefined; // Offline or a stale deploy: the next diagram tries again.
      throw error;
    },
  ));

function Diagram({ t, source }: { t: Copy; source: string }) {
  const [drawing, setDrawing] = useState<{ svg: string; width: number; height: number } | "failed" | null>(null);
  useEffect(() => {
    let current = true;
    loadMermaid()
      .then((mermaid) => mermaid.render("tavo-diagram", source))
      .then(
        ({ svg, width, height }) => current && setDrawing({ svg, width, height }),
        () => current && setDrawing("failed"),
      );
    return () => {
      current = false;
    };
  }, [source]);

  if (drawing === null) return <p className="tavo-pending">{t.pending.mermaid}</p>;
  if (drawing === "failed") return <Code t={t} text={source} language="mermaid" failed />;
  const title = source.match(/^\s*title:?\s+(.+)$/m)?.[1];
  return (
    <figure className="tavo-diagram">
      {/* As an image, the SVG can't run scripts, load anything or reach the page. */}
      <div className="tavo-scroll" role="group" aria-label={title ?? t.diagram} tabIndex={0}>
        <img
          src={`data:image/svg+xml,${encodeURIComponent(drawing.svg)}`}
          width={drawing.width}
          height={drawing.height}
          // Shrinks to fit, but only while its 16px text stays readable; past that it scrolls.
          style={{ width: `max(100%, ${drawing.width * 0.7}px)`, maxWidth: drawing.width }}
          alt={title ? `${t.diagram}: ${title}` : t.diagram}
        />
      </div>
      <details>
        <summary>{t.source}</summary>
        <Code t={t} text={source} language="mermaid" />
      </details>
    </figure>
  );
}
