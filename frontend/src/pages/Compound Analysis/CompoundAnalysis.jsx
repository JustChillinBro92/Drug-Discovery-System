import { useContext, useState } from "react";
import {
  FlaskConical,
  Play,
  SquareMenu,
  Microscope,
  CirclePlus,
  Trash2,
  X,
} from "lucide-react";

import Compound from "../../components/Compound/Compound";
import { StoreContext } from "../../context/storeContext";
import { authenticatedFetch } from "../../lib/api";

import "./CompoundAnalysis.css";

const CompoundAnalysis = () => {
  const {
    backendUrl,
    ensureConversation,
    conversationState,
    refreshConversationState,
  } = useContext(StoreContext);
  const [queue, setQueue] = useState([]);
  const [compoundInput, setCompoundInput] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState("");
  const compounds = conversationState?.analyzed_compounds ?? [];
  const selectedIndex = Math.min(activeIndex, Math.max(compounds.length - 1, 0));

  const addCompound = (compoundName) => {
    const name = compoundName.trim();
    if (!name) {
      setError("Enter a compound name to add it to the queue.");
      return;
    }
    if (queue.length >= 5) {
      setError("The compound queue can contain up to 5 compounds.");
      return;
    }
    if (
      queue.some((compound) => compound.toLowerCase() === name.toLowerCase())
    ) {
      setError(`${name} is already in the queue.`);
      return;
    }

    setQueue((current) => [...current, name]);
    setCompoundInput("");
    setError("");
  };

  const handleAddCompound = (event) => {
    event.preventDefault();
    addCompound(compoundInput);
  };

  const handleRunAnalysis = async () => {
    if (isAnalyzing) return;
    if (queue.length === 0) {
      setError(
        "Add at least one compound to the queue before running analysis.",
      );
      return;
    }

    setError("");
    setIsAnalyzing(true);
    let completed = 0;

    try {
      const conversationId = await ensureConversation();

      for (const compoundName of queue) {
        const response = await authenticatedFetch(`${backendUrl}/analyze`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            conversation_id: conversationId,
            mode: "molecule_analysis",
            query: compoundName,
            analysis_compounds: queue,
          }),
        });

        let analysis;
        try {
          analysis = await response.json();
        } catch {
          throw new Error(
            `The backend returned an invalid response for ${compoundName}.`,
          );
        }

        if (!response.ok) {
          throw new Error(
            analysis.detail || `Unable to analyze ${compoundName}.`,
          );
        }
        if (
          !analysis?.result?.data?.compound ||
          !analysis?.result?.data?.properties
        ) {
          throw new Error(
            `The backend returned incomplete analysis data for ${compoundName}.`,
          );
        }
        completed += 1;
      }

      setActiveIndex(0);
      setQueue([]);
      await refreshConversationState();
    } catch (analysisError) {
      setActiveIndex(0);
      if (completed > 0) {
        await refreshConversationState();
      }
      setError(
        analysisError instanceof TypeError
          ? "Cannot reach the backend."
          : analysisError.message,
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const activeEntity = compounds[selectedIndex];
  const activeCompoundDetails = activeEntity
    ? {
        ...activeEntity.compound_details,
        summary: activeEntity.summary,
      }
    : null;

  return (
    <main className="compound-analysis">
      <section className="compound-card">
        <div className="compound-header">
          <div>
            <div className="route">
              <span>COMPOUND DISCOVERY</span>
              <span>/</span>
              <strong>COMPOUND ANALYSIS</strong>
            </div>
            <h1>Compound Ingestion &amp; Cheminformatics Analysis</h1>
            <p>Enter compound name (e.g., Aspirin, Ibuprofen, Paracetamol)</p>
          </div>
          <div className="engine-ready">
            <Microscope size={17} />
            <span>Engine Ready</span>
          </div>
        </div>

        <form className="analysis-form" onSubmit={handleAddCompound}>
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
          <button type="submit" className="run-analysis" disabled={isAnalyzing}>
            <CirclePlus size={17} />
            <span>Add Compound</span>
          </button>
          <button
            type="button"
            className="run-analysis"
            onClick={handleRunAnalysis}
            disabled={isAnalyzing || queue.length === 0}
          >
            <Play size={17} />
            <span>{isAnalyzing ? "Analyzing..." : "Run Analysis"}</span>
          </button>
        </form>

        <div className="quick-samples">
          <span className="quick-samples-label">Quick Samples :</span>
          <button
            type="button"
            className="sample"
            onClick={() => addCompound("Aspirin")}
            disabled={isAnalyzing}
          >
            Aspirin
          </button>
          <button
            type="button"
            className="sample"
            onClick={() => addCompound("Ibuprofen")}
            disabled={isAnalyzing}
          >
            Ibuprofen
          </button>
          <button
            type="button"
            className="sample"
            onClick={() => addCompound("Paracetamol")}
            disabled={isAnalyzing}
          >
            Paracetamol
          </button>
          <button
            type="button"
            className="sample"
            onClick={() => addCompound("Atorvastatin")}
            disabled={isAnalyzing}
          >
            Atorvastatin
          </button>
          <button
            type="button"
            className="sample"
            onClick={() => addCompound("Doxorubicin")}
            disabled={isAnalyzing}
          >
            Doxorubicin
          </button>
        </div>

        <div className="analyzed-compounds">
          <div className="analyzed-compounds-heading">
            <span>
              <SquareMenu size={16} /> Compound Queue (To be analyzed) :
            </span>
            <span className="count">{queue.length} in workspace (Max 5)</span>
          </div>
          <div className="analyzed-compounds-list">
            {queue.length > 0 ? (
              queue.map((compound, index) => (
                <button
                  type="button"
                  className="queue-item"
                  key={`${compound}-${index}`}
                  onClick={() =>
                    setQueue((current) =>
                      current.filter((_, queueIndex) => queueIndex !== index),
                    )
                  }
                  disabled={isAnalyzing}
                  aria-label={`Remove ${compound} from queue`}
                >
                  <p>{compound}</p>
                  <Trash2 className="remove" size={15} />
                </button>
              ))
            ) : (
              <div className="queue-empty-state">
                <span>
                  No compounds added yet. Add one above or choose a quick
                  sample.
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

      {activeCompoundDetails ? (
        <Compound
          compound_details={activeCompoundDetails}
          key={activeCompoundDetails.compound.chembl_id}
          onPrevious={() =>
            setActiveIndex((index) => Math.max(index - 1, 0))
          }
          onNext={() =>
            setActiveIndex((index) =>
              Math.min(index + 1, compounds.length - 1),
            )
          }
          hasPrevious={selectedIndex > 0}
          hasNext={selectedIndex < compounds.length - 1}
          currentIndex={selectedIndex}
          totalCompounds={compounds.length}
        />
      ) : (
        <div className="compound-empty-state">
          <div className="empty-state-content">
            <div className="compound-empty-icon">
              <FlaskConical size={22} aria-hidden="true" />
            </div>
            <span className="compound-empty-eyebrow">COMPOUND ANALYSIS</span>
            <h2>No compound analyzed yet</h2>
            <p>
              Add compounds to your queue above, then run an analysis to explore
              their properties and biological data.
            </p>
          </div>
        </div>
      )}
    </main>
  );
};

export default CompoundAnalysis;
