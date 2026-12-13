from datetime import datetime, timezone

import requests

from config.config import settings
from services.supabase_literature_repository import SupabasePersistenceError


class SupabaseConversationRepository:
    page_size = 1000

    def _request(self, method, path, **kwargs):
        secret_key = settings.SUPABASE_SECRET_KEY
        legacy_service_key = settings.SUPABASE_SERVICE_ROLE_KEY
        if not settings.SUPABASE_URL or not (
            secret_key or legacy_service_key
        ):
            raise SupabasePersistenceError(
                "Supabase conversation storage is not configured on the backend."
            )

        key = secret_key or legacy_service_key
        headers = {"apikey": key}
        if not secret_key:
            headers["Authorization"] = f"Bearer {key}"
        headers.update(kwargs.pop("headers", {}))

        try:
            response = requests.request(
                method,
                f"{settings.SUPABASE_URL.rstrip('/')}/rest/v1/{path}",
                headers=headers,
                timeout=10,
                **kwargs,
            )
        except requests.RequestException as error:
            raise SupabasePersistenceError(
                "Unable to reach Supabase conversation storage."
            ) from error

        if not response.ok:
            raise SupabasePersistenceError(
                "Supabase conversation storage request failed "
                f"(HTTP {response.status_code})."
            )

        return response

    def save_state(self, conversation_id, user_id, state):
        self._request(
            "POST",
            "conversation_states?on_conflict=conversation_id",
            headers={"Prefer": "resolution=merge-duplicates,return=minimal"},
            json={
                "conversation_id": conversation_id,
                "user_id": user_id,
                "state": state,
            },
        )

    def load_state(self, conversation_id, user_id):
        response = self._request(
            "GET",
            "conversation_states",
            params={
                "select": "state",
                "conversation_id": f"eq.{conversation_id}",
                "user_id": f"eq.{user_id}",
                "limit": 1,
            },
        )
        try:
            records = response.json()
        except ValueError as error:
            raise SupabasePersistenceError(
                "Supabase returned invalid conversation state."
            ) from error

        if not isinstance(records, list):
            raise SupabasePersistenceError(
                "Supabase returned invalid conversation state."
            )
        if not records:
            return None

        state = records[0].get("state")
        if not isinstance(state, dict):
            raise SupabasePersistenceError(
                "Supabase returned invalid conversation state."
            )
        return state

    def list_sessions(self, user_id):
        sessions = []
        offset = 0
        while True:
            response = self._request(
                "GET",
                "conversation_states",
                params={
                    "select": "conversation_id,created_at,updated_at,state",
                    "user_id": f"eq.{user_id}",
                    "order": "updated_at.desc",
                    "limit": self.page_size,
                    "offset": offset,
                },
            )
            try:
                page = response.json()
            except ValueError as error:
                raise SupabasePersistenceError(
                    "Supabase returned invalid conversation sessions."
                ) from error

            if not isinstance(page, list) or any(
                not isinstance(session, dict)
                or not isinstance(session.get("state"), dict)
                for session in page
            ):
                raise SupabasePersistenceError(
                    "Supabase returned invalid conversation sessions."
                )

            sessions.extend(page)
            if len(page) < self.page_size:
                return sessions
            offset += self.page_size

    def touch_session(self, conversation_id, user_id):
        response = self._request(
            "PATCH",
            "conversation_states",
            params={
                "conversation_id": f"eq.{conversation_id}",
                "user_id": f"eq.{user_id}",
            },
            headers={"Prefer": "return=representation"},
            json={"updated_at": datetime.now(timezone.utc).isoformat()},
        )
        try:
            records = response.json()
        except ValueError as error:
            raise SupabasePersistenceError(
                "Supabase returned invalid conversation session data."
            ) from error
        if not isinstance(records, list):
            raise SupabasePersistenceError(
                "Supabase returned invalid conversation session data."
            )
        return bool(records)


conversation_repository = SupabaseConversationRepository()
