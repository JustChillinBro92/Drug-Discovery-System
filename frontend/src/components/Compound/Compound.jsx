import { useContext, useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  CircleCheck,
  ShieldCheck,
  TriangleAlert,
  CirclePile,
  Search,
  X,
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
        aria-label={
          canCollapse
            ? `${expanded ? "Collapse" : "Expand"} ${label}`
            : undefined
        }
        aria-expanded={canCollapse ? expanded : undefined}
      >
        <strong>
          {canCollapse && !expanded
            ? `${formattedValue.slice(0, previewLength)}…`
            : formattedValue}
        </strong>
        {canCollapse && (
          <span
            className={`compound-data-toggle${expanded ? " expanded" : ""}`}
            aria-hidden="true"
          >
            {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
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

const sectionPageSize = 50;

const useCompoundSection = (
  section,
  chemblId,
  expanded,
  fetchCompoundSection,
  fallbackItems,
) => {
  const [search, setSearch] = useState("");
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalCount, setTotalCount] = useState(null);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [retryCount, setRetryCount] = useState(0);
  const [loadedKey, setLoadedKey] = useState("");

  const queryKey = `${chemblId}:${search.trim().toLowerCase()}`;

  const usingFallback =
    Array.isArray(fallbackItems) && fallbackItems.length > 0;

  const visibleFallbackItems = usingFallback
    ? fallbackItems.filter((item) =>
        JSON.stringify(item)
          .toLowerCase()
          .includes(search.trim().toLowerCase()),
      )
    : [];

  useEffect(() => {
    if (!expanded || usingFallback) return undefined;

    let active = true;
    const timer = window.setTimeout(
      () => {
        setLoading(true);
        setError("");
        fetchCompoundSection({
          chemblId,
          section,
          search,
          limit: sectionPageSize,
          offset,
        })
          .then((result) => {
            if (!active) return;
            setItems((current) =>
              offset === 0 ? result.items : [...current, ...result.items],
            );
            setTotal(result.total);
            setTotalCount(result.total_count);
            setLoadedKey(queryKey);
          })
          .catch((requestError) => {
            if (active) setError(requestError.message);
          })
          .finally(() => {
            if (active) setLoading(false);
          });
      },
      search.trim() ? 250 : 0,
    );

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [
    chemblId,
    expanded,
    fetchCompoundSection,
    offset,
    queryKey,
    retryCount,
    search,
    section,
    usingFallback,
  ]);

  const setSearchTerm = (value) => {
    setSearch(value);
    if (!usingFallback) setLoading(true);
    setItems([]);
    setTotal(0);
    setTotalCount(null);
    setOffset(0);
    setLoadedKey("");
    setError("");
  };
  const hasCurrentResults = loadedKey === queryKey;

  return {
    search,
    setSearch: setSearchTerm,
    items: usingFallback
      ? visibleFallbackItems
      : hasCurrentResults
        ? items
        : [],
    total: usingFallback
      ? visibleFallbackItems.length
      : hasCurrentResults
        ? total
        : 0,
    totalCount: usingFallback
      ? fallbackItems.length
      : hasCurrentResults
        ? totalCount
        : null,
    loading,
    error,
    ready: usingFallback || hasCurrentResults,
    retry: () => setRetryCount((count) => count + 1),
    loadMore: () => setOffset(items.length),
    hasMore: hasCurrentResults && items.length < total,
  };
};

const CompoundStructureImage = ({ src, alt }) => {
  const [status, setStatus] = useState("loading");

  return (
    <div className="image">
      {status === "loading" && (
        <div
          className="image-loader"
          role="status"
          aria-label="Loading compound structure"
        >
          <span className="image-spinner" aria-hidden="true" />
        </div>
      )}
      {status === "error" ? (
        <span className="image-unavailable" role="status">
          Compound structure unavailable
        </span>
      ) : (
        <img
          src={src}
          alt={alt}
          className={status === "loading" ? "is-loading" : ""}
          onLoad={() => setStatus("loaded")}
          onError={() => setStatus("error")}
        />
      )}
    </div>
  );
};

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
  const [expandedSections, setExpandedSections] = useState({
    proteins: false,
    sideEffects: false,
    diseases: false,
  });

  const toggleSection = (section) =>
    setExpandedSections((current) => ({
      ...current,
      [section]: !current[section],
    }));

  const { url, fetchCompoundSection } = useContext(StoreContext);
  const targetProteins = useCompoundSection(
    "proteins",
    compound.chembl_id,
    expandedSections.proteins,
    fetchCompoundSection,
    compound_details.proteins,
  );
  const sideEffects = useCompoundSection(
    "side_effects",
    compound.chembl_id,
    expandedSections.sideEffects,
    fetchCompoundSection,
    compound_details.side_effects,
  );
  const treatableDiseases = useCompoundSection(
    "diseases",
    compound.chembl_id,
    expandedSections.diseases,
    fetchCompoundSection,
    compound_details.diseases,
  );
  const imageUrl = `${url}image/${encodeURIComponent(compound.chembl_id)}.svg`;

  const renderSectionSearch = (section, label) => (
    <label className="compound-section-search">
      <Search size={16} aria-hidden="true" />
      <input
        type="search"
        value={section.search}
        onChange={(event) => section.setSearch(event.target.value)}
        placeholder={`Search ${label.toLowerCase()}...`}
        aria-label={`Search ${label.toLowerCase()}`}
      />
      {section.search && (
        <button
          type="button"
          onClick={() => section.setSearch("")}
          aria-label={`Clear ${label.toLowerCase()} search`}
        >
          <X size={15} />
        </button>
      )}
    </label>
  );

  const renderSectionStatus = (section, label) => (
    <>
      {section.error && (
        <div className="compound-section-error" role="alert">
          <span>{section.error}</span>
          <button type="button" onClick={section.retry}>
            Retry
          </button>
        </div>
      )}
      {section.loading && (
        <p className="compound-data-empty is-loading" role="status">
          Loading {label.toLowerCase()}...
        </p>
      )}
    </>
  );

  const renderSectionFooter = (section) =>
    section.hasMore && (
      <button
        type="button"
        className="compound-section-load-more"
        onClick={section.loadMore}
        disabled={section.loading}
      >
        {section.loading ? "Loading..." : "Load more"}
      </button>
    );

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

            <CompoundStructureImage
              key={imageUrl}
              src={imageUrl}
              alt={`${compound.canonical_name} structure`}
            />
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
              <h3>
                MOLECUALR
                <br />
                WEIGHT
              </h3>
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
              <h3>
                H-BOND
                <br />
                DONORS
              </h3>
              <h4>{properties.h_bond_donors}</h4>
            </div>
            <div className="items">
              <h3>
                H-BOND
                <br />
                ACCEPTORS
              </h3>
              <h4>{properties.h_bond_acceptors}</h4>
            </div>
            <div className="items">
              <h3>
                ROTATABLE
                <br />
                BONDS
              </h3>
              <h4>{properties.rotatable_bonds}</h4>
            </div>
            <div className="items">
              <h3>
                HEAVY
                <br />
                ATOM COUNT
              </h3>
              <h4>{properties.heavy_atom_count}</h4>
            </div>
            <div className="items">
              <h3>
                RING
                <br />
                COUNT
              </h3>
              <h4>{properties.ring_count}</h4>
            </div>
            <div className="items">
              <h3>
                AROMATIC
                <br />
                RING COUNT
              </h3>
              <h4>{properties.aromatic_ring_count}</h4>
            </div>
            <div className="items">
              <h3>
                FORMAL
                <br />
                CHARGE
              </h3>
              <h4>{properties.formal_charge}</h4>
            </div>
            <div className="items">
              <h3>
                FRACTION
                <br />
                CSP3
              </h3>
              <h4>{properties.fraction_csp3.toFixed(2)}</h4>
            </div>
            <div className="items">
              <h3>QED</h3>
              <h4>{properties.qed?.toFixed(2) ?? "—"}</h4>
            </div>
          </div>
        </div>

        <div className="compound-data-sections">
          <div className="compound-data-section">
            <div className={`compound-data-heading${expandedSections.proteins ? " is-expanded" : ""}`}>
              <h3>TARGET PROTEINS</h3>
              <span>
                {compound_details.summary?.protein_count ??
                  targetProteins.totalCount ??
                  "—"}
              </span>
              {expandedSections.proteins &&
                renderSectionSearch(targetProteins, "Target proteins")}
              <button
                type="button"
                className="compound-section-toggle"
                aria-label={`${expandedSections.proteins ? "Collapse" : "Expand"} target proteins`}
                aria-expanded={expandedSections.proteins}
                onClick={() => toggleSection("proteins")}
              >
                {expandedSections.proteins ? (
                  <ChevronUp size={20} />
                ) : (
                  <ChevronDown size={20} />
                )}
              </button>
            </div>
            {expandedSections.proteins && (
              <>
                {renderSectionStatus(targetProteins, "Target proteins")}
                {targetProteins.items.length > 0 ? (
                  <div className="compound-data-grid protein-grid">
                    {targetProteins.items.map((protein, index) => {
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
                        .map(([field, value]) => [
                          formatFieldLabel(field),
                          value,
                        ]);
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
                        .map(([field, value]) => [
                          formatFieldLabel(field),
                          value,
                        ]);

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
                              [
                                "Sequence Length",
                                nestedProtein.sequence_length,
                              ],
                            ])}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  !targetProteins.loading &&
                  targetProteins.ready &&
                  !targetProteins.error && (
                    <p className="compound-data-empty">
                      {targetProteins.search
                        ? "No target proteins match this search."
                        : "No target proteins available."}
                    </p>
                  )
                )}
                {renderSectionFooter(targetProteins)}
              </>
            )}
          </div>

          <div className="compound-data-section">
            <div className={`compound-data-heading${expandedSections.sideEffects ? " is-expanded" : ""}`}>
              <h3>POTENTIAL SIDE EFFECTS</h3>
              <span>
                {compound_details.summary?.side_effect_count ??
                  sideEffects.totalCount ??
                  "—"}
              </span>
              {expandedSections.sideEffects &&
                renderSectionSearch(sideEffects, "Potential side effects")}
              <button
                type="button"
                className="compound-section-toggle"
                aria-label={`${expandedSections.sideEffects ? "Collapse" : "Expand"} potential side effects`}
                aria-expanded={expandedSections.sideEffects}
                onClick={() => toggleSection("sideEffects")}
              >
                {expandedSections.sideEffects ? (
                  <ChevronUp size={20} />
                ) : (
                  <ChevronDown size={20} />
                )}
              </button>
            </div>
            {expandedSections.sideEffects && (
              <>
                {renderSectionStatus(sideEffects, "Potential side effects")}
                {sideEffects.items.length > 0 ? (
                  <div className="compound-data-grid">
                    {sideEffects.items.map((sideEffect, index) => (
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
                  !sideEffects.loading &&
                  sideEffects.ready &&
                  !sideEffects.error && (
                    <p className="compound-data-empty">
                      {sideEffects.search
                        ? "No side effects match this search."
                        : "No side effects available."}
                    </p>
                  )
                )}
                {renderSectionFooter(sideEffects)}
              </>
            )}
          </div>

          <div className="compound-data-section">
            <div className={`compound-data-heading${expandedSections.diseases ? " is-expanded" : ""}`}>
              <h3>TREATABLE DISEASES</h3>
              <span>
                {compound_details.summary?.treatable_disease_count ??
                  treatableDiseases.totalCount ??
                  "—"}
              </span>
              {expandedSections.diseases &&
                renderSectionSearch(treatableDiseases, "Treatable diseases")}
              <button
                type="button"
                className="compound-section-toggle"
                aria-label={`${expandedSections.diseases ? "Collapse" : "Expand"} treatable diseases`}
                aria-expanded={expandedSections.diseases}
                onClick={() => toggleSection("diseases")}
              >
                {expandedSections.diseases ? (
                  <ChevronUp size={20} />
                ) : (
                  <ChevronDown size={20} />
                )}
              </button>
            </div>
            {expandedSections.diseases && (
              <>
                {renderSectionStatus(treatableDiseases, "Treatable diseases")}
                {treatableDiseases.items.length > 0 ? (
                  <div className="compound-data-grid disease-grid">
                    {treatableDiseases.items.map((disease, index) => (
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
                  !treatableDiseases.loading &&
                  treatableDiseases.ready &&
                  !treatableDiseases.error && (
                    <p className="compound-data-empty">
                      {treatableDiseases.search
                        ? "No treatable diseases match this search."
                        : "No treatable diseases available."}
                    </p>
                  )
                )}
                {renderSectionFooter(treatableDiseases)}
              </>
            )}
          </div>
        </div>  
      </section>
    </main>
  );
};

export default Compound;
