import { Fragment } from "react";

function inlineNodes(text, key) {
  const nodes = [];
  const pattern = /\*\*(.+?)\*\*/g;
  let last = 0;
  let match = pattern.exec(text);
  let index = 0;
  while (match) {
    if (match.index > last) {
      nodes.push(text.slice(last, match.index));
    }
    nodes.push(<strong key={`${key}-b${index}`}>{match[1]}</strong>);
    index += 1;
    last = match.index + match[0].length;
    match = pattern.exec(text);
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

function isTableSeparator(line) {
  return /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line);
}

function splitTableRow(line) {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}

function renderBlocks(markdown) {
  const lines = String(markdown || "").replace(/\r\n/g, "\n").split("\n");
  const blocks = [];
  let index = 0;

  const pushParagraph = (buffer) => {
    const text = buffer.join(" ").trim();
    if (!text) return;
    blocks.push(
      <p key={`p-${blocks.length}`} style={{ margin: "0 0 12px", lineHeight: 1.55 }}>
        {inlineNodes(text, `p-${blocks.length}`)}
      </p>,
    );
  };

  while (index < lines.length) {
    const line = lines[index];
    const trimmed = line.trim();

    if (!trimmed) {
      index += 1;
      continue;
    }

    const heading = /^(#{1,3})\s+(.+)$/.exec(trimmed);
    if (heading) {
      const level = heading[1].length;
      const Tag = level === 1 ? "h2" : level === 2 ? "h3" : "h4";
      const size = level === 1 ? 22 : level === 2 ? 17 : 15;
      blocks.push(
        <Tag
          key={`h-${blocks.length}`}
          style={{
            margin: level === 1 ? "0 0 12px" : "18px 0 8px",
            fontSize: size,
            lineHeight: 1.3,
          }}
        >
          {inlineNodes(heading[2], `h-${blocks.length}`)}
        </Tag>,
      );
      index += 1;
      continue;
    }

    if (trimmed.startsWith("|") && index + 1 < lines.length && isTableSeparator(lines[index + 1])) {
      const headers = splitTableRow(trimmed);
      index += 2;
      const rows = [];
      while (index < lines.length && lines[index].trim().startsWith("|")) {
        rows.push(splitTableRow(lines[index]));
        index += 1;
      }
      blocks.push(
        <div key={`t-${blocks.length}`} style={{ overflowX: "auto", margin: "0 0 14px" }}>
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: 14,
            }}
          >
            <thead>
              <tr>
                {headers.map((cell, cellIndex) => (
                  <th
                    key={`th-${cellIndex}`}
                    style={{
                      textAlign: "left",
                      border: "1px solid #d5dbe3",
                      padding: "8px 10px",
                      background: "#f4f7fb",
                    }}
                  >
                    {inlineNodes(cell, `th-${blocks.length}-${cellIndex}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rowIndex) => (
                <tr key={`tr-${rowIndex}`}>
                  {headers.map((_, cellIndex) => (
                    <td
                      key={`td-${rowIndex}-${cellIndex}`}
                      style={{
                        border: "1px solid #d5dbe3",
                        padding: "8px 10px",
                        verticalAlign: "top",
                      }}
                    >
                      {inlineNodes(row[cellIndex] || "", `td-${blocks.length}-${rowIndex}-${cellIndex}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items = [];
      while (index < lines.length && /^[-*]\s+/.test(lines[index].trim())) {
        items.push(lines[index].trim().replace(/^[-*]\s+/, ""));
        index += 1;
      }
      blocks.push(
        <ul key={`ul-${blocks.length}`} style={{ margin: "0 0 12px", paddingLeft: 22 }}>
          {items.map((item, itemIndex) => (
            <li key={`li-${itemIndex}`} style={{ marginBottom: 4, lineHeight: 1.5 }}>
              {inlineNodes(item, `ul-${blocks.length}-${itemIndex}`)}
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      while (index < lines.length && /^\d+\.\s+/.test(lines[index].trim())) {
        items.push(lines[index].trim().replace(/^\d+\.\s+/, ""));
        index += 1;
      }
      blocks.push(
        <ol key={`ol-${blocks.length}`} style={{ margin: "0 0 12px", paddingLeft: 22 }}>
          {items.map((item, itemIndex) => (
            <li key={`li-${itemIndex}`} style={{ marginBottom: 4, lineHeight: 1.5 }}>
              {inlineNodes(item, `ol-${blocks.length}-${itemIndex}`)}
            </li>
          ))}
        </ol>,
      );
      continue;
    }

    const paragraph = [];
    while (
      index < lines.length &&
      lines[index].trim() &&
      !/^(#{1,3})\s+/.test(lines[index].trim()) &&
      !/^[-*]\s+/.test(lines[index].trim()) &&
      !/^\d+\.\s+/.test(lines[index].trim()) &&
      !lines[index].trim().startsWith("|")
    ) {
      paragraph.push(lines[index].trim());
      index += 1;
    }
    pushParagraph(paragraph);
  }

  return <Fragment>{blocks}</Fragment>;
}

export default function renderLogicMarkdown(markdown) {
  return renderBlocks(markdown);
}
