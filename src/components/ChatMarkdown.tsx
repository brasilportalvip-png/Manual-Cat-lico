import React from "react";

// Mostra a formatação das respostas do Irmão Teófilo (títulos, negrito,
// itálico, listas, separadores e links) sem usar HTML vindo da resposta:
// tudo vira elementos React, então nenhum código da resposta é executado.

type Block =
  | { kind: "heading"; level: number; text: string }
  | { kind: "hr" }
  | { kind: "ul"; items: string[] }
  | { kind: "ol"; items: string[]; start: number }
  | { kind: "quote"; lines: string[] }
  | { kind: "p"; lines: string[] };

const HEADING = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const HR = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
const UL = /^\s*[-*+•]\s+(.*)$/;
const OL = /^\s*(\d{1,3})[.)]\s+(.*)$/;
const QUOTE = /^\s*>\s?(.*)$/;

export function parseBlocks(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    const heading = line.match(HEADING);
    if (heading) {
      blocks.push({ kind: "heading", level: heading[1].length, text: heading[2] });
      i++;
      continue;
    }
    if (HR.test(line)) {
      blocks.push({ kind: "hr" });
      i++;
      continue;
    }
    if (UL.test(line)) {
      const items: string[] = [];
      while (i < lines.length && UL.test(lines[i])) {
        items.push(lines[i].match(UL)![1]);
        i++;
      }
      blocks.push({ kind: "ul", items });
      continue;
    }
    if (OL.test(line)) {
      const start = Number(line.match(OL)![1]) || 1;
      const items: string[] = [];
      while (i < lines.length && OL.test(lines[i])) {
        items.push(lines[i].match(OL)![2]);
        i++;
      }
      blocks.push({ kind: "ol", items, start });
      continue;
    }
    if (QUOTE.test(line)) {
      const quoted: string[] = [];
      while (i < lines.length && QUOTE.test(lines[i])) {
        quoted.push(lines[i].match(QUOTE)![1]);
        i++;
      }
      blocks.push({ kind: "quote", lines: quoted });
      continue;
    }
    const paragraph: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !HEADING.test(lines[i]) &&
      !HR.test(lines[i]) &&
      !UL.test(lines[i]) &&
      !OL.test(lines[i]) &&
      !QUOTE.test(lines[i])
    ) {
      paragraph.push(lines[i].trim());
      i++;
    }
    blocks.push({ kind: "p", lines: paragraph });
  }
  return blocks;
}

// Negrito (**x** ou __x__), itálico (*x* ou _x_), código (`x`) e links [texto](https://...).
const INLINE = /(\*\*[^*]+?\*\*|__[^_]+?__|`[^`]+?`|\[[^\]]+?\]\(https?:\/\/[^\s)]+\)|\*[^*\s][^*]*?\*|(?<![\p{L}\d])_[^_\s][^_]*?_(?![\p{L}\d]))/u;

export function renderInline(text: string, keyPrefix = "i"): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let rest = text;
  let n = 0;
  while (rest) {
    const match = rest.match(INLINE);
    if (!match || match.index === undefined) {
      nodes.push(rest);
      break;
    }
    if (match.index > 0) nodes.push(rest.slice(0, match.index));
    const token = match[0];
    const key = `${keyPrefix}-${n++}`;
    if (token.startsWith("**") || token.startsWith("__")) {
      nodes.push(<strong key={key}>{renderInline(token.slice(2, -2), key)}</strong>);
    } else if (token.startsWith("`")) {
      nodes.push(
        <code key={key} className="px-1 rounded bg-stone-100 text-[0.95em]">
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("[")) {
      const link = token.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
      if (link && /^https:\/\//i.test(link[2])) {
        nodes.push(
          <a key={key} href={link[2]} target="_blank" rel="noopener noreferrer nofollow" className="underline text-nature-primary">
            {link[1]}
          </a>
        );
      } else {
        nodes.push(link ? link[1] : token);
      }
    } else {
      nodes.push(<em key={key}>{renderInline(token.slice(1, -1), key)}</em>);
    }
    rest = rest.slice(match.index + token.length);
  }
  return nodes;
}

function withBreaks(lines: string[], key: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  lines.forEach((line, index) => {
    if (index > 0) out.push(<br key={`${key}-br-${index}`} />);
    out.push(...renderInline(line, `${key}-${index}`));
  });
  return out;
}

const HEADING_CLASS: Record<number, string> = {
  1: "text-lg font-serif font-bold mt-4 mb-2",
  2: "text-base font-serif font-bold mt-4 mb-2",
  3: "text-base font-serif font-semibold mt-3 mb-1.5",
  4: "text-sm font-semibold mt-3 mb-1",
};

const ARTICLE_HEADING_CLASS: Record<number, string> = {
  1: "text-2xl font-serif font-bold mt-8 mb-3",
  2: "text-xl md:text-2xl font-serif font-bold mt-8 mb-3",
  3: "text-lg font-serif font-semibold mt-6 mb-2",
  4: "text-base font-semibold mt-4 mb-1",
};

export default function ChatMarkdown({
  content,
  headingOffset = 2,
  className = "text-sm",
}: {
  content: string;
  /** Quanto somar ao nível do título (chat: ## vira h4; artigo: 0, ## vira h2). */
  headingOffset?: number;
  className?: string;
}) {
  const blocks = parseBlocks(content);
  return (
    <div className={`mc-chat-md ${className} leading-relaxed font-sans space-y-2`}>
      {blocks.map((block, index) => {
        const key = `b${index}`;
        switch (block.kind) {
          case "heading": {
            const Tag = (`h${Math.min(Math.max(block.level + headingOffset, 2), 6)}`) as "h3";
            return (
              <Tag key={key} className={(headingOffset === 0 ? ARTICLE_HEADING_CLASS : HEADING_CLASS)[Math.min(block.level, 4)]}>
                {renderInline(block.text, key)}
              </Tag>
            );
          }
          case "hr":
            return <hr key={key} className="my-3 border-nature-border" />;
          case "ul":
            return (
              <ul key={key} className="list-disc pl-5 space-y-1">
                {block.items.map((item, j) => (
                  <li key={`${key}-${j}`}>{renderInline(item, `${key}-${j}`)}</li>
                ))}
              </ul>
            );
          case "ol":
            return (
              <ol key={key} start={block.start} className="list-decimal pl-5 space-y-1">
                {block.items.map((item, j) => (
                  <li key={`${key}-${j}`}>{renderInline(item, `${key}-${j}`)}</li>
                ))}
              </ol>
            );
          case "quote":
            return (
              <blockquote key={key} className="border-l-2 border-amber-500 pl-3 italic opacity-90">
                {withBreaks(block.lines, key)}
              </blockquote>
            );
          default:
            return <p key={key}>{withBreaks(block.lines, key)}</p>;
        }
      })}
    </div>
  );
}
