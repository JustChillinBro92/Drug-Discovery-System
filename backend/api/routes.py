from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import ValidationError

from api.request_models import (
    AnalysisRequest,
    ConversationRequest
)
from models.conversation_state import ConversationMessage, ConversationState
from api.auth import require_authenticated_user
from api.response_models import (
    HealthCheckResponse,
    AnalysisResponse,
    ConversationResponse
)

from pipeline.run_pipeline import execute, orchestrator
from pipeline.run_free_conversation import (
    clear_session,
    create_session,
    discard_session,
    get_or_create_session,
    run_user_input
)
from services.supabase_literature_repository import (
    SupabasePersistenceError,
    literature_repository,
)
from services.supabase_conversation_repository import conversation_repository

from services.sources.chembl_service import chembl_service
from rag.vector_store import vector_store

router = APIRouter()


def _load_persisted_session(conversation_id, user_id):
    try:
        _, session = get_or_create_session(
            conversation_id,
            user_id=user_id,
        )
    except PermissionError as error:
        raise HTTPException(
            status_code=403,
            detail=str(error)
        ) from error

    state_data = conversation_repository.load_state(
        conversation_id,
        user_id
    )
    if state_data is None:
        discard_session(conversation_id, user_id)
        raise HTTPException(
            status_code=404,
            detail="Conversation not found."
        )

    try:
        session["state"] = ConversationState.model_validate(state_data)
    except ValidationError as error:
        raise HTTPException(
            status_code=503,
            detail="Stored conversation state is invalid."
        ) from error
    session["state_loaded"] = True

    return session


def _persist_session(session):
    conversation_repository.save_state(
        conversation_id=session["state"].conversation_id,
        user_id=session["user_id"],
        state=session["state"].model_dump(mode="json"),
    )


def _session_summary(session):
    state = session["state"]
    compounds = state.get("analyzed_compounds", [])
    retrievals = list(state.get("literature_retrievals", {}).values())

    title = state.get("title") or next(
        (
            message.get("text", "").strip()
            for message in state.get("chat_messages", [])
            if isinstance(message, dict)
            and message.get("role") == "user"
            and isinstance(message.get("text"), str)
            and message.get("text").strip()
        ),
        "",
    )
    for entity in reversed(compounds):
        if title:
            break
        compound = (
            entity.get("compound_details", {}).get("compound", {})
            if isinstance(entity, dict)
            else {}
        )
        title = compound.get("canonical_name") or ""
        if title:
            break
    if not title:
        title = next(
            (
                retrieval.get("query", "").strip()
                for retrieval in reversed(retrievals)
                if isinstance(retrieval, dict)
                and retrieval.get("query", "").strip()
            ),
            "",
        )
    if not title:
        title = next(
            (
                context.strip()
                for context in reversed(state.get("important_context", []))
                if isinstance(context, str) and context.strip()
            ),
            "Research session",
        )

    referenced_papers = set(state.get("referenced_paper_ids", []))
    if not referenced_papers:
        referenced_papers = {
            paper.get("pmid") or paper.get("pmcid") or paper.get("doi")
            for retrieval in retrievals
            if isinstance(retrieval, dict)
            for paper in retrieval.get("referenced_papers", [])
            if isinstance(paper, dict)
            and (paper.get("pmid") or paper.get("pmcid") or paper.get("doi"))
        }
    return {
        "conversation_id": session["conversation_id"],
        "created_at": session["created_at"],
        "updated_at": session["updated_at"],
        "title": title,
        "analyzed_compounds": len(compounds),
        "cited_papers": len(referenced_papers),
        "retrieved_chunks": len({
            chunk_id
            for retrieval in retrievals
            if isinstance(retrieval, dict)
            for chunk_id in retrieval.get("retrieved_chunk_ids", [])
        }),
        "indexed_chunks": state.get("indexed_chunk_count", 0),
        "literature_searches": len(retrievals),
    }


def _run_and_persist(session, operation):
    previous_state = session["state"].model_copy(deep=True)
    try:
        result = operation()
        _persist_session(session)
        return result
    except SupabasePersistenceError:
        session["state"] = previous_state
        raise


@router.get("/health", response_model= HealthCheckResponse)
def health_check():
    return HealthCheckResponse(
        status="healthy",
        service="Drug Discovery RAG"
    )


@router.get("/literature/stats")
def literature_stats(_user: dict = Depends(require_authenticated_user)):
    return vector_store.get_collection_stats()


@router.get("/literature/retrievals")
def literature_retrievals(user: dict = Depends(require_authenticated_user)):
    try:
        return literature_repository.list_retrievals(user_id=user["id"])
    except SupabasePersistenceError as error:
        raise HTTPException(
            status_code=503,
            detail=str(error),
        ) from error


@router.get("/sessions")
def list_conversations(user: dict = Depends(require_authenticated_user)):
    try:
        sessions = conversation_repository.list_sessions(user["id"])
        return [_session_summary(session) for session in sessions]
    except SupabasePersistenceError as error:
        raise HTTPException(
            status_code=503,
            detail=str(error),
        ) from error


@router.post("/sessions")
def create_conversation(user: dict = Depends(require_authenticated_user)):
    conversation_id, session = create_session(user_id=user["id"])
    try:
        _persist_session(session)
    except SupabasePersistenceError as error:
        raise HTTPException(
            status_code=503,
            detail=str(error),
        ) from error
    session["state_loaded"] = True
    return {"conversation_id": conversation_id}


@router.post("/sessions/{conversation_id}/resume")
def resume_conversation(
    conversation_id: str,
    user: dict = Depends(require_authenticated_user),
):
    try:
        _load_persisted_session(conversation_id, user["id"])
        if not conversation_repository.touch_session(
            conversation_id,
            user["id"],
        ):
            raise HTTPException(
                status_code=404,
                detail="Conversation not found.",
            )
    except SupabasePersistenceError as error:
        raise HTTPException(
            status_code=503,
            detail=str(error),
        ) from error
    except PermissionError as error:
        raise HTTPException(
            status_code=403,
            detail=str(error),
        ) from error
    except ValueError as error:
        raise HTTPException(
            status_code=404,
            detail=str(error),
        ) from error

    return {"conversation_id": conversation_id}


@router.post("/c/{conversation_id}/clear")
def clear_conversation(
    conversation_id: str,
    user: dict = Depends(require_authenticated_user),
):
    try:
        _load_persisted_session(conversation_id, user["id"])
        cleared_state = ConversationState(conversation_id=conversation_id)
        conversation_repository.save_state(
            conversation_id=conversation_id,
            user_id=user["id"],
            state=cleared_state.model_dump(mode="json"),
        )
        clear_session(conversation_id, user_id=user["id"])
    except SupabasePersistenceError as error:
        raise HTTPException(
            status_code=503,
            detail=str(error),
        ) from error
    except ValueError as error:
        raise HTTPException(
            status_code=404,
            detail=str(error)
        ) from error
    except PermissionError as error:
        raise HTTPException(
            status_code=403,
            detail=str(error)
        ) from error

    return {
        "conversation_id": conversation_id,
        "message": "Conversation cleared"
    }
    
    
@router.post("/analyze", response_model=AnalysisResponse)
def analyze(
    request: AnalysisRequest,
    user: dict = Depends(require_authenticated_user),
):
    arguments = {}
    
    if request.mode == "literature_acquisition":
        arguments["page_size"] = request.page_size
        arguments["user_id"] = user["id"]
    elif request.mode == "similar_compound_search":
        arguments["target_compounds"] = request.target_compounds
    
    if request.conversation_id is None:
        raise HTTPException(
            status_code=400,
            detail="conversation_id is required"
        )
    conversation_id = str(request.conversation_id)

    try:
        session = _load_persisted_session(conversation_id, user["id"])
        def run_analysis():
            result = execute(
                mode=request.mode,
                query=request.query,
                state=session["state"],
                **arguments
            )
            if request.mode == "molecule_analysis":
                session["state"].set_title_from_analysis(
                    request.analysis_compounds or [request.query]
                )
            elif request.mode == "similar_compound_search":
                session["state"].set_title_from_similarity(request.query)
            elif request.mode == "literature_acquisition":
                session["state"].set_title_from_literature_acquisition(
                    request.query
                )
                session["state"].literature_acquisition_topic = request.query
                session["state"].literature_papers_added = (
                    result.papers_added or 0
                )
                session["state"].literature_chunks_added = (
                    result.chunks_added or 0
                )
                session["state"].literature_duplicates_filtered = (
                    result.duplicate_papers or 0
                )
                if result.chunks_added is not None:
                    session["state"].indexed_chunk_count += result.chunks_added
                session["state"].literature_messages.append(
                    ConversationMessage(
                        role="assistant",
                        text=(
                            f'Literature retrieval is complete for "{request.query}". '
                            "Ask a question to synthesize the indexed evidence."
                        ),
                    )
                )
            elif request.mode == "literature_conversation":
                session["state"].literature_messages.extend(
                    [
                        ConversationMessage(
                            role="user",
                            text=request.query,
                        ),
                        ConversationMessage(
                            role="assistant",
                            text=result.answer or "No response was returned!",
                            sources=[
                                source.model_dump(mode="json")
                                for source in result.sources
                            ],
                        ),
                    ]
                )
            return result

        result = _run_and_persist(session, run_analysis)
    except SupabasePersistenceError as error:
        raise HTTPException(
            status_code=503,
            detail=str(error),
        ) from error

    return AnalysisResponse(
        conversation_id=conversation_id,
        mode=request.mode,
        result=result
    )


@router.get("/c/{conversation_id}/compounds/{chembl_id}/{section}")
def get_compound_section(
    conversation_id: str,
    chembl_id: str,
    section: str,
    search: str = Query(default="", max_length=100),
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    user: dict = Depends(require_authenticated_user),
):
    try:
        session = _load_persisted_session(conversation_id, user["id"])
        result = _run_and_persist(
            session,
            lambda: orchestrator.get_compound_section(
                state=session["state"],
                chembl_id=chembl_id,
                section=section,
                search=search,
                limit=limit,
                offset=offset,
            )
        )
    except SupabasePersistenceError as error:
        raise HTTPException(
            status_code=503,
            detail=str(error),
        ) from error
    except ValueError as error:
        raise HTTPException(
            status_code=404 if "not part of this conversation" in str(error)
            else 400,
            detail=str(error),
        ) from error

    return {
        "conversation_id": conversation_id,
        "chembl_id": chembl_id,
        "section": section,
        "items": result["items"],
        "total": result["total"],
        "total_count": result["total_count"],
        "offset": offset,
        "limit": limit,
    }


@router.get("/image/{chembl_id}")
def get_compound_image(chembl_id: str):
    try:
        image_content = chembl_service.get_molecule_image(
            chembl_id
        )
        
        return Response(
            content=image_content,
            media_type="image/svg+xml"
        )
        
    except Exception as error:
        raise HTTPException(
            status_code=502,
            detail=f"Unable to retrieve compound image: {error}"
        ) from error


@router.post("/c/{conversation_id}", response_model=ConversationResponse)
def free_conversation(
    conversation_id: str,
    request: ConversationRequest,
    user: dict = Depends(require_authenticated_user),
):
    try:
        session = _load_persisted_session(conversation_id, user["id"])
        response = _run_and_persist(
            session,
            lambda: run_user_input(
                conversation_id=conversation_id,
                query=request.query,
                user_id=user["id"],
            )
        )
        return response
    except PermissionError as error:
        raise HTTPException(
            status_code=403,
            detail=str(error)
        ) from error
    except SupabasePersistenceError as error:
        raise HTTPException(
            status_code=503,
            detail=str(error),
        ) from error