import { useContext, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  CircleCheck,
  ShieldCheck,
  TriangleAlert,
  CirclePile,
} from "lucide-react";

import { StoreContext } from "../../context/storeContext";

import "./Compound.css";

const excludedProteinFields = new Set([
  "component_description",
  "activities_no",
  "component_type",
  "proteins_name",
  "protein_name",
]);

const formatFieldLabel = (field) =>
  field
    .split("_")
    .map((part) => {
      const lowerPart = part.toLowerCase();
      if (lowerPart === "id") return "ID";
      if (lowerPart === "uniprot") return "UniProt";
      if (lowerPart === "chembl") return "ChEMBL";
      if (lowerPart === "meddra") return "MedDRA";
      if (lowerPart === "mesh") return "MeSH";
      return `${part[0].toUpperCase()}${part.slice(1)}`;
    })
    .join(" ");

const formatFieldValue = (value) => {
  if (value === null || value === undefined) {
    return "—";
  }

  if (Array.isArray(value)) {
    return value.length > 0 ? value.join(", ") : "—";
  }

  if (typeof value === "object") {
    return JSON.stringify(value);
  }

  return String(value);
};

const CompoundDataField = ({ label, value, previewLength = 150 }) => {
  const [expanded, setExpanded] = useState(false);
  const formattedValue = formatFieldValue(value);
  const canCollapse = formattedValue.length > previewLength;
  const toggleExpanded = () => setExpanded((isExpanded) => !isExpanded);

  return (
    <div className="compound-data-field">
      <span>{label}</span>
      <div
        className={`compound-data-value${canCollapse ? " expandable" : ""}${expanded ? " expanded" : ""}`}
        onClick={canCollapse ? toggleExpanded : undefined}
        onKeyDown={(event) => {
          if (canCollapse && (event.key === "Enter" || event.key === " ")) {
            event.preventDefault();
            toggleExpanded();
          }
        }}
        role={canCollapse ? "button" : undefined}
        tabIndex={canCollapse ? 0 : undefined}
        aria-label={canCollapse ? `${expanded ? "Collapse" : "Expand"} ${label}` : undefined}
        aria-expanded={canCollapse ? expanded : undefined}
      >
        <strong>
          {canCollapse && !expanded
            ? `${formattedValue.slice(0, previewLength)}…`
            : formattedValue}
        </strong>
        {canCollapse && (
          <span className={`compound-data-toggle${expanded ? " expanded" : ""}`} aria-hidden="true">
            {expanded ? (
              <ChevronUp size={16} />
            ) : (
              <ChevronDown size={16} />
            )}
          </span>
        )}
      </div>
    </div>
  );
};

const renderFields = (fields) =>
  fields.map(([label, value, previewLength]) => (
    <CompoundDataField
      key={label}
      label={label}
      value={value}
      previewLength={previewLength}
    />
  ));

const Compound = ({
  compound_details,
  onPrevious,
  onNext,
  hasPrevious,
  hasNext,
  currentIndex,
  totalCompounds,
}) => {
  const compound = compound_details.compound;
  const properties = compound_details.properties;
  const synonyms = compound.synonyms ?? [];
  const targetProteins = compound_details.proteins ?? [];
  const sideEffects = compound_details.side_effects ?? [];
  const treatableDiseases = compound_details.diseases ?? [];

  const { url } = useContext(StoreContext);
  const imageUrl = `${url}image/${encodeURIComponent(compound.chembl_id)}.svg`;

  return (
    <main className="compound">
      <header className="title-container">
        <div className="icon">
          <CirclePile size={16} />
        </div>
        <div className="title">
          <h2>{compound.canonical_name}</h2>
          <h3>
            <div className="synonyms">
              {synonyms.map((s, index) => {
                return (
                  <span key={s.syn_type}>
                    <p style={{ width: "fit-content" }}>{s.syn_type}: </p>
                    <p>{s.molecule_synonym}</p>
                    {index !== synonyms.length - 1 && (
                      <span className="dot">.</span>
                    )}
                  </span>
                );
              })}
            </div>

            {(hasPrevious || hasNext) && (
              <div className="compound-navigation">
                <button
                  type="button"
                  onClick={onPrevious}
                  disabled={!hasPrevious}
                  aria-label="Previous compound"
                  title="Previous compound"
                >
                  <ChevronLeft size={16} />
                  <p>Previous</p>
                </button>
                <span>
                  {currentIndex + 1} / {totalCompounds}
                </span>
                <button type="button" onClick={onNext} disabled={!hasNext}>
                  <p>Next</p>
                  <ChevronRight size={16} />
                </button>
              </div>
            )}

            <div className="indexed">
              <CircleCheck size={17} />
              <p>INDEXED</p>
            </div>
          </h3>
        </div>
      </header>

      <section className="compound-container">
        <div className="compound-item">
          <div className="compound-details">
            <div className="item">
              <div className="title-container">
                <div className="title">
                  <h2>Compound Information</h2>
                </div>
              </div>

              <div className="details">
                <div className="items">
                  <h3>SMILES</h3>
                  <span>{compound.smiles}</span>
                </div>
                <div className="items">
                  <h3>INCHIKEY</h3>
                  <span>{compound.inchikey}</span>
                </div>
                <div className="items cluster">
                  <div className="cluster-item">
                    <h3>MOLECULAR FORMULA</h3>
                    <span>{compound.molecular_formula}</span>
                  </div>
                  <div className="cluster-item">
                    <h3>CHEMBL ID</h3>
                    <span>{compound.chembl_id}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="image">
              <img
                src={imageUrl}
                alt={`${compound.canonical_name} structure`}
                onError={(event) => {
                  event.currentTarget.alt = "Compound structure unavailable";
                }}
              />
            </div>
          </div>

          <div className="lipinski">
            <div className="title">
              <h2>Lipinski's Rule of 5</h2>
              <ShieldCheck size={18} />
            </div>

            <div className="details">
              <div className="items">
                <h4>MW &le; 500 Da</h4>
                <div className="value">
                  <h4>{properties.molecular_weight.toFixed(2)}</h4>
                  {properties.lipinski.molecular_weight_pass ? (
                    <p className="pass">PASS</p>
                  ) : (
                    <p className="fail">FAIL</p>
                  )}
                </div>
              </div>
              <div className="items">
                <h4>LogP &le; 5</h4>
                <div className="value">
                  <h4>{properties.logp.toFixed(2)}</h4>
                  {properties.lipinski.logp_pass ? (
                    <p className="pass">PASS</p>
                  ) : (
                    <p className="fail">FAIL</p>
                  )}
                </div>
              </div>
              <div className="items">
                <h4>H-Bond Donors &le; 5</h4>
                <div className="value">
                  <h4>{properties.h_bond_donors}</h4>
                  {properties.lipinski.hbd_pass ? (
                    <p className="pass">PASS</p>
                  ) : (
                    <p className="fail">FAIL</p>
                  )}
                </div>
              </div>
              <div className="items">
                <h4>H-Bond Acceptors &le; 10</h4>
                <div className="value">
                  <h4>{properties.h_bond_acceptors}</h4>
                  {properties.lipinski.hba_pass ? (
                    <p className="pass">PASS</p>
                  ) : (
                    <p className="fail">FAIL</p>
                  )}
                </div>
              </div>
            </div>

            <div className="overall">
              {properties.lipinski.overall_pass ? (
                <>
                  <CircleCheck color="#0649db" size={18} />
                  <div className="title">
                    <h4>PASS - Lipinski Compliant</h4>
                    <span>
                      Compound exhibits optimal physicochemical properties for
                      oral bioavailability.
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <TriangleAlert color="orangered" size={18} />
                  <div className="title">
                    <h4>
                      {properties.lipinski.violations} - Lipinski violations
                    </h4>
                    <span>
                      Compound exhibits unoptimal physicochemical properties for
                      oral bioavailability.
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="properties">
          <div className="title">
            <h3>PHYSICOCHEMICAL METRICS</h3>
          </div>

          <div className="details">
            <div className="items">
              <h3>MOLECUALR<br />WEIGHT</h3>
              <h4>{properties.molecular_weight.toFixed(2)}</h4>
            </div>
            <div className="items">
              <h3>LOGP</h3>
              <h4>{properties.logp.toFixed(2)}</h4>
            </div>
            <div className="items">
              <h3>TPSA</h3>
              <h4>{properties.tpsa.toFixed(2)}</h4>
            </div>
            <div className="items">
              <h3>H-BOND<br />DONORS</h3>
              <h4>{properties.h_bond_donors}</h4>
            </div>
            <div className="items">
              <h3>H-BOND<br />ACCEPTORS</h3>
              <h4>{properties.h_bond_acceptors}</h4>
            </div>
            <div className="items">
              <h3>ROTATABLE<br />BONDS</h3>
              <h4>{properties.rotatable_bonds}</h4>
            </div>
            <div className="items">
              <h3>HEAVY<br />ATOM COUNT</h3>
              <h4>{properties.heavy_atom_count}</h4>
            </div>
            <div className="items">
              <h3>RING<br />COUNT</h3>
              <h4>{properties.ring_count}</h4>
            </div>
            <div className="items">
              <h3>AROMATIC<br />RING COUNT</h3>
              <h4>{properties.aromatic_ring_count}</h4>
            </div>
            <div className="items">
              <h3>FORMAL<br />CHARGE</h3>
              <h4>{properties.formal_charge}</h4>
            </div>
            <div className="items">
              <h3>FRACTION<br />CSP3</h3>
              <h4>{properties.fraction_csp3.toFixed(2)}</h4>
            </div>
            <div className="items">
              <h3>QED</h3>
              <h4>{properties.qed.toFixed(2)}</h4>
            </div>
          </div>
        </div>

        <div className="compound-data-sections">
          <div className="compound-data-section">
            <div className="compound-data-heading">
              <h3>TARGET PROTEINS</h3>
              <span>{targetProteins.length}</span>
            </div>
            {targetProteins.length > 0 ? (
              <div className="compound-data-grid protein-grid">
                {targetProteins.map((protein, index) => {
                  const nestedProtein = protein.protein ?? {};
                  const proteinFields = Object.entries(protein)
                    .filter(
                      ([field]) =>
                        !excludedProteinFields.has(field) &&
                        ![
                          "target_chembl_id",
                          "target_name",
                          "accession",
                          "organism",
                          "interaction_type",
                          "protein",
                        ].includes(field),
                    )
                    .map(([field, value]) => [formatFieldLabel(field), value]);
                  const nestedProteinFields = Object.entries(nestedProtein)
                    .filter(
                      ([field]) =>
                        !excludedProteinFields.has(field) &&
                        field !== "uniprot_id" &&
                        field !== "organism" &&
                        field !== "gene_symbol" &&
                        field !== "subcellular_location" &&
                        field !== "sequence" &&
                        field !== "sequence_length",
                    )
                    .map(([field, value]) => [formatFieldLabel(field), value]);

                  return (
                    <article
                      className="compound-data-card"
                      key={protein.target_chembl_id ?? `target-${index}`}
                    >
                      <div className="compound-data-field-row protein-id-row">
                        {renderFields([
                          ["ChEMBL ID", protein.target_chembl_id],
                          ["UniProt ID", nestedProtein.uniprot_id],
                          ["Accession", protein.accession],
                        ])}
                      </div>
                      <div className="compound-data-field-row protein-main-row">
                        {renderFields([
                          ["Name", protein.target_name],
                          ["Gene Symbol", nestedProtein.gene_symbol],
                          ["Interaction Type", protein.interaction_type],
                        ])}
                      </div>
                      <div className="compound-data-field-row protein-organism-row">
                        {renderFields([
                          ["Organism", protein.organism],
                          [
                            "Subcellular Location",
                            nestedProtein.subcellular_location,
                          ],
                        ])}
                      </div>
                      {renderFields([
                        ...proteinFields,
                        ...nestedProteinFields,
                      ])}
                      <div className="compound-data-field-row protein-sequence-row">
                        {renderFields([
                          ["Sequence", nestedProtein.sequence, 60],
                          ["Sequence Length", nestedProtein.sequence_length],
                        ])}
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <p className="compound-data-empty">No target proteins available.</p>
            )}
          </div>

          <div className="compound-data-section">
            <div className="compound-data-heading">
              <h3>POTENTIAL SIDE EFFECTS</h3>
              <span>{sideEffects.length}</span>
            </div>
            {sideEffects.length > 0 ? (
              <div className="compound-data-grid">
                {sideEffects.map((sideEffect, index) => (
                  <article
                    className="compound-data-card"
                    key={`${sideEffect.meddra_id ?? "side-effect"}-${index}`}
                  >
                    {renderFields(
                      Object.entries(sideEffect).map(([field, value]) => [
                        formatFieldLabel(field),
                        value,
                      ]),
                    )}
                  </article>
                ))}
              </div>
            ) : (
              <p className="compound-data-empty">
                No side effects available.
              </p>
            )}
          </div>

          <div className="compound-data-section">
            <div className="compound-data-heading">
              <h3>TREATABLE DISEASES</h3>
              <span>{treatableDiseases.length}</span>
            </div>
            {treatableDiseases.length > 0 ? (
              <div className="compound-data-grid disease-grid">
                {treatableDiseases.map((disease, index) => (
                  <article
                    className="compound-data-card"
                    key={`${disease.mesh_id ?? "disease"}-${index}`}
                  >
                    <div className="compound-data-field-row disease-id-row">
                      {renderFields([
                        ["MeSH ID", disease.mesh_id],
                        ["MeSH Concept ID", disease.mesh_concept_id],
                      ])}
                    </div>
                    {renderFields(
                      Object.entries(disease)
                        .filter(
                          ([field]) =>
                            field !== "mesh_id" &&
                            field !== "mesh_concept_id",
                        )
                        .map(([field, value]) => [
                          formatFieldLabel(field),
                          value,
                        ]),
                    )}
                  </article>
                ))}
              </div>
            ) : (
              <p className="compound-data-empty">
                No treatable diseases available.
              </p>
            )}
          </div>
        </div>
      </section>
    </main>
  );
};

export default Compound;
