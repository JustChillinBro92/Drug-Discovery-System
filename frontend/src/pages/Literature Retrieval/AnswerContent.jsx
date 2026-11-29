import { createElement, useEffect, useRef, useState } from "react";
import { ExternalLink } from "lucide-react";

const inlinePattern = /(\*\*.+?\*\*|\[Source:\s*[\d,\s]+\])/g;

const getSafeExternalUrl = (value) => {
  if (!value) return null;

  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:"
      ? url.href
      : null;
  } catch {
    return null;
  }
};

const truncateEvidenceMarkup = (text, maxCharacters = 160) => {
  let visibleCharacters = 0;
  let lastWordEnd = 0;
  let lastSentenceEnd = 0;
  let sentenceEndCharacterCount = 0;
  let cutoff = 0;

  for (const match of text.matchAll(
    /(<\/?[a-z][^>]*>|&(?:#x[\da-f]+|#\d+|[a-z][a-z\d]+);|[\s\S])/gi,
  )) {
    const token = match[0];
    const tokenEnd = match.index + token.length;

    if (token.startsWith("<")) {
      cutoff = tokenEnd;
      continue;
    }

    visibleCharacters += token.startsWith("&") ? 1 : token.length;
    cutoff = tokenEnd;

    if (/^\s+$/.test(token)) {
      lastWordEnd = tokenEnd;
    }

    if (/^[.!?]$/.test(token) && /\s/.test(text[tokenEnd] || "")) {
      lastSentenceEnd = tokenEnd;
      sentenceEndCharacterCount = visibleCharacters;
    }

    if (visibleCharacters >= maxCharacters) break;
  }

  if (visibleCharacters < maxCharacters || cutoff >= text.length) {
    return text;
  }

  const end =
    lastSentenceEnd > 0 &&
    sentenceEndCharacterCount >= maxCharacters - 40
      ? lastSentenceEnd
      : lastWordEnd || cutoff;
  const excerpt = text.slice(0, end).trimEnd().replace(/[.!?;:,]+$/, "");

  return `${excerpt}...`;
};

const formatEvidenceSnippet = (snippet, title) => {
  if (typeof snippet !== "string") return "";

  let excerpt = snippet.replace(/\s+/g, " ").trim();
  const normalizedTitle = (title || "").replace(/\s+/g, " ").trim();

  if (
    normalizedTitle &&
    excerpt.toLocaleLowerCase().startsWith(normalizedTitle.toLocaleLowerCase())
  ) {
    excerpt = excerpt
      .slice(normalizedTitle.length)
      .replace(/^[\s:.,;-]+/, "")
      .trim();
  }

  return truncateEvidenceMarkup(excerpt);
};

const evidenceTagNames = {
  b: "strong",
  br: "br",
  em: "em",
  i: "em",
  strong: "strong",
  sub: "sub",
  sup: "sup",
};

const namedEntities = {
  alpha: "\u03b1",
  amp: "&",
  apos: "'",
  beta: "\u03b2",
  copy: "\u00a9",
  deg: "\u00b0",
  delta: "\u03b4",
  gamma: "\u03b3",
  ge: "\u2265",
  gt: ">",
  hellip: "\u2026",
  le: "\u2264",
  ldquo: "\u201c",
  lsquo: "\u2018",
  lt: "<",
  mdash: "\u2014",
  micro: "\u00b5",
  mu: "\u03bc",
  nbsp: "\u00a0",
  ndash: "\u2013",
  plusmn: "\u00b1",
  quot: '"',
  rdquo: "\u201d",
  reg: "\u00ae",
  rsquo: "\u2019",
  times: "\u00d7",
};

const decodeEvidenceEntity = (entity) => {
  const numericEntity = /^&#(?:x([0-9a-f]+)|(\d+));$/i.exec(entity);
  if (numericEntity) {
    const codePoint = Number.parseInt(
      numericEntity[1] || numericEntity[2],
      numericEntity[1] ? 16 : 10,
    );

    if (
      Number.isInteger(codePoint) &&
      codePoint >= 0 &&
      codePoint <= 0x10ffff &&
      !(codePoint >= 0xd800 && codePoint <= 0xdfff)
    ) {
      return String.fromCodePoint(codePoint);
    }

    return entity;
  }

  const entityName = entity.slice(1, -1);
  return Object.prototype.hasOwnProperty.call(namedEntities, entityName)
    ? namedEntities[entityName]
    : entity;
};

const renderEvidenceSnippet = (snippet) => {
  const root = { children: [] };
  const stack = [root];
  const tokens = snippet
    .split(/(<\/?[a-z][^>]*>|&(?:#x[\da-f]+|#\d+|[a-z][a-z\d]+);)/gi)
    .filter(Boolean);

  for (const token of tokens) {
    if (token.startsWith("&")) {
      stack[stack.length - 1].children.push(decodeEvidenceEntity(token));
      continue;
    }

    if (!token.startsWith("<")) {
      stack[stack.length - 1].children.push(token);
      continue;
    }

    const tagMatch = /^<\s*(\/?)\s*([a-z][a-z\d-]*)\b[^>]*>$/i.exec(token);
    if (!tagMatch) {
      stack[stack.length - 1].children.push(token);
      continue;
    }

    const tagName = tagMatch[2].toLowerCase();
    const renderedTag = Object.prototype.hasOwnProperty.call(
      evidenceTagNames,
      tagName,
    )
      ? evidenceTagNames[tagName]
      : null;
    if (!renderedTag) continue;

    if (tagMatch[1]) {
      for (let index = stack.length - 1; index > 0; index -= 1) {
        if (stack[index].tagName === tagName) {
          stack.length = index;
          break;
        }
      }
      continue;
    }

    const element = { tagName, renderedTag, children: [] };
    stack[stack.length - 1].children.push(element);
    if (tagName !== "br" && !/\/\s*>$/.test(token)) {
      stack.push(element);
    }
  }

  const renderNode = (node, key) =>
    typeof node === "string"
      ? node
      : createElement(
          node.renderedTag,
          { key },
          ...node.children.map((child, index) => renderNode(child, index)),
        );

  return root.children.map((child, index) => renderNode(child, index));
};

const renderInline = (text, sources, messageId) =>
  text
    .split(inlinePattern)
    .filter(Boolean)
    .map((part, partIndex) => {
      if (part.startsWith("**") && part.endsWith("**")) {
        return <strong key={partIndex}>{part.slice(2, -2)}</strong>;
      }

      const citation = /^\[Source:\s*([\d,\s]+)\]$/i.exec(part);
      if (!citation) return part;

      const sourceNumbers = citation[1]
        .split(",")
        .map((number) => Number(number.trim()))
        .filter((number) => number > 0 && number <= sources.length);

      if (sourceNumbers.length === 0) return part;

      return (
        <span className="answer-citations" key={partIndex}>
          {sourceNumbers.map((sourceNumber) => (
            <a
              className="answer-citation"
              href={`#evidence-${messageId}-${sourceNumber}`}
              key={sourceNumber}
              aria-label={`View source ${sourceNumber}`}
            >
              {sourceNumber}
            </a>
          ))}
        </span>
      );
    });

const renderAnswer = (text, sources, messageId) => {
  const blocks = text
    .replace(/\r\n/g, "\n")
    .trim()
    .split(/\n\s*\n/)
    .filter(Boolean);

  return blocks.map((block, blockIndex) => {
    const heading = /^#{1,3}\s+(.+)$/.exec(block.trim());
    if (heading) {
      return (
        <h4 key={blockIndex}>{renderInline(heading[1], sources, messageId)}</h4>
      );
    }

    const lines = block.split("\n");
    if (lines.every((line) => /^\s*[-*]\s+/.test(line))) {
      return (
        <ul key={blockIndex}>
          {lines.map((line, lineIndex) => (
            <li key={lineIndex}>
              {renderInline(
                line.replace(/^\s*[-*]\s+/, ""),
                sources,
                messageId,
              )}
            </li>
          ))}
        </ul>
      );
    }

    if (lines.every((line) => /^\s*\d+[.)]\s+/.test(line))) {
      return (
        <ol key={blockIndex}>
          {lines.map((line, lineIndex) => (
            <li key={lineIndex}>
              {renderInline(
                line.replace(/^\s*\d+[.)]\s+/, ""),
                sources,
                messageId,
              )}
            </li>
          ))}
        </ol>
      );
    }

    return (
      <p key={blockIndex}>
        {renderInline(lines.join(" "), sources, messageId)}
      </p>
    );
  });
};

const AnswerContent = ({ text, sources = [], messageId, animate = false }) => {
  const availableSources = Array.isArray(sources) ? sources : [];
  const fullText = text || "";
  const [displayedText, setDisplayedText] = useState(animate ? "" : fullText);
  const [isTyping, setIsTyping] = useState(Boolean(animate && fullText));
  const formattedAnswerRef = useRef(null);

  useEffect(() => {
    if (
      !animate ||
      !fullText ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setDisplayedText(fullText);
      setIsTyping(false);
      return undefined;
    }

    let visibleLength = 0;
    setDisplayedText("");
    setIsTyping(true);

    const intervalId = window.setInterval(() => {
      visibleLength = Math.min(visibleLength + 2, fullText.length);
      setDisplayedText(fullText.slice(0, visibleLength));

      if (visibleLength >= fullText.length) {
        window.clearInterval(intervalId);
        setIsTyping(false);
      }
    }, 16);

    return () => window.clearInterval(intervalId);
  }, [animate, fullText]);

  useEffect(() => {
    if (!animate) return;

    const chatboxBody = formattedAnswerRef.current?.closest(".chatbox-body");
    if (chatboxBody) {
      chatboxBody.scrollTop = chatboxBody.scrollHeight;
    }
  }, [animate, displayedText]);

  return (
    <div className="literature-answer-content">
      <div
        className={`chatbox-output formatted-answer${isTyping ? " is-typing" : ""}`}
        ref={formattedAnswerRef}
      >
        <span className="literature-message-label">RESEARCH ASSISTANT</span>
        {renderAnswer(displayedText, availableSources, messageId)}
      </div>

      {availableSources.length > 0 && (
        <section className="retrieved-evidence">
          <h4 className="retrieved-evidence-heading">Retrieved Evidence</h4>
          <div className="evidence-grid">
            {availableSources.map((source, index) => {
              const sourceNumber = index + 1;
              const sourceUrl = getSafeExternalUrl(source.url);
              const doiUrl = source.doi
                ? getSafeExternalUrl(`https://doi.org/${source.doi}`)
                : null;
              const title = source.title || "Untitled biomedical study";
              const snippet = formatEvidenceSnippet(source.snippet, title);

              return (
                <article
                  className="evidence-card"
                  id={`evidence-${messageId}-${sourceNumber}`}
                  key={`${source.pmid || source.pmcid || source.doi || title}-${sourceNumber}`}
                >
                  <div className="evidence-card-header">
                    <span className="evidence-number">{sourceNumber}</span>
                    <span className="evidence-identifier">
                      {source.pmid
                        ? `PMID: ${source.pmid}`
                        : source.pmcid
                          ? `PMCID: ${source.pmcid}`
                          : source.doi
                            ? `DOI: ${source.doi}`
                            : "Biomedical literature"}
                    </span>
                    {sourceUrl && (
                      <a
                        className="evidence-open-link"
                        href={sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Open ${title}`}
                      >
                        <ExternalLink size={15} />
                      </a>
                    )}
                  </div>

                  <div className="evidence-title-snippet">
                    {sourceUrl ? (
                      <a
                        className="evidence-title-link"
                        href={sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <h5>{title}</h5>
                      </a>
                    ) : (
                      <h5>{title}</h5>
                    )}

                    {snippet && (
                      <blockquote className="evidence-snippet">
                        {renderEvidenceSnippet(snippet)}
                      </blockquote>
                    )}
                  </div>

                  <div className="evidence-card-footer">
                    <div className="sources">
                      {sourceUrl && (
                        <a href={sourceUrl} target="_blank" rel="noreferrer">
                          <ExternalLink size={12} />
                          Europe PMC
                        </a>
                      )}
                      {doiUrl && (
                        <a href={doiUrl} target="_blank" rel="noreferrer">
                          <ExternalLink size={12} />
                          DOI
                        </a>
                      )}
                    </div>

                    <div className="journal">
                      {(source.journal || source.publication_year) && (
                        <span>
                          {[source.journal, source.publication_year]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};

export default AnswerContent;
