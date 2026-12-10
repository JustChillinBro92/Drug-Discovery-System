import unittest
from unittest.mock import Mock, patch

from config.config import settings
from services.supabase_conversation_repository import (
    SupabaseConversationRepository,
)


class SupabaseConversationRepositoryTests(unittest.TestCase):
    def setUp(self):
        self.original_url = settings.SUPABASE_URL
        self.original_secret_key = settings.SUPABASE_SECRET_KEY
        self.original_service_key = settings.SUPABASE_SERVICE_ROLE_KEY
        settings.SUPABASE_URL = "https://example.supabase.co"
        settings.SUPABASE_SECRET_KEY = "sb_secret_test-key"
        settings.SUPABASE_SERVICE_ROLE_KEY = None
        self.repository = SupabaseConversationRepository()

    def tearDown(self):
        settings.SUPABASE_URL = self.original_url
        settings.SUPABASE_SECRET_KEY = self.original_secret_key
        settings.SUPABASE_SERVICE_ROLE_KEY = self.original_service_key

    @patch("services.supabase_conversation_repository.requests.request")
    def test_saves_state_as_user_owned_json(self, request):
        request.return_value = Mock(ok=True)
        state = {"conversation_id": "conversation-id", "analyzed_compounds": []}

        self.repository.save_state("conversation-id", "user-id", state)

        self.assertEqual(
            request.call_args.args,
            ("POST", "https://example.supabase.co/rest/v1/"
             "conversation_states?on_conflict=conversation_id"),
        )
        self.assertEqual(
            request.call_args.kwargs["json"],
            {
                "conversation_id": "conversation-id",
                "user_id": "user-id",
                "state": state,
            },
        )
        self.assertIn(
            "resolution=merge-duplicates",
            request.call_args.kwargs["headers"]["Prefer"],
        )

    @patch("services.supabase_conversation_repository.requests.request")
    def test_load_is_scoped_to_conversation_and_user(self, request):
        state = {"conversation_id": "conversation-id"}
        response = Mock(ok=True)
        response.json.return_value = [{"state": state}]
        request.return_value = response

        self.assertEqual(
            self.repository.load_state("conversation-id", "user-id"),
            state,
        )
        self.assertEqual(
            request.call_args.kwargs["params"],
            {
                "select": "state",
                "conversation_id": "eq.conversation-id",
                "user_id": "eq.user-id",
                "limit": 1,
            },
        )

    @patch("services.supabase_conversation_repository.requests.request")
    def test_returns_none_for_unknown_or_unowned_conversation(self, request):
        response = Mock(ok=True)
        response.json.return_value = []
        request.return_value = response

        self.assertIsNone(
            self.repository.load_state("conversation-id", "user-id")
        )


if __name__ == "__main__":
    unittest.main()
