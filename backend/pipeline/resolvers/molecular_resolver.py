from models.pipeline_response import PipelineResponse


class MolecularResolver:
    def __init__(self, dependencies, state_resolver, graph_resolver):
        self.dependencies = dependencies
        self.state_resolver = state_resolver
        self.graph_resolver = graph_resolver

    def run_molecule_analysis(self, request, state):
        _, analysis = self._analyze_compound(
            request.query,
            state
        )

        return PipelineResponse(
            mode=request.mode,
            message="Molecule analysis completed",
            data=analysis
        )


    def run_similarity_search(self, request, state, **kwargs):
        query_compound, query_analysis = self._analyze_compound(
            request.query,
            state
        )
        query_fingerprint = self.dependencies.fingerprint_service.generate_morgan_fingerprint(
            query_compound
        )

        target_compound_data = []
        for target in kwargs.get("target_compounds", []):
            target_compound, _ = self._analyze_compound(
                target,
                state
            )
            target_compound_data.append({
                "compound": target_compound,
                "original_text": target,
                "fingerprint": self.dependencies.fingerprint_service.generate_morgan_fingerprint(
                    target_compound
                )
            })

        results = self.dependencies.similarity_search_service.search_similar_compounds(
            query_fingerprint=query_fingerprint,
            query_name=query_compound.canonical_name,
            query_chembl_id=query_compound.chembl_id,
            query_original_text=request.query,
            compounds=target_compound_data
        )
        state.similarity_results.extend(results)

        for result in results:
            target_compound = next(
                (
                    item["compound"]
                    for item in target_compound_data
                    if item["compound"].chembl_id == result.chembl_id
                ),
                None
            )
            if (
                target_compound
                and target_compound.chembl_id != query_compound.chembl_id
            ):
                self.graph_resolver.add_similarity(
                    query_compound,
                    target_compound,
                    result.similarity_score
                )

        return PipelineResponse(
            mode=request.mode,
            message="Similarity search completed",
            data={
                "compound": query_compound.model_dump(),
                "properties": query_analysis["properties"],
                "drug_likeness": query_analysis["drug_likeness"],
                "similarity_results": results
            }
        )


    def _analyze_compound(self, compound_text, state):
        graph_analysis = self.graph_resolver.get_core_analysis_by_name(
            compound_text
        )
        if graph_analysis:
            return self._store_core_analysis(graph_analysis, state)

        compound = self.dependencies.compound_normalizer.normalize(
            compound_text
        )
        graph_analysis = self.graph_resolver.get_core_analysis_by_compound(
            compound
        )
        if graph_analysis:
            return self._store_core_analysis(graph_analysis, state)

        properties = self.dependencies.rdkit_service.analyze_properties(compound)
        analysis, _ = self.state_resolver.store_analysis(
            compound,
            properties,
            state
        )
        self.graph_resolver.add_compound(analysis)
        self.graph_resolver.add_compound_synonyms(compound)
        entity_state = self.state_resolver.get_entity_state(
            state,
            compound.canonical_name,
            analysis
        )
        self._initialize_section_counts(compound, entity_state)
        return compound, self._build_core_response_data(compound, properties)


    def _store_core_analysis(self, graph_analysis, state):
        compound, properties = graph_analysis
        analysis, _ = self.state_resolver.store_analysis(
            compound,
            properties,
            state
        )
        entity_state = self.state_resolver.get_entity_state(
            state,
            compound.canonical_name,
            analysis
        )
        self._initialize_section_counts(compound, entity_state)
        return compound, self._build_core_response_data(compound, properties)

    def _initialize_section_counts(self, compound, entity_state):
        graph_counts = self.dependencies.graph_service.get_compound_section_counts(
            compound.chembl_id
        )
        summary_fields = {
            "proteins": "protein_count",
            "side_effects": "side_effect_count",
            "diseases": "treatable_disease_count",
        }

        for section, summary_field in summary_fields.items():
            graph_count = graph_counts[section]
            if graph_count > 0:
                entity_state.update_section_count(section, graph_count)
                entity_state.mark_section_loaded(section)
            elif getattr(entity_state.summary, summary_field) is None:
                entity_state.update_section_count(
                    section,
                    self._count_section_from_sources(compound, section)
                )


    def _count_section_from_sources(self, compound, section):
        if section == "proteins":
            return len(
                self.dependencies.target_analyzer.get_protein_targets_for_molecule(
                    compound.chembl_id
                )
            )

        if section == "side_effects":
            pubchem_cids = self.dependencies.unichem_normalizer.get_pubchem_cids(
                compound.chembl_id
            )
            return self.dependencies.sider_service.count_side_effects(
                pubchem_cids
            )

        if section == "diseases":
            return self.dependencies.disease_normalizer.count_treatable_diseases(
                compound.canonical_name
            )

        raise ValueError(f"Unknown compound section: {section}")


    def get_compound_section(
        self,
        state,
        chembl_id,
        section,
        search,
        limit,
        offset
    ):
        entity_state = next(
            (
                item for item in state.analyzed_compounds
                if item.compound_details.compound.chembl_id == chembl_id
            ),
            None
        )
        if entity_state is None:
            raise ValueError("Compound is not part of this conversation.")

        result = self.dependencies.graph_service.get_compound_section(
            chembl_id=chembl_id,
            section=section,
            search=search,
            limit=limit,
            offset=offset
        )
        if section not in entity_state.loaded_sections:
            if result["total_count"] == 0:
                self._load_section_from_sources(
                    entity_state.compound_details.compound,
                    section
                )
                result = self.dependencies.graph_service.get_compound_section(
                    chembl_id=chembl_id,
                    section=section,
                    search=search,
                    limit=limit,
                    offset=offset
                )
            entity_state.mark_section_loaded(section)

        self.state_resolver.update_section_count(
            state,
            chembl_id,
            section,
            result["total_count"]
        )
        return result


    def _load_section_from_sources(self, compound, section):
        if section == "proteins":
            targets = self.dependencies.target_analyzer.get_protein_targets_for_molecule(
                compound.chembl_id
            )
            for target in targets:
                protein_details = self.dependencies.uniprot_service.get_protein(
                    target["accession"]
                )
                protein = self.dependencies.protein_normalizer.normalize(
                    protein_details,
                    target["organism"]
                )
                self.graph_resolver.add_protein_interaction(
                    compound,
                    protein,
                    target
                )
            return

        if section == "side_effects":
            unichem_compound = self.dependencies.unichem_normalizer.normalize(
                compound.chembl_id
            )
            side_effects = self.dependencies.sider_service.get_side_effects(
                unichem_compound.get("pubchem_cids") or []
            )
            for side_effect in side_effects:
                self.graph_resolver.add_side_effect_relationship(
                    compound,
                    side_effect
                )
            return

        if section == "diseases":
            rxcui = self.dependencies.disease_normalizer.normalize_compound(
                compound.canonical_name
            )
            diseases = (
                self.dependencies.disease_normalizer.normalize_disease(rxcui)
                if rxcui
                else []
            )
            for disease in diseases:
                self.graph_resolver.add_disease_relationship(
                    compound,
                    disease
                )
            return

        raise ValueError(f"Unknown compound section: {section}")


    def _build_core_response_data(self, compound, properties):
        return {
            "compound": compound.model_dump(),
            "properties": properties.model_dump(exclude={"lipinski"}),
            "drug_likeness": self._build_drug_likeness(properties),
        }


    @staticmethod
    def _build_drug_likeness(properties):
        lipinski = properties.lipinski
        return {
            "lipinski": {
                "molecular_weight": {
                    "value": properties.molecular_weight,
                    "limit": "<= 500 Da",
                    "pass": lipinski.molecular_weight_pass,
                    "explanation": "Molecular weight affects absorption and membrane permeability."
                },
                "logp": {
                    "value": properties.logp,
                    "limit": "<= 5",
                    "pass": lipinski.logp_pass,
                    "explanation": "LogP represents lipophilicity and affects solubility and permeability."
                },
                "hydrogen_bond_donors": {
                    "value": properties.h_bond_donors,
                    "limit": "<= 5",
                    "pass": lipinski.hbd_pass,
                    "explanation": "Hydrogen bond donors influence protein interactions and permeability."
                },
                "hydrogen_bond_acceptors": {
                    "value": properties.h_bond_acceptors,
                    "limit": "<= 10",
                    "pass": lipinski.hba_pass,
                    "explanation": "Hydrogen bond acceptors affect molecular interactions and solubility."
                },
                "overall": {
                    "pass": lipinski.overall_pass,
                    "violations": lipinski.violations,
                    "classification": "Drug-like" if lipinski.overall_pass else "Poor drug-likeness",
                    "explanation": "Compound exhibits optimal physiochemical properties for oral bioavailibilty." if lipinski.overall_pass else "The compound violates one or more Lipinski criteria making it unsuitable for oral intake."
                }
            }
        }
