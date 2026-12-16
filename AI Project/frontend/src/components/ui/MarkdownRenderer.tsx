import React, { useState } from "react";
import { Check, Copy } from "lucide-react";

function renderInline(text: string): React.ReactNode[] {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 font-mono text-[12px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith("**") && part.endsWith("**") && part.length >= 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900 dark:text-slate-100">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function CodeBlock({ lang, code }: { lang: string; code: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  return (
    <div className="my-3 rounded-lg border border-brand-border overflow-hidden bg-slate-900 text-slate-100">
      <div className="flex items-center justify-between px-3 py-1.5 bg-slate-800/80 text-[11px] text-slate-400">
        <span className="font-mono">{lang || "code"}</span>
        <button onClick={copy} className="flex items-center gap-1 hover:text-white transition cursor-pointer">
          {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="p-3.5 text-xs font-mono overflow-x-auto leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export default function MarkdownRenderer({ content }: { content: string }) {
  if (!content) return null;

  const blocks = content.split(/(```[\s\S]*?```)/g);

  return (
    <div className="space-y-2.5 text-sm leading-relaxed text-slate-800 dark:text-slate-200">
      {blocks.map((block, bIdx) => {
        if (block.startsWith("```") && block.endsWith("```")) {
          const inner = block.slice(3, -3);
          const firstNl = inner.indexOf("\n");
          const lang = firstNl > -1 ? inner.slice(0, firstNl).trim() : "";
          const code = firstNl > -1 ? inner.slice(firstNl + 1) : inner;
          return <CodeBlock key={bIdx} lang={lang} code={code} />;
        }

        const lines = block.split("\n");
        const elements: React.ReactNode[] = [];
        let i = 0;

        while (i < lines.length) {
          const line = lines[i];
          const trimmed = line.trim();

          if (!trimmed) {
            i++;
            continue;
          }

          // Markdown table
          if (trimmed.startsWith("|") && i + 1 < lines.length && lines[i + 1].trim().startsWith("|")) {
            const tableLines: string[] = [];
            while (i < lines.length && lines[i].trim().startsWith("|")) {
              tableLines.push(lines[i].trim());
              i++;
            }
            const parseRow = (r: string) =>
              r
                .split("|")
                .slice(1, -1)
                .map((c) => c.trim());
            const headers = parseRow(tableLines[0]);
            const bodyRows = tableLines.slice(2).map(parseRow);
            elements.push(
              <div key={`tbl-${bIdx}-${i}`} className="overflow-x-auto my-2 rounded-lg border border-brand-border">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-slate-800/60 border-b border-brand-border">
                    <tr>
                      {headers.map((h, hi) => (
                        <th key={hi} className="px-3 py-2 font-semibold text-slate-700 dark:text-slate-200">
                          {renderInline(h)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-border">
                    {bodyRows.map((row, ri) => (
                      <tr key={ri}>
                        {row.map((cell, ci) => (
                          <td key={ci} className="px-3 py-2 text-slate-600 dark:text-slate-300">
                            {renderInline(cell)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
            continue;
          }

          // Headings
          if (trimmed.startsWith("### ")) {
            elements.push(
              <h4 key={`h3-${bIdx}-${i}`} className="text-sm font-semibold text-slate-900 dark:text-slate-100 pt-1">
                {renderInline(trimmed.slice(4))}
              </h4>
            );
            i++;
            continue;
          }
          if (trimmed.startsWith("## ") || trimmed.startsWith("# ")) {
            elements.push(
              <h3 key={`h2-${bIdx}-${i}`} className="text-base font-semibold text-slate-900 dark:text-slate-100 pt-1">
                {renderInline(trimmed.replace(/^#{1,2}\s+/, ""))}
              </h3>
            );
            i++;
            continue;
          }

          // Bullet lists
          if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
            const listItems: string[] = [];
            while (i < lines.length && (lines[i].trim().startsWith("- ") || lines[i].trim().startsWith("* "))) {
              listItems.push(lines[i].trim().slice(2));
              i++;
            }
            elements.push(
              <ul key={`ul-${bIdx}-${i}`} className="list-disc pl-5 space-y-1">
                {listItems.map((li, liIdx) => (
                  <li key={liIdx}>{renderInline(li)}</li>
                ))}
              </ul>
            );
            continue;
          }

          // Numbered lists
          if (/^\d+\.\s/.test(trimmed)) {
            const listItems: string[] = [];
            while (i < lines.length && /^\d+\.\s/.test(lines[i].trim())) {
              listItems.push(lines[i].trim().replace(/^\d+\.\s/, ""));
              i++;
            }
            elements.push(
              <ol key={`ol-${bIdx}-${i}`} className="list-decimal pl-5 space-y-1">
                {listItems.map((li, liIdx) => (
                  <li key={liIdx}>{renderInline(li)}</li>
                ))}
              </ol>
            );
            continue;
          }

          elements.push(<p key={`p-${bIdx}-${i}`}>{renderInline(trimmed)}</p>);
          i++;
        }

        return <React.Fragment key={bIdx}>{elements}</React.Fragment>;
      })}
    </div>
  );
}
