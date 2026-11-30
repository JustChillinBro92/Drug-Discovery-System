import unittest
from unittest.mock import Mock, patch
from types import SimpleNamespace

from config.config import settings
from models.paper_entity import PaperEntity
from pipeline.resolvers.literature_resolver import LiteratureResolver
from services.supabase_literature_repository import (
    SupabaseLiteratureRepository,
    SupabasePersistenceError,
)


class SupabaseLiteratureRepositoryTests(unittest.TestCase):
    def setUp(self):
        self.original_url = settings.SUPABASE_URL
        self.original_secret_key = settings.SUPABASE_SECRET_KEY
        self.original_service_key = settings.SUPABASE_SERVICE_ROLE_KEY
        settings.SUPABASE_URL = "https://example.supabase.co"
        settings.SUPABASE_SECRET_KEY = "sb_secret_test-key"
        settings.SUPABASE_SERVICE_ROLE_KEY = None
        self.repository = SupabaseLiteratureRepository()

    def tearDown(self):
        settings.SUPABASE_URL = self.original_url
        settings.SUPABASE_SECRET_KEY = self.original_secret_key
        settings.SUPABASE_SERVICE_ROLE_KEY = self.original_service_key

    @patch("services.supabase_literature_repository.requests.request")
    def test_records_acquisition_with_server_key_and_paper_abstract(self, request):
        response = Mock(ok=True)
        response.json.return_value = "retrieval-id"
        request.return_value = response
        paper = PaperEntity(
            pmid="12345",
            title="A study",
            abstract="Study abstract",
        )

        result = self.repository.record_retrieval(
            user_id="user-id",
            query="research topic",
            papers=[paper],
        )

        self.assertEqual(result, "retrieval-id")
        self.assertEqual(
            request.call_args.kwargs["headers"]["apikey"],
            "sb_secret_test-key",
        )
        self.assertNotIn(
            "Authorization",
            request.call_args.kwargs["headers"],
        )
        self.assertEqual(
            request.call_args.kwargs["json"],
            {
                "p_user_id": "user-id",
                "p_query": "research topic",
                "p_papers": [
                    {
                        "paper_key": "pmid:12345",
                        **(
                            paper.model_dump()
                            if hasattr(paper, "model_dump")
                            else paper.dict()
                        ),
                    }
                ],
            },
        )

    @patch("services.supabase_literature_repository.requests.request")
    def test_supports_legacy_service_role_key_temporarily(self, request):
        settings.SUPABASE_SECRET_KEY = None
        settings.SUPABASE_SERVICE_ROLE_KEY = "legacy-service-role-key"
        response = Mock(ok=True)
        response.json.return_value = "retrieval-id"
        request.return_value = response

        self.repository.record_retrieval("user-id", "query", [])

        self.assertEqual(
            request.call_args.kwargs["headers"]["Authorization"],
            "Bearer legacy-service-role-key",
        )

    @patch("services.supabase_literature_repository.requests.request")
    def test_history_query_is_filtered_by_user(self, request):
        response = Mock(ok=True)
        response.json.return_value = []
        request.return_value = response

        self.assertEqual(self.repository.list_retrievals("user-id"), [])
        self.assertEqual(request.call_args.args[0], "GET")
        self.assertEqual(
            request.call_args.kwargs["params"]["user_id"],
            "eq.user-id",
        )

    @patch("services.supabase_literature_repository.requests.request")
    def test_history_fetches_all_pages(self, request):
        first_page = Mock(ok=True)
        first_page.json.return_value = [{}, {}]
        second_page = Mock(ok=True)
        second_page.json.return_value = [{}]
        request.side_effect = [first_page, second_page]
        self.repository.page_size = 2

        self.assertEqual(
            self.repository.list_retrievals("user-id"),
            [{}, {}, {}],
        )
        self.assertEqual(request.call_count, 2)
        self.assertEqual(
            request.call_args_list[1].kwargs["params"]["offset"],
            2,
        )

    @patch("services.supabase_literature_repository.requests.request")
    def test_reports_supabase_http_failures(self, request):
        request.return_value = Mock(ok=False, status_code=500)

        with self.assertRaisesRegex(
            SupabasePersistenceError, "HTTP 500"
        ):
            self.repository.record_retrieval("user-id", "query", [])


class LiteratureAcquisitionPersistenceTests(unittest.TestCase):
    @patch(
        "pipeline.resolvers.literature_resolver.literature_repository."
        "record_retrieval"
    )
    def test_records_returned_papers_even_when_already_indexed(
        self,
        record_retrieval,
    ):
        paper = PaperEntity(pmid="12345", title="A study", abstract="Abstract")
        paper_normalizer = Mock()
        paper_normalizer.normalize.return_value = [paper]
        vector_store = Mock()
        vector_store.paper_exists.return_value = True
        vector_store.get_collection_stats.return_value = {
            "global_active_papers": 1,
            "global_active_chunks": 1,
        }
        resolver = LiteratureResolver(
            SimpleNamespace(
                paper_normalizer=paper_normalizer,
                vector_store=vector_store,
            )
        )
        request = SimpleNamespace(
            query="research topic",
            mode="literature_acquisition",
        )

        resolver.run_literature_acquisition(
            request,
            state=None,
            page_size=10,
            user_id="user-id",
        )

        record_retrieval.assert_called_once_with(
            user_id="user-id",
            query="research topic",
            papers=[paper],
        )


if __name__ == "__main__":
    unittest.main()
