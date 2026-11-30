import requests

from config.config import settings


class SupabasePersistenceError(RuntimeError):
    pass


class SupabaseLiteratureRepository:
    page_size = 1000

    def _request(self, method, path, **kwargs):
        secret_key = settings.SUPABASE_SECRET_KEY
        legacy_service_key = settings.SUPABASE_SERVICE_ROLE_KEY
        if not settings.SUPABASE_URL or not (
            secret_key or legacy_service_key
        ):
            raise SupabasePersistenceError(
                "Supabase literature storage is not configured on the backend."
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
                "Unable to reach Supabase literature storage."
            ) from error

        if not response.ok:
            raise SupabasePersistenceError(
                "Supabase literature storage request failed "
                f"(HTTP {response.status_code})."
            )

        return response

    @staticmethod
    def _paper_record(paper):
        values = (
            paper.model_dump()
            if hasattr(paper, "model_dump")
            else paper.dict()
        )
        paper_id = values.get("pmid") or values.get("pmcid") or values.get("doi")
        if not paper_id:
            return None

        identifier_type = (
            "pmid" if values.get("pmid")
            else "pmcid" if values.get("pmcid")
            else "doi"
        )
        return {
            "paper_key": f"{identifier_type}:{paper_id}",
            **values,
        }

    def record_retrieval(self, user_id, query, papers):
        paper_records = []
        for paper in papers:
            record = self._paper_record(paper)
            if record is not None:
                paper_records.append(record)
        response = self._request(
            "POST",
            "rpc/record_literature_retrieval",
            json={
                "p_user_id": user_id,
                "p_query": query,
                "p_papers": paper_records,
            },
        )
        try:
            retrieval_id = response.json()
        except ValueError as error:
            raise SupabasePersistenceError(
                "Supabase returned an invalid retrieval save response."
            ) from error
        if not isinstance(retrieval_id, str) or not retrieval_id:
            raise SupabasePersistenceError(
                "Supabase returned an invalid retrieval save response."
            )
        return retrieval_id

    def list_retrievals(self, user_id):
        retrievals = []
        offset = 0
        selection = (
            "id,query,created_at,"
            "retrieval_papers(position,papers("
            "paper_key,pmid,pmcid,doi,title,abstract,authors,journal,"
            "publication_year,publication_date,publication_types,keywords,"
            "mesh_terms,source,open_access,in_pmc,cited_by_count,url))"
        )

        while True:
            response = self._request(
                "GET",
                "retrievals",
                params={
                    "select": selection,
                    "user_id": f"eq.{user_id}",
                    "order": "created_at.desc",
                    "limit": self.page_size,
                    "offset": offset,
                },
            )
            try:
                page = response.json()
            except ValueError as error:
                raise SupabasePersistenceError(
                    "Supabase returned invalid retrieval history."
                ) from error

            if not isinstance(page, list):
                raise SupabasePersistenceError(
                    "Supabase returned invalid retrieval history."
                )

            retrievals.extend(page)
            if len(page) < self.page_size:
                return retrievals
            offset += self.page_size


literature_repository = SupabaseLiteratureRepository()
