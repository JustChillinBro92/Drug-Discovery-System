import { useState } from "react";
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

import "./CompoundAnalysis.css";

import { compound_data, data } from "../../assets/data";

const CompoundAnalysis = () => {
  const compounds = data.state.analyzed_compounds;
  const [activeIndex, setActiveIndex] = useState(0);
  const activeCompoundDetails = compounds[activeIndex]?.compound_details;
  const compoundDetails = activeCompoundDetails
    ? {
        ...activeCompoundDetails,
        ...(activeCompoundDetails.compound.chembl_id ===
        compound_data.compound.chembl_id
          ? {
              proteins: compound_data.proteins,
              side_effects: compound_data.side_effects,
              diseases: compound_data.diseases,
            }
          : {}),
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

        <form className="analysis-form">
          <div className="compound-input">
            <FlaskConical size={18} />
            <input type="text" placeholder="Enter compound name" />
            <button type="button" className="clear-input">
              <X size={17} />
            </button>
          </div>
          <button type="submit" className="run-analysis">
            <CirclePlus size={17} />
            <span>Add Compound</span>
          </button>
          <button type="submit" className="run-analysis">
            <Play size={17} />
            <span>Run Analysis</span>
          </button>
        </form>

        <div className="quick-samples">
          <span className="quick-samples-label">Quick Samples :</span>
          <button type="button" className="sample">
            Aspirin
          </button>
          <button type="button" className="sample">
            Ibuprofen
          </button>
          <button type="button" className="sample">
            Paracetamol
          </button>
          <button type="button" className="sample">
            Atorvastatin
          </button>
          <button type="button" className="sample">
            Doxorubicin
          </button>
        </div>

        <div className="analyzed-compounds">
          <div className="analyzed-compounds-heading">
            <span>
              <SquareMenu size={16} /> Compound Queue (To be analyzed) :
            </span>
            <span className="count">3 in workspace</span>
          </div>
          <div className="analyzed-compounds-list">
            <button type="button" className="queue-item">
              <p>Aspirin</p>
              <Trash2 className="remove" size={15} />
            </button>
            <button type="button" className="queue-item">
              <p>Ibuprofen</p>
              <Trash2 className="remove" size={15} />
            </button>
            <button type="button" className="queue-item">
              <p>Paracetamol</p>
              <Trash2 className="remove" size={15} />
            </button>
          </div>
        </div>
      </section>

      {compoundDetails && (
        <Compound
          compound_details={compoundDetails}
          onPrevious={() => setActiveIndex((index) => Math.max(index - 1, 0))}
          onNext={() =>
            setActiveIndex((index) => Math.min(index + 1, compounds.length - 1))
          }
          hasPrevious={activeIndex > 0}
          hasNext={activeIndex < compounds.length - 1}
          currentIndex={activeIndex}
          totalCompounds={compounds.length}
        />
      )}
    </main>
  );
};

export default CompoundAnalysis;
