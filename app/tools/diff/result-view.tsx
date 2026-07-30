"use client";

import type { CSSProperties, ReactNode } from "react";

type DiffEntry = {
  kind: "same" | "added" | "removed";
  text: string;
};

type DiffSegment = {
  text: string;
  changed: boolean;
};

type DiffRow = {
  left: string | null;
  right: string | null;
  leftSegments: DiffSegment[];
  rightSegments: DiffSegment[];
  leftLine: number | null;
  rightLine: number | null;
  leftKind: "same" | "removed" | "empty";
  rightKind: "same" | "added" | "empty";
};

function parseEntries(output: string) {
  const [summary = "", ...lines] = output.split("\n");
  const counts = summary.match(/新增 (\d+) 行 · 删除 (\d+) 行 · 未变 (\d+) 行/);
  const entries: DiffEntry[] = lines.map((line) => ({
    kind: line.startsWith("+ ") ? "added" : line.startsWith("- ") ? "removed" : "same",
    text: line.slice(2),
  }));
  return {
    added: Number(counts?.[1] ?? 0),
    removed: Number(counts?.[2] ?? 0),
    unchanged: Number(counts?.[3] ?? 0),
    entries,
  };
}

function appendSegment(segments: DiffSegment[], text: string, changed: boolean) {
  if (!text) return;
  const previous = segments.at(-1);
  if (previous?.changed === changed) previous.text += text;
  else segments.push({ text, changed });
}

function prefixSuffixDiff(leftText: string, rightText: string) {
  const left = Array.from(leftText);
  const right = Array.from(rightText);
  let prefix = 0;
  while (prefix < left.length && prefix < right.length && left[prefix] === right[prefix]) prefix++;
  let suffix = 0;
  while (suffix < left.length - prefix && suffix < right.length - prefix && left[left.length - suffix - 1] === right[right.length - suffix - 1]) suffix++;
  const leftSegments: DiffSegment[] = [];
  const rightSegments: DiffSegment[] = [];
  const commonPrefix = left.slice(0, prefix).join("");
  const commonSuffix = suffix ? left.slice(left.length - suffix).join("") : "";
  appendSegment(leftSegments, commonPrefix, false);
  appendSegment(rightSegments, commonPrefix, false);
  appendSegment(leftSegments, left.slice(prefix, left.length - suffix).join(""), true);
  appendSegment(rightSegments, right.slice(prefix, right.length - suffix).join(""), true);
  appendSegment(leftSegments, commonSuffix, false);
  appendSegment(rightSegments, commonSuffix, false);
  return { leftSegments, rightSegments };
}

function characterDiff(leftText: string, rightText: string) {
  const left = Array.from(leftText);
  const right = Array.from(rightText);
  if (left.length * right.length > 250_000) return prefixSuffixDiff(leftText, rightText);

  const table = Array.from({ length: left.length + 1 }, () => new Uint32Array(right.length + 1));
  for (let leftIndex = left.length - 1; leftIndex >= 0; leftIndex--) {
    for (let rightIndex = right.length - 1; rightIndex >= 0; rightIndex--) {
      table[leftIndex][rightIndex] = left[leftIndex] === right[rightIndex]
        ? table[leftIndex + 1][rightIndex + 1] + 1
        : Math.max(table[leftIndex + 1][rightIndex], table[leftIndex][rightIndex + 1]);
    }
  }

  const leftSegments: DiffSegment[] = [];
  const rightSegments: DiffSegment[] = [];
  let leftIndex = 0;
  let rightIndex = 0;
  while (leftIndex < left.length && rightIndex < right.length) {
    if (left[leftIndex] === right[rightIndex]) {
      appendSegment(leftSegments, left[leftIndex], false);
      appendSegment(rightSegments, right[rightIndex], false);
      leftIndex++;
      rightIndex++;
    } else if (table[leftIndex + 1][rightIndex] >= table[leftIndex][rightIndex + 1]) {
      appendSegment(leftSegments, left[leftIndex++], true);
    } else {
      appendSegment(rightSegments, right[rightIndex++], true);
    }
  }
  while (leftIndex < left.length) appendSegment(leftSegments, left[leftIndex++], true);
  while (rightIndex < right.length) appendSegment(rightSegments, right[rightIndex++], true);
  return { leftSegments, rightSegments };
}

function alignEntries(entries: DiffEntry[]) {
  const rows: DiffRow[] = [];
  let leftLine = 1;
  let rightLine = 1;
  let index = 0;

  while (index < entries.length) {
    const entry = entries[index];
    if (entry.kind === "same") {
      const segments = [{ text: entry.text, changed: false }];
      rows.push({ left: entry.text, right: entry.text, leftSegments: segments, rightSegments: segments, leftLine, rightLine, leftKind: "same", rightKind: "same" });
      leftLine++;
      rightLine++;
      index++;
      continue;
    }

    const removed: string[] = [];
    const added: string[] = [];
    while (index < entries.length && entries[index].kind !== "same") {
      const changed = entries[index++];
      if (changed.kind === "removed") removed.push(changed.text);
      if (changed.kind === "added") added.push(changed.text);
    }

    for (let changeIndex = 0; changeIndex < Math.max(removed.length, added.length); changeIndex++) {
      const left = removed[changeIndex] ?? null;
      const right = added[changeIndex] ?? null;
      const segments = left !== null && right !== null
        ? characterDiff(left, right)
        : {
            leftSegments: left === null ? [] : [{ text: left, changed: false }],
            rightSegments: right === null ? [] : [{ text: right, changed: false }],
          };
      rows.push({
        left,
        right,
        leftSegments: segments.leftSegments,
        rightSegments: segments.rightSegments,
        leftLine: left === null ? null : leftLine++,
        rightLine: right === null ? null : rightLine++,
        leftKind: left === null ? "empty" : "removed",
        rightKind: right === null ? "empty" : "added",
      });
    }
  }

  return rows;
}

function summarizeRows(rows: DiffRow[]) {
  return rows.reduce((summary, row) => {
    if (row.leftKind === "same" && row.rightKind === "same") summary.unchanged++;
    else if (row.left !== null && row.right !== null) summary.modified++;
    else if (row.left !== null) summary.removed++;
    else if (row.right !== null) summary.added++;
    return summary;
  }, { modified: 0, added: 0, removed: 0, unchanged: 0 });
}

function DiffPane({ side, rows, modified, count, unchanged, panelHeight, action }: {
  side: "left" | "right";
  rows: DiffRow[];
  modified: number;
  count: number;
  unchanged: number;
  panelHeight: number;
  action: ReactNode;
}) {
  const left = side === "left";
  return (
    <section className={`text-diff-pane ${left ? "removed-pane" : "added-pane"}`} aria-label={left ? "原文本差异" : "新文本差异"}>
      <div className="text-diff-heading">
        <strong>{left ? "原文本" : "新文本"}</strong>
        <div><span className="modified-count">修改 {modified} 行</span><span>{left ? "删除" : "新增"} {count} 行</span><small>相同 {unchanged} 行</small>{action}</div>
      </div>
      <div className="text-diff-lines" style={{ height: panelHeight } as CSSProperties}>
        {rows.map((row, index) => {
          const text = left ? row.left : row.right;
          const segments = left ? row.leftSegments : row.rightSegments;
          const line = left ? row.leftLine : row.rightLine;
          const kind = left ? row.leftKind : row.rightKind;
          return (
            <div className={`text-diff-line ${kind}`} key={`${side}-${index}`}>
              <span>{line ?? ""}</span>
              <code>{text === null ? " " : segments.map((segment, segmentIndex) => segment.changed ? <mark key={segmentIndex}>{segment.text}</mark> : <span key={segmentIndex}>{segment.text}</span>)}</code>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function TextDiffResult({ output, panelHeight, action, copied, onEdit, onCopy }: {
  output: string;
  panelHeight: number;
  action: ReactNode;
  copied: boolean;
  onEdit: () => void;
  onCopy: () => void;
}) {
  if (output.startsWith("处理失败：")) {
    return (
      <>
        <section className="text-diff-pane diff-error"><div className="text-diff-heading"><strong>比较失败</strong><button onClick={onEdit}>返回编辑</button></div><p>{output}</p></section>
        {action}
        <section className="text-diff-pane diff-error" aria-hidden="true" />
      </>
    );
  }

  const parsed = parseEntries(output);
  const rows = alignEntries(parsed.entries);
  const summary = summarizeRows(rows);
  return (
    <>
      <DiffPane side="left" rows={rows} modified={summary.modified} count={summary.removed} unchanged={summary.unchanged} panelHeight={panelHeight} action={<button onClick={onEdit}>继续编辑</button>} />
      {action}
      <DiffPane side="right" rows={rows} modified={summary.modified} count={summary.added} unchanged={summary.unchanged} panelHeight={panelHeight} action={<button onClick={onCopy}>{copied ? "已复制" : "复制结果"}</button>} />
    </>
  );
}
