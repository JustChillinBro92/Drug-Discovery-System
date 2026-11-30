import { useContext, useEffect, useMemo, useState } from "react";
import {
  Plus,
  ExternalLink,
  Search,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { useNavigate } from "react-router-dom";

import { StoreContext } from "../../../context/storeContext";
import { authenticatedFetch } from "../../../lib/api";

import "./RecentLiterature.css";

const getPaperId = (paper) =>
  paper.pmid || paper.pmcid || paper.doi || paper.paper_key;

const extractPaperText = (node) => {
  if (node.nodeType === 3) return node.nodeValue;
  if (node.nodeType !== 1) return "";

  const tagName = node.tagName.toLowerCase();
  if (tagName === "script" || tagName === "style") return "";
  if (tagName === "br") return "\n";

  const text = Array.from(node.childNodes, extractPaperText).join("");
  return /^(address|article|blockquote|dd|div|dl|dt|h[1-6]|li|ol|p|section|table|tr|ul)$/.test(
    tagName,
  )
    ? `\n${text}\n`
    : text;
};

const cleanPaperText = (value) => {
  if (typeof value !== "string" || !value) return "";

  let text = value;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const parsed = new DOMParser().parseFromString(text, "text/html");
    const extracted = extractPaperText(parsed.body);
    if (extracted === text) break;
    text = extracted;
  }

  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t\f\v]+/g, " ").trim())
    .filter(Boolean)
    .join("\n");
};

const truncatePaperAbstract = (text, maxCharacters = 150) => {
  if (text.length <= maxCharacters) return text;

  const excerpt = text.slice(0, maxCharacters);
  const sentenceEnd = Math.max(
    excerpt.lastIndexOf(". "),
    excerpt.lastIndexOf("? "),
    excerpt.lastIndexOf("! "),
  );
  const end =
    sentenceEnd >= maxCharacters - 40
      ? sentenceEnd + 1
      : excerpt.lastIndexOf(" ") || maxCharacters;

  return `${text
    .slice(0, end)
    .trimEnd()
    .replace(/[.!?;:,]+$/, "")}...`;
};

const renderAbstractText = (text) => {
  const sectionHeader =
    /^(Background|Goals|Study|Rationale|Objectives?|Aims?|Methods?|Materials and Methods|Results?|Conclusions?|Discussion|Introduction|Purpose|Design|Setting|Participants|Interventions?|Main Outcome Measures?|Findings|Interpretation|Limitations|Funding|Trial Registration)(:)?(?:\s+|$)(.*)$/i;

  return text.split("\n").map((line, index) => {
    const match = line.match(sectionHeader);
    return (
      <span key={index}>
        {index > 0 && <br />}
        {match ? (
          <>
            <strong style={{ fontWeight: "600" }}>
              {match[1]}
              {match[2]}
            </strong>
            {match[3] && ` ${match[3]}`}
          </>
        ) : (
          line
        )}
      </span>
    );
  });
};

const RecentLiterature = () => {
  const { backendUrl } = useContext(StoreContext);
  const navigate = useNavigate();
  const [retrievals, setRetrievals] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState("recent");
  const [expandedAbstracts, setExpandedAbstracts] = useState(() => new Set());

  const toggleAbstract = (paperKey) => {
    setExpandedAbstracts((current) => {
      const next = new Set(current);
      if (next.has(paperKey)) {
        next.delete(paperKey);
      } else {
        next.add(paperKey);
      }
      return next;
    });
  };

  useEffect(() => {
    let isMounted = true;

    const fetchRetrievals = async () => {
      setIsLoading(true);
      setError("");

      try {
        const response = await authenticatedFetch(
          `${backendUrl}/literature/retrievals`,
        );
        if (!response.ok) {
          const errorResponse = await response.json();
          throw new Error(
            errorResponse.detail ||
              `Unable to load retrieval history (HTTP ${response.status}).`,
          );
        }

        const history = await response.json();
        if (!Array.isArray(history)) {
          throw new Error("Supabase returned invalid retrieval history.");
        }
        if (isMounted) {
          setRetrievals(history);
        }
      } catch (fetchError) {
        if (isMounted) {
          setError(
            fetchError instanceof TypeError
              ? "Unable to reach the backend."
              : fetchError.message,
          );
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    fetchRetrievals();
    return () => {
      isMounted = false;
    };
  }, [backendUrl]);

  const papers = useMemo(() => {
    const newestFirst = [...retrievals].sort(
      (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at),
    );
    const papersById = new Map();
    const papersWithoutId = [];

    newestFirst.forEach((retrieval) => {
      (retrieval.retrieval_papers || []).forEach((link) => {
        const paper = Array.isArray(link.papers) ? link.papers[0] : link.papers;
        if (!paper) return;

        const abstract = cleanPaperText(paper.abstract);
        const normalizedPaper = {
          ...paper,
          title: cleanPaperText(paper.title),
          abstract,
          abstractPreview: truncatePaperAbstract(abstract),
          retrievedAt: retrieval.created_at,
        };
        const paperId = getPaperId(normalizedPaper);

        if (paperId) {
          const normalizedId = String(paperId).trim().toLowerCase();
          if (!papersById.has(normalizedId)) {
            papersById.set(normalizedId, normalizedPaper);
          }
        } else {
          papersWithoutId.push(normalizedPaper);
        }
      });
    });

    return [...papersById.values(), ...papersWithoutId];
  }, [retrievals]);

  const visiblePapers = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();

    const filteredPapers = papers
      .map((paper) => {
        if (!normalizedQuery) {
          return {
            paper,
            searchScore: 0,
          };
        }

        const title = paper.title?.toLowerCase() || "";

        const text = [
          paper.title,
          paper.doi,
          paper.pmid,
          paper.pmcid,
          paper.journal,
          paper.abstract,
          ...(paper.authors || []),
          ...(paper.keywords || []),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();

        if (title.startsWith(normalizedQuery)) {
          return {
            paper,
            searchScore: 2,
          };
        }

        if (text.includes(normalizedQuery)) {
          return {
            paper,
            searchScore: 1,
          };
        }

        return null;
      })
      .filter(Boolean);

    return filteredPapers
      .sort((a, b) => {
        // Search relevance first
        if (normalizedQuery && a.searchScore !== b.searchScore) {
          return b.searchScore - a.searchScore;
        }

        // Then user's selected sorting
        if (sortBy === "recent")
          return new Date(b.paper.retrievedAt) - new Date(a.paper.retrievedAt);
        if (sortBy === "title")
          return (a.paper.title || "").localeCompare(b.paper.title || "");
        if (sortBy === "journal")
          return (a.paper.journal || "").localeCompare(b.paper.journal || "");
        if (sortBy === "year")
          return (
            (a.paper.publication_year || 0) - (b.paper.publication_year || 0)
          );
        if (sortBy === "paperId")
          return (getPaperId(a.paper) || "").localeCompare(
            getPaperId(b.paper) || "",
          );
        if (sortBy === "author")
          return (a.paper.authors?.[0] || "").localeCompare(
            b.paper.authors?.[0] || "",
          );
        if (sortBy === "keywords")
          return (a.paper.keywords?.[0] || "").localeCompare(
            b.paper.keywords?.[0] || "",
          );
      })
      .map(({ paper }) => paper);
  }, [papers, searchQuery, sortBy]);

  return (
    <main className="recent-literature">
      <header className="recent-literature-card">
        <div className="literature-content">
          <div className="literature-heading">
            <div>
              <div className="literature-route">
                <span>KNOWLEDGE DISCOVERY</span>
                <span>/</span>
                <strong>RECENT RETRIEVALS</strong>
              </div>
              <h1>Recent Literature Registry</h1>
              <p>Previously retrieved research papers</p>
            </div>

            <div className="literature-actions">
              <button
                type="button"
                className="literature-new-button"
                onClick={() => navigate("/literature-retrieval")}
              >
                <Plus size={18} />
                Fetch New Literature
              </button>
            </div>
          </div>

          <div className="literature-toolbar">
            <label className="literature-search">
              <Search size={18} aria-hidden="true" />
              <input
                type="search"
                placeholder="Search papers by titles, abstracts, authors, or DOI..."
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
              />
            </label>

            <label className="literature-sort">
              <span>SORT :</span>
              <select
                value={sortBy}
                onChange={(event) => setSortBy(event.target.value)}
              >
                <option value="recent">Recently Added</option>
                <option value="title">Title</option>
                <option value="journal">Journal</option>
                <option value="year">Publication Year</option>
                <option value="paperId">Paper ID</option>
                <option value="author">Author</option>
                <option value="keywords">Keywords</option>
              </select>
            </label>
          </div>
        </div>
      </header>

      <section className="recent-literature-papers">
        {isLoading ? (
          <p className="literature-history-message">
            Loading retrieval history...
          </p>
        ) : error ? (
          <p className="literature-history-message error" role="alert">
            {error}
          </p>
        ) : visiblePapers.length === 0 ? (
          <p className="literature-history-message">
            {searchQuery.trim()
              ? "No papers match your search."
              : retrievals.length
                ? "No papers are available in your retrieval history."
                : "You have not retrieved any literature yet."}
          </p>
        ) : (
          visiblePapers.map((paper, index) => {
            const paperId = getPaperId(paper);
            const paperKey = paperId || `${paper.title}-${index}`;
            const isAbstractExpanded = expandedAbstracts.has(paperKey);
            const paperUrl =
              paper.url ||
              (paper.pmid
                ? `https://europepmc.org/article/MED/${paper.pmid}`
                : "https://europepmc.org/");
            const authors = Array.isArray(paper.authors)
              ? paper.authors.filter(
                  (author) => typeof author === "string" && author.trim(),
                )
              : [];
            const keywords = Array.isArray(paper.keywords)
              ? paper.keywords.filter(
                  (keyword) => typeof keyword === "string" && keyword.trim(),
                )
              : [];

            return (
              <article className="literature-paper" key={paperKey}>
                <div className="literature-paper-content">
                  <div className="literature-paper-meta">
                    {paper.journal && <strong>{paper.journal}</strong>}
                    {paper.publication_year && (
                      <>
                        <span className="paper-meta-separator">•</span>
                        <span>{paper.publication_year}</span>
                      </>
                    )}
                    {paper.pmcid && (
                      <span className="paper-pmid">PMCID: {paper.pmcid}</span>
                    )}
                    {paper.pmid && (
                      <span className="paper-pmid">PMID: {paper.pmid}</span>
                    )}
                    {paper.doi && (
                      <span className="paper-pmid">DOI: {paper.doi}</span>
                    )}
                    <span className="paper-grounded">
                      <i />
                      Grounded
                    </span>
                  </div>

                  <h3 className="literature-paper-title">
                    {paper.title || "Untitled paper"}
                  </h3>
                  {paper.abstract && (
                    <button
                      type="button"
                      className="literature-paper-abstract"
                      onClick={() => toggleAbstract(paperKey)}
                      aria-expanded={isAbstractExpanded}
                      aria-label={`${isAbstractExpanded ? "Collapse" : "Expand"} abstract for ${paper.title || "paper"}`}
                    >
                      <span className="literature-paper-abstract-quote">
                        <span className="literature-paper-abstract-text">
                          {"“"}
                          {renderAbstractText(
                            isAbstractExpanded
                              ? paper.abstract
                              : paper.abstractPreview,
                          )}
                          {"”"}
                        </span>
                        <span className="abstract-dropdown">
                          {isAbstractExpanded ? (
                            <ChevronUp size={20} aria-hidden="true" />
                          ) : (
                            <ChevronDown size={20} aria-hidden="true" />
                          )}
                        </span>
                      </span>
                    </button>
                  )}

                  <div>
                    <div className="paper-detail-row">
                      <span className="paper-detail-label">Authors:</span>
                      <div className="paper-tags">
                        {authors.length ? (
                          authors.map((author, index) => (
                            <span
                              className="paper-tag paper-author"
                              key={`${author}-${index}`}
                            >
                              {author}
                            </span>
                          ))
                        ) : (
                          <span className="paper-tag">N/A</span>
                        )}
                      </div>
                    </div>

                    <div className="paper-detail-row">
                      <span className="paper-detail-label">Keywords:</span>
                      <div className="paper-tags">
                        {keywords.length ? (
                          keywords.map((keyword, index) => (
                            <span
                              className="paper-tag"
                              key={`${keyword}-${index}`}
                            >
                              {keyword}
                            </span>
                          ))
                        ) : (
                          <span className="paper-tag">N/A</span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="literature-paper-actions">
                  <a
                    className="paper-europe-pmc"
                    href={paperUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Europe PMC
                    <ExternalLink size={12} />
                  </a>
                  <a
                    className="paper-view-button"
                    href={paperUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    View Paper
                    <ExternalLink size={12} />
                  </a>
                </div>
              </article>
            );
          })
        )}
      </section>
    </main>
  );
};

export default RecentLiterature;
