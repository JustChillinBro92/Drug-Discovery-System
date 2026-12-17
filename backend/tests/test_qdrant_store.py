import unittest
from types import SimpleNamespace
from unittest.mock import Mock

from rag.qdrant_store import QdrantStore


class QdrantStoreTests(unittest.TestCase):
    def test_creates_missing_paper_identifier_indexes_on_existing_collection(self):
        store = QdrantStore.__new__(QdrantStore)
        store.collection_name = "biomedical_documents"
        store.client = Mock()
        store.client.get_collections.return_value.collections = [
            SimpleNamespace(name="biomedical_documents")
        ]
        store.client.get_collection.return_value.payload_schema = {}

        store._create_collection()

        self.assertEqual(
            [
                call.kwargs["field_name"]
                for call in store.client.create_payload_index.call_args_list
            ],
            ["pmid", "pmcid", "doi"],
        )
        self.assertTrue(
            all(
                call.kwargs["field_schema"].value == "keyword"
                for call in store.client.create_payload_index.call_args_list
            )
        )

    def test_does_not_recreate_existing_paper_identifier_indexes(self):
        store = QdrantStore.__new__(QdrantStore)
        store.collection_name = "biomedical_documents"
        store.client = Mock()
        store.client.get_collections.return_value.collections = [
            SimpleNamespace(name="biomedical_documents")
        ]
        store.client.get_collection.return_value.payload_schema = {
            "pmid": object(),
            "pmcid": object(),
            "doi": object(),
        }

        store._create_collection()

        store.client.create_payload_index.assert_not_called()


if __name__ == "__main__":
    unittest.main()
