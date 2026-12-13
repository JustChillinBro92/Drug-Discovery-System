import json
from uuid import uuid4

from models.conversation_state import ConversationMessage, ConversationState
from api.response_models import ConversationResponse

from config.config import settings

from llm.openai_client import OpenAIClient
from llm.tool_router import ToolRouter

from pipeline.resolvers.free_conversation_resolver import FreeConversationResolver
from pipeline.run_pipeline import orchestrator

from rag.vector_store import vector_store


conversation_sessions = {}


def create_session_id() -> str:
    return str(uuid4())

    
def get_or_create_session(
    conversation_id: str | None = None,
    create_new: bool = False,
    user_id: str | None = None,
):
    if create_new or conversation_id is None:
        conversation_id = create_session_id()
        return conversation_id, _get_session(conversation_id, user_id)
    return conversation_id, _get_session(conversation_id, user_id)


def _get_session(conversation_id: str, user_id: str | None = None):
    session = conversation_sessions.get(conversation_id)
    if session is not None:
        if session["user_id"] != user_id:
            raise PermissionError("This conversation belongs to another user.")
        return session

    session = {
        "user_id": user_id,
        "state_loaded": False,
        "state": ConversationState(
            conversation_id=conversation_id
        ),
        "resolver": FreeConversationResolver(
            tool_router=ToolRouter(
                client=OpenAIClient(
                    api_key=settings.OPENAI_WRAPPER_API_KEY
                ),
                generator=None
            ),
            resolvers=orchestrator.resolvers
        )
    }
    conversation_sessions[conversation_id] = session
    return session


def create_session(user_id: str | None = None):
    conversation_id = create_session_id()
    session = _get_session(conversation_id, user_id)
    return conversation_id, session


def clear_session(conversation_id: str, user_id: str | None = None):
    session = conversation_sessions.get(conversation_id)
    if session is None:
        raise ValueError("Conversation not found")
    if session["user_id"] != user_id:
        raise PermissionError("This conversation belongs to another user.")

    session["state"] = ConversationState(
        conversation_id=conversation_id
    )
    session["state_loaded"] = True
    return session


def discard_session(conversation_id: str, user_id: str | None = None):
    session = conversation_sessions.get(conversation_id)
    if session is not None and session["user_id"] == user_id:
        del conversation_sessions[conversation_id]


def execute(
    conversation_id: str,
    query: str,
    user_id: str | None = None,
):
    _, session = get_or_create_session(
        conversation_id,
        user_id=user_id,
    )

    return session["resolver"].run(
        query=query,
        state=session["state"]
    )


def run_user_input(
    conversation_id: str,
    query: str,
    user_id: str | None = None,
):
    session = _get_session(conversation_id, user_id)
    session["state"].set_title_from_first_message(query)
    response = execute(conversation_id, query, user_id=user_id)
    session["state"].chat_messages.extend(
        [
            ConversationMessage(role="user", text=query),
            ConversationMessage(
                role="assistant",
                text=response.answer or "",
            ),
        ]
    )

    print("\nAI:", response.answer)

    # Debug
    print("\nTool results:")
    print(json.dumps(response.data, indent=2))

    return ConversationResponse(
        conversation_id=conversation_id,
        mode=response.mode,
        message=response.answer,
        data=response.data
    )
    
    
if __name__ == "__main__":
    conversation_id = create_session_id()
    print("\nConversation started. Type 'exit' to stop.")
    print(f"Conversation Id: {conversation_id}")

    try:
        while True:
            query = input("\nYou: ").strip()
            if query.lower() in {"exit", "quit"}:
                break
            if not query:
                continue

            run_user_input(conversation_id, query)
    finally:
        vector_store.close()
