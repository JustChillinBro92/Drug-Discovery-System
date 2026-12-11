import unittest
from types import SimpleNamespace
from unittest.mock import Mock

from pipeline.resolvers.graph_resolver import GraphResolver


class GraphResolverTests(unittest.TestCase):
    def setUp(self):
        self.graph_service = Mock()
        self.resolver = GraphResolver(
            SimpleNamespace(graph_service=self.graph_service)
        )

    def test_missing_name_lookup_is_a_cache_miss(self):
        self.graph_service.get_compound_core_by_name.return_value = None

        result = self.resolver.get_core_analysis_by_name("Unknown compound")

        self.assertIsNone(result)

    def test_missing_id_lookup_is_a_cache_miss(self):
        self.graph_service.get_compound_core.return_value = None

        result = self.resolver.get_core_analysis_by_compound(
            SimpleNamespace(chembl_id="CHEMBL123")
        )

        self.assertIsNone(result)


if __name__ == "__main__":
    unittest.main()
