from uuid import uuid4
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field

from models.similarity_search_result import SimilarCompound
from models.referenced_paper import ReferencedPaper
from models.compound_analysis import CompoundAnalysis


class EntitySummary(BaseModel):
    protein_count: Optional[int] = None
    side_effect_count: Optional[int] = None
    treatable_disease_count: Optional[int] = None


class EntityState(BaseModel):
    compound_details: CompoundAnalysis
    summary: EntitySummary = Field(default_factory=EntitySummary)
    loaded_sections: set[str] = Field(default_factory=set)
    
    def update_compound(self, compound: CompoundAnalysis):
        self.compound_details = compound

    def mark_section_loaded(self, section: str):
        self.loaded_sections.add(section)

    def update_section_count(self, section: str, count: int):
        count_fields = {
            "proteins": "protein_count",
            "side_effects": "side_effect_count",
            "diseases": "treatable_disease_count",
        }
        field = count_fields.get(section)
        if field is None:
            raise ValueError(f"Unknown compound section: {section}")
        setattr(self.summary, field, count)


class LiteratureRetrievalState(BaseModel):
    query: str

    category: Optional[str] = None

    retrieved_chunk_ids: List[str] = Field(
        default_factory=list,
        description="Chunk IDs retrieved for this literature retrieval."
    )

    referenced_papers: List[ReferencedPaper] = Field(
        default_factory=list,
        description="Papers referenced during this literature retrieval."
    )

    offset: int = 0


class ConversationMessage(BaseModel):
    role: Literal["user", "assistant"]
    text: str
    sources: List[Dict[str, Any]] = Field(default_factory=list)


class ConversationState(BaseModel):
    conversation_id: str = Field(
        default_factory=lambda: str(uuid4()),
        description="Unique identifier for this conversation."
    )

    title: Optional[str] = Field(
        default=None,
        description="Title selected by the first activity in this session."
    )
    
    analyzed_compounds: List[EntityState] = Field(
        default_factory=list,
        description="Compounds and summary data analyzed during this conversation."
    )
    
    similarity_results: List[SimilarCompound] = Field(
        default_factory=list,
        description="Similarity comparisons performed during this conversation."
    )
    
    referenced_paper_ids: set[str] = Field(
        default_factory=set,
        description="ID's of papers used in this conversation."
    )

    literature_retrievals: Dict[
        str,
        LiteratureRetrievalState
    ] = Field(
        default_factory=dict,
        description="Literature retrieval details"
    )

    indexed_chunk_count: int = Field(
        default=0,
        ge=0,
        description="Chunks newly indexed by literature acquisitions in this session."
    )

    literature_acquisition_topic: Optional[str] = None
    literature_papers_added: int = Field(default=0, ge=0)
    literature_chunks_added: int = Field(default=0, ge=0)
    literature_duplicates_filtered: int = Field(default=0, ge=0)

    important_context: List[str] = Field(
        default_factory=list,
        description="Conversation-specific facts that should persist across mode switches."
    )

    chat_messages: List[ConversationMessage] = Field(
        default_factory=list,
        description="Agent Mode messages persisted with this session."
    )

    literature_messages: List[ConversationMessage] = Field(
        default_factory=list,
        description="Literature Assistant messages persisted with this session."
    )

    def set_title_from_first_message(self, message: str):
        if not self.title and message.strip():
            self.title = message.strip()

    def set_title_from_analysis(self, compound_names: List[str]):
        if self.title:
            return

        names = [name.strip() for name in compound_names if name.strip()]
        if names:
            self.title = f"Analyze {', '.join(names)}"

    def set_title_from_similarity(self, query_compound: str):
        if not self.title and query_compound.strip():
            self.title = f"{query_compound.strip()} Similarity Analysis"

    def set_title_from_literature_acquisition(self, topic: str):
        if not self.title and topic.strip():
            self.title = f'Fetched literature on the topic "{topic.strip()}"'