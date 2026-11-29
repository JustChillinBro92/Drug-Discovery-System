from typing import Any, Optional

from pydantic import BaseModel, Field

from models.paper_entity import PaperEntity


class SourceReference(BaseModel):
    title: Optional[str] = None
    snippet: Optional[str] = None
    chunk_ids: list[str] = []
    pmid: Optional[str] = None
    pmcid: Optional[str] = None
    doi: Optional[str] = None
    journal: Optional[str] = None
    publication_year: Optional[int] = None
    url: Optional[str] = None
    similarity_score: Optional[float]
    

class PipelineResponse(BaseModel):
    mode: str
    answer: Optional[str] = None
    data: Optional[dict[str, Any]] = None
    message: Optional[str] = None
    papers_added: Optional[int] = None
    chunks_added: Optional[int] = None
    duplicate_papers: Optional[int] = None
    global_active_papers: Optional[int] = None
    global_active_chunks: Optional[int] = None
    sources: list[SourceReference] = []
    papers: list[PaperEntity] = Field(
        default_factory=list
    )