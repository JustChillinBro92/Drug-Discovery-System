import { useContext, useState } from "react";

import {
  Atom,
  Germ,
  Dna,
  TriangleAlert,
  ScrollText,
  PanelLeftOpen,
  MonitorDot,
  NotebookText,
  CalendarDays,
  ListChevronsUpDown,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

import CollapsedSessionbar from "./CollapsedSessionbar";
import { StoreContext } from "../../context/storeContext";

import "./Sessionbar.css";

const Sessionbar = () => {
  const {
    conversationId,
    conversationState,
    conversationStateError,
  } = useContext(StoreContext);
  const [closeSessionPanel, setCloseSessionPanel] = useState(false);
  const [expandedItems, setExpandedItems] = useState(new Set());

  const getId = (paper) => {
    if (paper.pmcid) return paper.pmcid;
    if (paper.pmid) return paper.pmid;
    if (paper.doi) return paper.doi;
  };

  const getIdType = (id) => {
    if (/^PMC\d+$/.test(id)) return "PMCID";
    if (/^\d+$/.test(id)) return "PMID";
    if (/^10\.\d{4,9}\/\S+$/.test(id)) return "DOI";

    return "Unknown";
  };

  const analyzedCompounds = conversationState?.analyzed_compounds ?? [];
  const literatureRetrievals = conversationState?.literature_retrievals ?? {};
  const referencedPapers = Object.values(literatureRetrievals)
    .flatMap((retrieval) => retrieval.referenced_papers ?? [])
    .filter((paper) => getId(paper));
  const referencedPaperCount = Array.isArray(
    conversationState?.referenced_paper_ids,
  )
    ? conversationState.referenced_paper_ids.length
    : referencedPapers.length;
  const isLoadingState = Boolean(
    conversationId && !conversationState && !conversationStateError,
  );

  const toggleCompound = (id) => {
    setExpandedItems((prev) => {
      const updated = new Set(prev);

      if (updated.has(id)) updated.delete(id);
      else updated.add(id);

      return updated;
    });
  };

  const sessionPanelAction = () => {
    setCloseSessionPanel(!closeSessionPanel);
  };

  return !closeSessionPanel ? (
    <div className="sessionbar">
      <div className="title-container">
        <div className="title">
          <h2>
            Current
            <MonitorDot className="monitor" />
          </h2>
          <h2 style={{ fontSize: "22px" }}>Research Session</h2>
          <h3 className="current-session-id">
            Session ID: <code>{conversationId || "Not started"}</code>
          </h3>
        </div>
        <div className="panel-close">
          <PanelLeftOpen size={24} onClick={sessionPanelAction} />
        </div>
      </div>

      <div className="navigations-container">
        <div className="navigations">
          <div className="navigation-divider" aria-hidden="true" />
          <ul className="compounds">
            <span>
              <Atom size={16} />
              <h4>Active Compounds</h4>
              <p className="qty">{analyzedCompounds.length}</p>
              <ListChevronsUpDown className="icon" size={22} />
            </span>
            <div className="session-items">
              {analyzedCompounds.map((compound) => {
                const compoundData = compound.compound_details.compound;
                const isExpanded = expandedItems.has(compoundData.chembl_id);

                return (
                  <li
                    key={compoundData.chembl_id}
                    onClick={() => toggleCompound(compoundData.chembl_id)}
                  >
                    <div className="compound">
                      <p>{compoundData.canonical_name}</p>
                      {isExpanded ? (
                        <ChevronUp size={20} />
                      ) : (
                        <ChevronDown size={20} />
                      )}
                    </div>

                    {isExpanded && (
                      <div className="summary">
                        <span>
                          <Dna size={16} />
                          <h5>Target Proteins</h5>
                          <p className="qty">
                            {compound.summary?.protein_count ?? "—"}
                          </p>
                        </span>
                        <span>
                          <TriangleAlert size={16} />
                          <h5>Potential Side Effects</h5>
                          <p className="qty">
                            {compound.summary?.side_effect_count ?? "—"}
                          </p>
                        </span>
                        <span>
                          <Germ size={16} />
                          <h5>Treatable Diseases</h5>
                          <p className="qty">
                            {compound.summary?.treatable_disease_count ?? "—"}
                          </p>
                        </span>
                      </div>
                    )}
                  </li>
                );
              })}
              {analyzedCompounds.length === 0 && (
                <li className="session-empty">
                  {isLoadingState
                    ? "Loading session data..."
                    : "No compounds analyzed in this session."}
                </li>
              )}
            </div>
          </ul>

          <ul className="papers">
            <span>
              <ScrollText size={16} />
              <h4>Referenced Papers</h4>
              <p className="qty">{referencedPaperCount}</p>
              <ListChevronsUpDown className="icon" size={22} />
            </span>
            <div className="session-items">
              {Object.entries(literatureRetrievals).flatMap(
                ([retrievalId, retrieval]) =>
                  (retrieval.referenced_papers ?? [])
                    .filter((paper) => getId(paper))
                    .map((paper, index) => {
                      const paper_id = getId(paper);
                      const isExpanded = expandedItems.has(paper_id);

                      return (
                        <li
                          key={`${retrievalId}-${paper_id}-${index}`}
                          onClick={() => toggleCompound(paper_id)}
                        >
                          <div className="compound">
                            <div className="id">
                              <h5>{getIdType(paper_id)}:</h5>
                              <p>{paper_id}</p>
                            </div>
                            {isExpanded ? (
                              <ChevronUp size={20} />
                            ) : (
                              <ChevronDown size={20} />
                            )}
                          </div>
                          {isExpanded && (
                            <div className="paper-summary">
                              <span>
                                <NotebookText size={11} />
                                <h5>Journal:</h5>
                                <p className="desc">{paper.journal}</p>
                              </span>
                              <span>
                                <CalendarDays size={11} />
                                <h5>Year:</h5>
                                <p className="desc year">
                                  {paper.publication_year}
                                </p>
                              </span>
                            </div>
                          )}
                        </li>
                      );
                    }),
              )}
              {referencedPapers.length === 0 && (
                <li className="session-empty">
                  {isLoadingState
                    ? "Loading session data..."
                    : "No referenced papers in this session."}
                </li>
              )}
            </div>
          </ul>
          {conversationStateError && (
            <p className="session-state-error" role="alert">
              {conversationStateError}
            </p>
          )}
        </div>
      </div>
    </div>
  ) : (
    <CollapsedSessionbar sessionPanelAction={sessionPanelAction} />
  );
};

export default Sessionbar;
