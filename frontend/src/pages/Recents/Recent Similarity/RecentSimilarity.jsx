import { useState, useMemo, useContext } from "react";
import {
  CircleCheck,
  CirclePile,
  Download,
  Plus,
  Search,
  Target,
} from "lucide-react";

import { StoreContext } from "../../../context/storeContext";

import "./RecentSimilarity.css";

const emptyList = [];

const RecentSimilarity = () => {
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState("recent");
  const {
    conversationId,
    conversationState,
    conversationStateError,
  } = useContext(StoreContext);
  const analyzedCompounds =
    conversationState?.analyzed_compounds ?? emptyList;
  const similarityResults =
    conversationState?.similarity_results ?? emptyList;
  const isLoadingState = Boolean(
    conversationId && !conversationState && !conversationStateError,
  );

  const compoundsById = useMemo(
    () =>
      new Map(
        analyzedCompounds.map((entity) => [
          entity.compound_details.compound.chembl_id,
          entity.compound_details,
        ]),
      ),
    [analyzedCompounds],
  );

  const visibleGroups = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();
    const groups = new Map();

    similarityResults.forEach((result, index) => {
      let group = groups.get(result.query_chembl_id);
      if (!group) {
        group = {
          queryChemblId: result.query_chembl_id,
          queryCompound: result.query_compound,
          queryOriginalText: result.query_original_text,
          lastIndex: index,
          results: [],
        };
        groups.set(result.query_chembl_id, group);
      }

      group.lastIndex = index;
      group.queryCompound = result.query_compound;
      group.queryOriginalText = result.query_original_text;
      group.results.push(result);
    });

    return Array.from(groups.values())
      .map((group) => ({
        ...group,
        compoundDetails: compoundsById.get(group.queryChemblId),
      }))
      .filter((group) => {
        if (!normalizedQuery) return true;
        const compound = group.compoundDetails?.compound;
        const text = [
          group.queryOriginalText,
          group.queryCompound,
          compound?.canonical_name,
          compound?.chembl_id,
          compound?.molecular_formula,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return text.includes(normalizedQuery);
      })
      .sort((a, b) => {
        const compoundA = a.compoundDetails?.compound;
        const compoundB = b.compoundDetails?.compound;
        if (sortBy === "name") {
          return (compoundA?.canonical_name ?? "").localeCompare(
            compoundB?.canonical_name ?? "",
          );
        }
        if (sortBy === "compoundId") {
          return a.queryChemblId.localeCompare(b.queryChemblId);
        }
        if (sortBy === "weight") {
          return (
            (a.compoundDetails?.properties?.molecular_weight ?? 0) -
            (b.compoundDetails?.properties?.molecular_weight ?? 0)
          );
        }
        if (sortBy === "logp") {
          return (
            (a.compoundDetails?.properties?.logp ?? 0) -
            (b.compoundDetails?.properties?.logp ?? 0)
          );
        }
        return b.lastIndex - a.lastIndex;
      })
  }, [compoundsById, searchQuery, similarityResults, sortBy]);

  return (
    <main className="recent-compounds">
      <header className="recent-similarity-card recent-similarity-header">
        <div className="recent-compounds-heading">
          <div>
            <div className="recent-compounds-route">
              <span>COMPOUND DISCOVERY</span>
              <span>/</span>
              <strong>RECENT SIMILARITY</strong>
            </div>
            <h1>Recent Similarity Registry</h1>
            <p>
              Session catalog of analyzed similar compounds of query compounds
              and their similarity score
            </p>
          </div>

          <div className="recent-compounds-actions">
            <button type="button" className="export-button">
              <Download size={16} />
              Export CSV
            </button>
            <button type="button" className="screen-button">
              <Plus size={18} />
              Screen New Similarity
            </button>
          </div>
        </div>

        <div className="recent-compounds-toolbar">
          <label className="recent-compounds-search">
            <Search size={18} />
            <input
              type="search"
              placeholder="Filter query compounds by name, ChEMBL ID, formula..."
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
            />
          </label>

          <label className="recent-compounds-sort">
            <span>SORT :</span>
            <select
              value={sortBy}
              onChange={(event) => setSortBy(event.target.value)}
            >
              <option value="recent">Recently Added</option>
              <option value="name">Compound Name</option>
              <option value="compoundId">Compound ID</option>
              <option value="weight">Molecular Weight</option>
              <option value="logp">LogP Value</option>
            </select>
          </label>
        </div>
      </header>

      <section className="recent-similarity-compound">
        {conversationStateError ? (
          <p className="recent-empty-state" role="alert">
            {conversationStateError}
          </p>
        ) : isLoadingState ? (
          <p className="recent-empty-state" role="status">
            Loading recent similarity results...
          </p>
        ) : visibleGroups.length === 0 ? (
          <div className="compound-empty-state">
            <div className="empty-state-content">
              <div className="compound-empty-icon">
                <Target size={22} aria-hidden="true" />
              </div>
              <span className="compound-empty-eyebrow">
                RECENT SIMILARITY
              </span>
              <h2>
                {similarityResults.length === 0
                  ? "No similarity analysis yet"
                  : "No matching analyses"}
              </h2>
              <p>
                {similarityResults.length === 0
                  ? "Run a similarity analysis in this session to see query compounds and their matching targets here."
                  : "Try another query compound name, ChEMBL ID, or molecular formula."}
              </p>
            </div>
          </div>
        ) : (
          <>
            {visibleGroups.map((group) => {
              const compoundDetails = group.compoundDetails;
              const compound = compoundDetails?.compound;
              const queryChemblId = group.queryChemblId;
              const compoundName =
                compound?.canonical_name ??
                group.queryCompound ??
                group.queryOriginalText ??
                queryChemblId;
              const synonyms = compound?.synonyms ?? [];

              return (
                <div
                  className="recent-similarity-card similarity-group"
                  key={queryChemblId}
                >
                  <header className="title-container">
                    <div className="icon">
                      <CirclePile size={16} />
                    </div>
                    <div className="title">
                      <h2>
                        {compoundName}
                        <span>{compound?.chembl_id ?? queryChemblId}</span>
                        {compound?.molecular_formula && (
                          <span>{compound.molecular_formula}</span>
                        )}
                      </h2>
                      <h3>
                        <div className="synonyms">
                          {synonyms.map((s, index) => {
                            return (
                              <span key={s.syn_type}>
                                <p style={{ width: "fit-content" }}>
                                  {s.syn_type}:{" "}
                                </p>
                                <p>{s.molecule_synonym}</p>
                                {index !== synonyms.length - 1 && (
                                  <span className="dot">.</span>
                                )}
                              </span>
                            );
                          })}
                        </div>

                        <div className="compounds-legend">
                          {compoundDetails?.properties?.lipinski
                            ?.overall_pass === true ? (
                            <span className="legend-item compliant">
                              <CircleCheck size={13} />
                              Lipinski Compliant
                            </span>
                          ) : compoundDetails?.properties?.lipinski
                              ?.overall_pass === false ? (
                            <span className="legend-item flagged">
                              Lipinski Flagged
                            </span>
                          ) : null}
                        </div>
                      </h3>
                    </div>
                  </header>

                  <div className="similarity-results-grid">
                    {group.results.map((result, index) => {
                      const targetCompound = compoundsById.get(
                        result.chembl_id,
                      )?.compound;
                      const score = Number(result.similarity_score) || 0;
                      const scorePercent = Math.round(score * 100);

                      return (
                        <article
                          className="similar-compound-card"
                          key={`${queryChemblId}-${result.chembl_id}-${index}`}
                        >
                          <div className="similar-compound-card-heading">
                            <h2>
                              {targetCompound?.canonical_name ??
                                result.compound_name ??
                                result.compound_original_text ??
                                result.chembl_id}
                            </h2>
                            <div className="score">
                              {scorePercent}%
                              <div className="score-bar">
                                <div
                                  className="bar-fill"
                                  style={{ width: `${scorePercent}%` }}
                                ></div>
                              </div>
                            </div>
                          </div>

                          <div className="similar-compound-card-details">
                            <div className="details">
                              <span>
                                {targetCompound?.chembl_id ?? result.chembl_id}
                              </span>
                              {targetCompound?.molecular_formula && (
                                <span>{targetCompound.molecular_formula}</span>
                              )}
                            </div>

                            <div className="compounds-legend">
                              {score >= 0.7 ? (
                                <span className="moderate-legend-item compliant">
                                  Very High Similarity
                                </span>
                              ) : score >= 0.5 ? (
                                <span className="legend-item compliant">
                                  High Similarity
                                </span>
                              ) : score >= 0.3 ? (
                                <span className="moderate-legend-item moderate">
                                  Moderate Similarity
                                </span>
                              ) : (
                                <span className="legend-item flagged">
                                  Low Similarity
                                </span>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </>
        )}
      </section>
    </main>
  );
};

export default RecentSimilarity;
