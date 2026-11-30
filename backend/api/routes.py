from fastapi import APIRouter, Depends, HTTPException, Response

from api.request_models import (
    AnalysisRequest,
    ConversationRequest
)
from api.auth import require_authenticated_user
from api.response_models import (
    HealthCheckResponse,
    AnalysisResponse,
    ConversationResponse
)

from pipeline.run_pipeline import execute
from pipeline.run_free_conversation import (
    clear_session,
    create_session,
    get_or_create_session,
    run_user_input
)
from services.supabase_literature_repository import (
    SupabasePersistenceError,
    literature_repository,
)

from services.sources.chembl_service import chembl_service
from rag.vector_store import vector_store

router = APIRouter()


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


@router.post("/sessions")
def create_conversation(user: dict = Depends(require_authenticated_user)):
    conversation_id, _ = create_session(user_id=user["id"])
    return {"conversation_id": conversation_id}


@router.post("/c/{conversation_id}/clear")
def clear_conversation(
    conversation_id: str,
    user: dict = Depends(require_authenticated_user),
):
    try:
        clear_session(conversation_id, user_id=user["id"])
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
    
    if request.conversation_id is not None:
        try:
            conversation_id, session = get_or_create_session(
                str(request.conversation_id),
                user_id=user["id"],
            )
        except PermissionError as error:
            raise HTTPException(
                status_code=403,
                detail=str(error)
            ) from error
    else:
        raise HTTPException(
            status_code=400,
            detail="conversation_id is required"
        )

    try:
        result = execute(
            mode=request.mode,
            query=request.query,
            state=session["state"],
            **arguments
        )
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
        return run_user_input(
            conversation_id=conversation_id,
            query=request.query,
            user_id=user["id"],
        )
    except PermissionError as error:
        raise HTTPException(
            status_code=403,
            detail=str(error)
        ) from error