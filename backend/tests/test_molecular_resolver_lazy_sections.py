import unittest
from types import SimpleNamespace
from unittest.mock import Mock

from models.biomedical_entities import CompoundEntity
from models.conversation_state import ConversationState
from models.molecular_properties import LipinskiResult, MolecularProperties
from pipeline.resolvers.molecular_resolver import MolecularResolver
from pipeline.resolvers.state_resolver import StateResolver


def create_compound():
    return CompoundEntity(
        original_text="Example",
        canonical_name="Example",
        confidence=1.0,
        chembl_id="CHEMBL123",
        smiles="CC",
        inchikey="EXAMPLE",
    )


def create_properties():
    return MolecularProperties(
        molecular_weight=30,
        logp=1,
        tpsa=0,
        h_bond_donors=0,
        h_bond_acceptors=0,
        rotatable_bonds=0,
        heavy_atom_count=2,
        ring_count=0,
        aromatic_ring_count=0,
        formal_charge=0,
        fraction_csp3=1,
        lipinski=LipinskiResult(
            molecular_weight_pass=True,
            logp_pass=True,
            hbd_pass=True,
            hba_pass=True,
            overall_pass=True,
            violations=0,
        ),
    )


class MolecularResolverLazySectionTests(unittest.TestCase):
    def setUp(self):
        self.compound = create_compound()
        self.dependencies = SimpleNamespace(
            compound_normalizer=Mock(),
            rdkit_service=Mock(),
            target_analyzer=Mock(),
            uniprot_service=Mock(),
            protein_normalizer=Mock(),
            unichem_normalizer=Mock(),
            sider_service=Mock(),
            disease_normalizer=Mock(),
            graph_service=Mock(),
            fingerprint_service=Mock(),
        )
        self.dependencies.compound_normalizer.normalize.return_value = (
            self.compound
        )
        self.dependencies.rdkit_service.analyze_properties.return_value = (
            create_properties()
        )
        self.dependencies.graph_service.get_compound_section_counts.return_value = {
            "proteins": 0,
            "side_effects": 0,
            "diseases": 0,
        }
        self.dependencies.target_analyzer.get_protein_targets_for_molecule.return_value = []
        self.dependencies.unichem_normalizer.get_pubchem_cids.return_value = []
        self.dependencies.sider_service.count_side_effects.return_value = 0
        self.dependencies.disease_normalizer.count_treatable_diseases.return_value = 0
        self.graph_resolver = Mock()
        self.graph_resolver.get_core_analysis_by_name.return_value = None
        self.graph_resolver.get_core_analysis_by_compound.return_value = None
        self.state_resolver = StateResolver()
        self.resolver = MolecularResolver(
            self.dependencies,
            self.state_resolver,
            self.graph_resolver,
        )
        self.state = ConversationState()

    def test_core_analysis_does_not_load_biological_sections(self):
        self.dependencies.target_analyzer.get_protein_targets_for_molecule.return_value = [
            {},
            {},
        ]
        self.dependencies.unichem_normalizer.get_pubchem_cids.return_value = [
            "123",
        ]
        self.dependencies.sider_service.count_side_effects.return_value = 3
        self.dependencies.disease_normalizer.count_treatable_diseases.return_value = 4

        _, response = self.resolver._analyze_compound("Example", self.state)

        self.assertNotIn("proteins", response)
        self.assertNotIn("side_effects", response)
        self.assertNotIn("diseases", response)
        self.dependencies.target_analyzer.get_protein_targets_for_molecule.assert_called_once_with(
            "CHEMBL123"
        )
        self.dependencies.unichem_normalizer.normalize.assert_not_called()
        self.dependencies.uniprot_service.get_protein.assert_not_called()
        self.dependencies.sider_service.get_side_effects.assert_not_called()
        self.dependencies.disease_normalizer.normalize_disease.assert_not_called()
        summary = self.state.analyzed_compounds[0].summary
        self.assertEqual(summary.protein_count, 2)
        self.assertEqual(summary.side_effect_count, 3)
        self.assertEqual(summary.treatable_disease_count, 4)
        self.assertEqual(
            self.state.analyzed_compounds[0].loaded_sections,
            set(),
        )

    def test_expanding_a_section_loads_only_that_section(self):
        self.resolver._analyze_compound("Example", self.state)
        self.dependencies.graph_service.get_compound_section.side_effect = [
            {"items": [], "total": 0, "total_count": 0},
            {"items": [], "total": 0, "total_count": 0},
        ]
        self.dependencies.target_analyzer.get_protein_targets_for_molecule.return_value = []

        result = self.resolver.get_compound_section(
            self.state,
            "CHEMBL123",
            "proteins",
            "",
            50,
            0,
        )

        self.assertEqual(result["total_count"], 0)
        self.assertEqual(
            self.dependencies.target_analyzer.get_protein_targets_for_molecule.call_count,
            2,
        )
        self.dependencies.target_analyzer.get_protein_targets_for_molecule.assert_called_with(
            "CHEMBL123"
        )
        self.dependencies.unichem_normalizer.normalize.assert_not_called()
        self.dependencies.disease_normalizer.normalize_compound.assert_not_called()
        self.assertEqual(
            self.state.analyzed_compounds[0].summary.protein_count,
            0,
        )

    def test_similarity_response_includes_drug_likeness(self):
        drug_likeness = {
            "lipinski": {
                "overall": {
                    "pass": True,
                    "violations": 0,
                }
            }
        }
        self.resolver._analyze_compound = Mock(
            return_value=(
                self.compound,
                {
                    "properties": {"molecular_weight": 30},
                    "drug_likeness": drug_likeness,
                },
            )
        )
        self.dependencies.similarity_search_service = Mock()
        self.dependencies.similarity_search_service.search_similar_compounds.return_value = []
        request = SimpleNamespace(
            query="Example",
            mode="similar_compound_search",
        )

        response = self.resolver.run_similarity_search(request, self.state)

        self.assertEqual(response.data["drug_likeness"], drug_likeness)


if __name__ == "__main__":
    unittest.main()
