import unittest
from unittest.mock import Mock, patch

from fastapi import HTTPException
from fastapi.security import HTTPAuthorizationCredentials

from api.auth import require_authenticated_user
from config.config import settings


class SupabaseAuthenticationTests(unittest.TestCase):
    def setUp(self):
        self.original_url = settings.SUPABASE_URL
        self.original_publishable_key = settings.SUPABASE_PUBLISHABLE_KEY
        self.original_anon_key = settings.SUPABASE_ANON_KEY
        settings.SUPABASE_URL = "https://example.supabase.co"
        settings.SUPABASE_PUBLISHABLE_KEY = "test-publishable-key"

    def tearDown(self):
        settings.SUPABASE_URL = self.original_url
        settings.SUPABASE_PUBLISHABLE_KEY = self.original_publishable_key
        settings.SUPABASE_ANON_KEY = self.original_anon_key

    def test_rejects_missing_credentials(self):
        with self.assertRaises(HTTPException) as error:
            require_authenticated_user(None)

        self.assertEqual(error.exception.status_code, 401)

    @patch("api.auth.requests.get")
    def test_rejects_invalid_supabase_token(self, mock_get):
        response = Mock(status_code=401, ok=False)
        mock_get.return_value = response
        credentials = HTTPAuthorizationCredentials(
            scheme="Bearer",
            credentials="expired-token",
        )

        with self.assertRaises(HTTPException) as error:
            require_authenticated_user(credentials)

        self.assertEqual(error.exception.status_code, 401)

    @patch("api.auth.requests.get")
    def test_returns_supabase_user_for_valid_token(self, mock_get):
        user = {"id": "user-123", "email": "researcher@example.com"}
        response = Mock(status_code=200, ok=True)
        response.json.return_value = user
        mock_get.return_value = response
        credentials = HTTPAuthorizationCredentials(
            scheme="Bearer",
            credentials="valid-token",
        )

        result = require_authenticated_user(credentials)

        self.assertEqual(result, user)
        self.assertEqual(
            mock_get.call_args.kwargs["headers"]["Authorization"],
            "Bearer valid-token",
        )
        self.assertEqual(
            mock_get.call_args.kwargs["headers"]["apikey"],
            "test-publishable-key",
        )


if __name__ == "__main__":
    unittest.main()
