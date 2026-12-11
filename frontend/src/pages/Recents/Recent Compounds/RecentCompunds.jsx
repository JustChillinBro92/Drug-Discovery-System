import { useState, useContext, useMemo } from "react";
import {
  Download,
  FlaskConical,
  Plus,
  Search,
  SquareArrowOutUpRight,
} from "lucide-react";

import { StoreContext } from "../../../context/storeContext";

import "./RecentCompunds.css";

const RecentCompunds = () => {
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState("recent");

  const {
    url,
    conversationId,
    conversationState,
    conversationStateError,
  } = useContext(StoreContext);
  const compounds = useMemo(
    () =>
      (conversationState?.analyzed_compounds ?? []).map(
        (entity) => entity.compound_details,
      ),
    [conversationState],
  );
  const isLoadingState = Boolean(
    conversationId && !conversationState && !conversationStateError,
  );

  const visibleCompounds = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();

    const filteredCompounds = compounds
      .map((c, index) => {
        const compound = c.compound;
        const properties = c.properties;
        if (!normalizedQuery) {
          return {
            c,
            index,
            searchScore: 0,
          };
        }

        const name = compound.canonical_name?.toLowerCase() || "";

        const text = [
          compound.canonical_name,
          compound.chembl_id,
          compound.molecular_formula,
          properties.molecular_weight,
          properties.logp,
          properties.lipinski?.overall_pass ? "pass" : "fail",
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();

        if (name.startsWith(normalizedQuery)) {
          return {
            c,
            index,
            searchScore: 2,
          };
        }

        if (text.includes(normalizedQuery)) {
          return {
            c,
            index,
            searchScore: 1,
          };
        }

        return null;
      })
      .filter(Boolean)

    return filteredCompounds
      .sort((a, b) => {
        // Search relevance first
        if (normalizedQuery && a.searchScore !== b.searchScore) {
          return b.searchScore - a.searchScore;
        }

        // Then user's selected sorting
        if (sortBy === "name")
          return a.c.compound.canonical_name.localeCompare(b.c.compound.canonical_name);
        if (sortBy === "compoundId")
          return a.c.compound.chembl_id.localeCompare(b.c.compound.chembl_id);
        if (sortBy === "weight")
          return a.c.properties.molecular_weight - b.c.properties.molecular_weight;
        if (sortBy === "logp")
          return a.c.properties.logp - b.c.properties.logp;
        return b.index - a.index;
      })
      .map(({ c }) => c);
  }, [compounds, searchQuery, sortBy]);

  const isEmptyState =
    !conversationStateError && !isLoadingState && visibleCompounds.length === 0;

  
  return (
    <main className="recent-compounds">
      <section className="recent-compounds-card recent-compounds-header">
        <div className="recent-compounds-heading">
          <div>
            <div className="recent-compounds-route">
              <span>COMPOUND DISCOVERY</span>
              <span>/</span>
              <strong>RECENT COMPOUNDS</strong>
            </div>
            <h1>Recent Compounds Registry</h1>
            <p>
              Session catalog of analyzed compounds, their properties 
              and Lipinski compliance
            </p>
          </div>

          <div className="recent-compounds-actions">
            <button type="button" className="export-button">
              <Download size={16} />
              Export CSV
            </button>
            <button type="button" className="screen-button">
              <Plus size={18} />
              Screen New Molecule
            </button>
          </div>
        </div>

        <div className="recent-compounds-toolbar">
          <label className="recent-compounds-search">
            <Search size={18} />
            <input
              type="search"
              placeholder="Filter compounds by name, ChEMBL ID, formula..."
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
      </section>

      <section
        className={`recent-compounds-card${
          isEmptyState ? " recent-compounds-empty" : ""
        }${isLoadingState ? " recent-compounds-loading" : ""}`}
      >
        {conversationStateError ? (
          <p className="recent-empty-state" role="alert">
            {conversationStateError}
          </p>
        ) : isLoadingState ? (
          <p className="recent-empty-state recent-loading-state" role="status">
            Loading recent compounds...
          </p>
        ) : visibleCompounds.length === 0 ? (
          <div className="compound-empty-state">
            <div className="empty-state-content">
              <div className="compound-empty-icon">
                <FlaskConical size={22} aria-hidden="true" />
              </div>
              <span className="compound-empty-eyebrow">
                RECENT COMPOUNDS
              </span>
              <h2>
                {compounds.length === 0
                  ? "No compounds analyzed yet"
                  : "No matching compounds"}
              </h2>
              <p>
                {compounds.length === 0
                  ? "Analyze a compound in this session to see its properties and Lipinski compliance here."
                  : "Try another compound name, ChEMBL ID, or molecular formula."}
              </p>
            </div>
          </div>
        ) : (
          <>
            <div className="compounds-heading">
              <div className="compounds-title">
                <h4>All Registry Entries</h4>
                <span>
                  {visibleCompounds.length} of {compounds.length}
                </span>
              </div>
              <div className="compounds-legend">
                <span className="legend-item compliant">
                  <i className="legend-dot compliant-dot" />
                  Lipinski Compliant
                </span>
                <span className="legend-item flagged">
                  <i className="legend-dot flagged-dot" />
                  Lipinski Flagged
                </span>
              </div>
            </div>

            <div className="grid-headings">
              <p>STRUCTURE</p>
              <p>COMPOUND NAME</p>
              <p>COMPOUND ID</p>
              <p>MOL FORMULA</p>
              <p>MOL WGT</p>
              <p>LOGP</p>
              <p>LIPINSKI</p>
              <p>ACTIONS</p>
            </div>

            <div className="list">
              {visibleCompounds.map((c) => {
                const compound = c.compound;
                const properties = c.properties;
                const synonyms = compound.synonyms ?? [];
                const imageUrl = `${url}image/${encodeURIComponent(compound.chembl_id)}.svg`;

                return (
                  <div className="list-item" key={compound.chembl_id}>
                    <div className="img">
                      <img src={imageUrl} alt="" />
                    </div>
                    <div className="item">
                      <h5>{compound.canonical_name}</h5>
                      {synonyms.map((s, index) => {
                        return (
                          <h3 key={s.syn_type}>
                            <p style={{ width: "fit-content" }}>{s.syn_type}: </p>
                            <p>{s.molecule_synonym}</p>
                            {index !== synonyms.length - 1 && (
                              <p className="dot">.</p>
                            )}
                          </h3>
                        );
                      })}
                    </div>
                    <div className="item">
                      <h5>{compound.chembl_id}</h5>
                    </div>
                    <div className="item">
                      <h3>{compound.molecular_formula}</h3>
                    </div>
                    <div className="item">
                      <h3>{properties.molecular_weight.toFixed(2)} Da</h3>
                    </div>
                    <div className="item">
                      <h3>{properties.logp.toFixed(2)}</h3>
                    </div>
                    <div className="item">
                      {properties.lipinski?.overall_pass ? (
                        <span className="pass">
                          <i className="legend-dot compliant-dot" />
                          <p>Pass</p>
                        </span>
                      ) : (
                        <span className="fail">
                          <i className="legend-dot flagged-dot" />
                          <p>Fail</p>
                        </span>
                      )}
                    </div>
                    <div className="item">
                      <span className="view">
                        <h3>View</h3>
                        <SquareArrowOutUpRight size={11} />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>
    </main>
  );
};

export default RecentCompunds;
