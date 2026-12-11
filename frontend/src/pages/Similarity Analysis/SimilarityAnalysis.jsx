import { useContext, useMemo, useState } from "react";
import {
  FlaskConical,
  Play,
  Microscope,
  CirclePlus,
  Trash2,
  X,
  Target,
} from "lucide-react";

import Similarity from "../../components/Similarity/Similarity";
import { StoreContext } from "../../context/storeContext";
import { authenticatedFetch } from "../../lib/api";

import "../Compound Analysis/CompoundAnalysis.css";
import "./SimilarityAnalysis.css";

const SimilarityAnalysis = () => {
  const {
    backendUrl,
    conversationId,
    ensureConversation,
    conversationState,
    refreshConversationState,
  } = useContext(StoreContext);
  const [compoundInput, setCompoundInput] = useState("");
  const [queryCompound, setQueryCompound] = useState("");
  const [targetCompounds, setTargetCompounds] = useState([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState("");
  const [analysisResult, setAnalysisResult] = useState(null);

  const currentAnalysisResult =
    analysisResult?.conversationId === conversationId ? analysisResult : null;
  const analyzedCompounds =
    currentAnalysisResult?.analyzedCompounds ??
    conversationState?.analyzed_compounds ??
    [];
  const persistedLatestResult = conversationState?.similarity_results?.at(-1);
  const persistedResults = useMemo(() => {
    if (!persistedLatestResult) return [];
    return (conversationState?.similarity_results ?? []).filter(
      (result) =>
        result.query_chembl_id === persistedLatestResult.query_chembl_id &&
        result.query_original_text ===
          persistedLatestResult.query_original_text,
    );
  }, [conversationState?.similarity_results, persistedLatestResult]);
  const visibleResult =
    currentAnalysisResult ??
    (persistedLatestResult
      ? {
          queryChemblId: persistedLatestResult.query_chembl_id,
          results: persistedResults,
        }
      : null);
  const referenceEntity = analyzedCompounds.find(
    (entity) =>
      entity.compound_details.compound.chembl_id ===
      visibleResult?.queryChemblId,
  );
  const referenceDetails =
    (referenceEntity
      ? {
          ...referenceEntity.compound_details,
          summary: referenceEntity.summary,
        }
      : null) ??
    (currentAnalysisResult?.queryChemblId === visibleResult?.queryChemblId
      ? currentAnalysisResult?.referenceCompoundDetails
      : null);

  const addQueryCompound = (event) => {
    event.preventDefault();
    const name = compoundInput.trim();
    if (!name) {
      setError("Enter a compound name to add as the query compound.");
      return;
    }
    if (queryCompound) {
      setError("Remove the current query compound before adding another.");
      return;
    }
    if (
      targetCompounds.some(
        (compound) => compound.toLowerCase() === name.toLowerCase(),
      )
    ) {
      setError("The query compound is already in the target queue.");
      return;
    }

    setQueryCompound(name);
    setCompoundInput("");
    setError("");
  };

  const addTargetCompound = (compoundName = compoundInput) => {
    const name = compoundName.trim();
    if (!name) {
      setError("Enter a compound name to add to the target queue.");
      return;
    }
    if (targetCompounds.length >= 5) {
      setError("The target queue can contain up to 5 compounds.");
      return;
    }
    if (
      name.toLowerCase() === queryCompound.trim().toLowerCase() ||
      targetCompounds.some(
        (compound) => compound.toLowerCase() === name.toLowerCase(),
      )
    ) {
      setError(`${name} is already in the query or target queue.`);
      return;
    }

    setTargetCompounds((current) => [...current, name]);
    setCompoundInput("");
    setError("");
  };

  const handleRunAnalysis = async () => {
    if (isAnalyzing) return;
    if (!queryCompound) {
      setError("Add a query compound before running similarity analysis.");
      return;
    }
    if (targetCompounds.length === 0) {
      setError("Add at least one target compound before running analysis.");
      return;
    }

    setError("");
    setIsAnalyzing(true);

    try {
      const conversationId = await ensureConversation();
      const response = await authenticatedFetch(`${backendUrl}/analyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversation_id: conversationId,
          mode: "similar_compound_search",
          query: queryCompound,
          target_compounds: targetCompounds,
        }),
      });

      let payload;
      try {
        payload = await response.json();
      } catch {
        throw new Error("The backend returned an invalid similarity response.");
      }

      if (!response.ok) {
        throw new Error(payload.detail || "Unable to run similarity analysis.");
      }
      const result = payload?.result?.data;
      if (
        !result?.compound?.chembl_id ||
        !Array.isArray(result.similarity_results) ||
        !result.properties ||
        !result.drug_likeness?.lipinski?.overall
      ) {
        throw new Error("The backend returned incomplete similarity results.");
      }

      const refreshedState = await refreshConversationState();
      const lipinski = result.drug_likeness?.lipinski;
      setAnalysisResult({
        conversationId,
        queryChemblId: result.compound.chembl_id,
        results: result.similarity_results,
        analyzedCompounds: refreshedState?.analyzed_compounds ?? [],
        referenceCompoundDetails: {
          compound: result.compound,
          properties: {
            ...result.properties,
            lipinski: {
              molecular_weight_pass: lipinski.molecular_weight.pass,
              logp_pass: lipinski.logp.pass,
              hbd_pass: lipinski.hydrogen_bond_donors.pass,
              hba_pass: lipinski.hydrogen_bond_acceptors.pass,
              overall_pass: lipinski.overall.pass,
              violations: lipinski.overall.violations,
            },
          },
        },
      });
      if (!refreshedState) {
        setError(
          "Analysis completed, but session details could not be refreshed.",
        );
      }
    } catch (analysisError) {
      setError(
        analysisError instanceof TypeError
          ? "Cannot reach the backend."
          : analysisError.message,
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <main className="compound-analysis">
      <section className="compound-card">
        <div className="compound-header">
          <div>
            <div className="route">
              <span>COMPOUND DISCOVERY</span>
              <span>/</span>
              <strong>SIMILARITY ANALYSIS</strong>
            </div>
            <h1>Compound Ingestion &amp; Similarity Analysis</h1>
            <p>
              Evaluate a reference query compound against custom target
              compounds using Tanimoto Morgan fingerprint radius-2 scoring
            </p>
          </div>
          <div className="engine-ready">
            <Microscope size={17} />
            <span>Engine Ready</span>
          </div>
        </div>

        <form className="analysis-form" onSubmit={addQueryCompound}>
          <div className="compound-input">
            <FlaskConical size={18} />
            <input
              type="text"
              placeholder="Enter compound name"
              value={compoundInput}
              onChange={(event) => setCompoundInput(event.target.value)}
              disabled={isAnalyzing}
            />
            <button
              type="button"
              className="clear-input"
              onClick={() => setCompoundInput("")}
              aria-label="Clear compound name"
              disabled={isAnalyzing}
            >
              <X size={17} />
            </button>
          </div>
          <button
            type="submit"
            className="add-compound"
            disabled={isAnalyzing || Boolean(queryCompound)}
          >
            <CirclePlus size={17} />
            <span>Add Query Compound</span>
          </button>
          <button
            type="button"
            className="add-compound"
            onClick={() => addTargetCompound()}
            disabled={isAnalyzing}
          >
            <CirclePlus size={17} />
            <span>Add Target Compound</span>
          </button>
        </form>

        <div className="quick-samples">
          <span className="quick-samples-label">Quick Samples :</span>
          {[
            "Aspirin",
            "Ibuprofen",
            "Paracetamol",
            "Atorvastatin",
            "Doxorubicin",
          ].map((sample) => (
            <button
              type="button"
              className="sample"
              key={sample}
              onClick={() => addTargetCompound(sample)}
              disabled={isAnalyzing}
            >
              {sample}
            </button>
          ))}
        </div>

        <div className="analyzed-compounds query-compound">
          <div className="analyzed-compounds-heading">
            <span>
              <Target size={16} /> Query Compound (Reference) :
            </span>
          </div>
          <div
            className="analyzed-compounds-list query-compound-list"
          >
            {queryCompound ? (
              <button
                type="button"
                className="queue-item"
                onClick={() => {
                  setQueryCompound("");
                  setAnalysisResult(null);
                }}
                disabled={isAnalyzing}
                aria-label={`Remove query compound ${queryCompound}`}
              >
                <p>{queryCompound}</p>
                <Trash2 className="remove" size={15} />
              </button>
            ) : (
              <div className="queue-empty-state">
                <span>
                  No query compound added yet. Add one above to set the
                  reference compound.
                </span>
              </div>
            )}
            <button
              type="button"
              className="run-similarity"
              onClick={handleRunAnalysis}
              disabled={
                isAnalyzing || !queryCompound || targetCompounds.length === 0
              }
            >
              <Play size={17} />
              <span>
                {isAnalyzing ? "Analyzing..." : "Run Similarity Analysis"}
              </span>
            </button>
          </div>
        </div>

        <div className="analyzed-compounds">
          <div className="analyzed-compounds-heading">
            <span>
              <Target size={16} /> Target Compounds (To be Compared) :
            </span>
            <span className="count">
              {targetCompounds.length} in workspace (Max 5)
            </span>
          </div>
          <div className="analyzed-compounds-list">
            {targetCompounds.length > 0 ? (
              targetCompounds.map((compound, index) => (
                <button
                  type="button"
                  className="queue-item"
                  key={`${compound}-${index}`}
                  onClick={() =>
                    setTargetCompounds((current) =>
                      current.filter((_, targetIndex) => targetIndex !== index),
                    )
                  }
                  disabled={isAnalyzing}
                  aria-label={`Remove ${compound} from target queue`}
                >
                  <p>{compound}</p>
                  <Trash2 className="remove" size={15} />
                </button>
              ))
            ) : (
              <div className="queue-empty-state">
                <span>
                  No target compounds added yet. Add at least one compound to
                  compare.
                </span>
              </div>
            )}
          </div>
        </div>
        {error && (
          <p className="compound-analysis-error" role="alert">
            {error}
          </p>
        )}
      </section>

      {visibleResult && referenceDetails ? (
        <Similarity
          reference_compound_details={referenceDetails}
          analyzed_compounds={analyzedCompounds}
          similarity_results={visibleResult.results}
        />
      ) : (
        <div className="compound-empty-state">
          <div className="empty-state-content">
            <div className="compound-empty-icon">
              <Target size={22} aria-hidden="true" />
            </div>
            <span className="compound-empty-eyebrow">SIMILARITY ANALYSIS</span>
            <h2>No similarity analysis yet</h2>
            <p>
              Add a query compound and at least one target compound above, then
              run the analysis to compare their molecular fingerprints.
            </p>
          </div>
        </div>
      )}
    </main>
  );
};

export default SimilarityAnalysis;
