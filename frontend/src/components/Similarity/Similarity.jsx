import { CircleCheck, SquareArrowOutUpRight, TextSearch } from "lucide-react";

import Compound from "../Compound/Compound";

import "./Similarity.css";

const Similarity = ({ 
  reference_compound_details,
  analyzed_compounds,
  similarity_results,
}) => {
  const compoundsById = new Map(
    analyzed_compounds.map((entity) => [
      entity.compound_details.compound.chembl_id,
      entity.compound_details,
    ]),
  );

  return (
    <main className="similarity-results">
      <Compound compound_details={reference_compound_details} />

      <header className="title-container">
        <div className="icon">
          <TextSearch size={16} />
        </div>

        <div className="title">
          <h2>Simulated Pairwise Tanimoto Output</h2>
          <h3>
            <div className="synonyms">
              <span>
                <p>Pairwise calculations relative to query:</p>
                <p className="compound">
                  {reference_compound_details.compound.canonical_name}
                </p>
                <p className="compound">
                  ({reference_compound_details.compound.chembl_id})
                </p>
              </span>
            </div>
            <div className="indexed">
              <CircleCheck size={17} />
              <p>INDEXED</p>
            </div>
          </h3>
        </div>
      </header>

      <section className="recent-compounds-card">
        <div className="compounds-heading">
          <div className="compounds-title">
            <h4>All Registry Entries</h4>
            <span>{similarity_results.length}</span>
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
          <p>COMPOUND NAME</p>
          <p>TANIMOTO SCORE</p>
          <p>COMPOUND ID</p>
          <p>MOL FORMULA</p>
          <p>MOL WGT</p>
          <p>LIPINSKI</p>
          <p>ACTIONS</p>
        </div>

        <div className="list">
          {similarity_results.map((result, index) => {
            const compound_details = compoundsById.get(result.chembl_id);
            const compound = compound_details?.compound;
            const synonyms = compound?.synonyms ?? [];
            const properties = compound_details?.properties;
            const score = result.similarity_score;
            const scoreLabel = score.toFixed(2);

            return (
              <div
                className="list-item"
                key={`${result.chembl_id}-${index}`}
              >
                <div className="item">
                  <h5>{compound?.canonical_name ?? result.compound_name}</h5>
                  {synonyms?.map((s, synonymIndex) => {
                    return (
                      <h3 key={s.syn_type}>
                        <p style={{ width: "fit-content" }}>{s.syn_type}: </p>
                        <p>{s.molecule_synonym}</p>
                        {synonymIndex !== synonyms.length - 1 && (
                          <p className="dot">.</p>
                        )}
                      </h3>
                    );
                  })}
                </div>

                <div className="item">
                  <div className="score">
                    <h3>{scoreLabel}</h3>
                    <div className="score-bar">
                      <div
                        className="bar-fill"
                        style={{ width: `${score * 100}%` }}
                      ></div>
                    </div>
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

                <div className="item">
                  <h5>{result.chembl_id}</h5>
                </div>

                <div className="item">
                  <h3>{compound?.molecular_formula ?? "—"}</h3>
                </div>

                <div className="item">
                  <h3>
                    {properties?.molecular_weight?.toFixed(2) ?? "—"} Da
                  </h3>
                </div>

                <div className="item">
                  {properties?.lipinski?.overall_pass ? (
                    <span className="pass">
                      <i className="legend-dot compliant-dot" />
                      <p>Pass</p>
                    </span>
                  ) : properties?.lipinski ? (
                    <span className="fail">
                      <i className="legend-dot flagged-dot" />
                      <p>Fail</p>
                    </span>
                  ) : (
                    <span>—</span>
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
      </section>
    </main>
  );
};

export default Similarity;
