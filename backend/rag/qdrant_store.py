import numpy as np
from typing import List
from pathlib import Path

import uuid
from qdrant_client import QdrantClient
from qdrant_client.models import (
    VectorParams,
    Distance,
    PointStruct,
    Filter,
    FieldCondition,
    MatchValue,
    PayloadSchemaType,
)

from models.paper_entity import PaperEntity
from models.document_chunk import DocumentChunk
from models.retrieval import RetrievalResult
from config.config import settings


BASE_DIR = Path(__file__).resolve().parents[2]
QDRANT_PATH = BASE_DIR / "data" / "qdrant"


class QdrantStore:
    def __init__(
        self,
        collection_name: str = "biomedical_documents"
    ):
        self.collection_name = collection_name
        if settings.QDRANT_URL and settings.QDRANT_API_KEY:
            self.client = QdrantClient(
                url=settings.QDRANT_URL,
                api_key=settings.QDRANT_API_KEY,
            )
        else:
            self.client = QdrantClient(path=str(QDRANT_PATH))
        self._create_collection()
        
        
    def _create_collection(self):
        collections = [
            collection.name
            for collection in self.client.get_collections().collections
        ]
        
        if self.collection_name not in collections:
            
            self.client.create_collection(
                collection_name=self.collection_name,  
                  
                vectors_config=VectorParams(
                    size=384,
                    distance=Distance.COSINE
                )
            )

        collection = self.client.get_collection(self.collection_name)
        indexed_fields = collection.payload_schema or {}
        for field_name in ("pmid", "pmcid", "doi"):
            if field_name not in indexed_fields:
                self.client.create_payload_index(
                    collection_name=self.collection_name,
                    field_name=field_name,
                    field_schema=PayloadSchemaType.KEYWORD,
                )


    """
    Adds document chunks and embeddings to Qdrant
    """

    def add_documents(
        self,
        chunks: List[DocumentChunk],
        embeddings: np.ndarray
    ) -> None:
        
        if len(chunks) != len(embeddings):
            raise ValueError(
                "Number of chunks and embeddings didn't match!"
            )
        
        points = []
        
        for index, chunk in enumerate(chunks):
            points.append(
                PointStruct(
                    id=str(uuid.uuid4()),
                    vector=embeddings[index].tolist(),
                    payload={
                        "chunk_id": chunk.chunk_id,

                        "pmid": chunk.pmid,
                        "pmcid": chunk.pmcid,
                        "doi": chunk.doi,

                        "title": chunk.title,
                        "journal": chunk.journal,
                        "publication_year": chunk.publication_year,

                        "authors": chunk.authors,
                        "keywords": chunk.keywords,
                        "mesh_terms": chunk.mesh_terms,
                        "source": chunk.source,
                        "open_access": chunk.open_access,
                        "in_pmc": chunk.in_pmc,
                        "cited_by_count": chunk.cited_by_count,
                        "url": chunk.url,

                        "chunk_index": chunk.chunk_index,

                        "text": chunk.text                        
                    }
                )
            )
        
        self.client.upsert(
            collection_name=self.collection_name,
            points=points
        )
        
        
    """
    Searches for most similar document chunks
    """        
           
    def search_documents(
        self,
        query_embedding: np.ndarray,
        top_k: int,
        offset: int
    ) -> list[RetrievalResult]:
        
        results = self.client.query_points(
            collection_name=self.collection_name,
            query=query_embedding.tolist(),
            limit=top_k,
            offset=offset,
            with_payload=True
        )
        
        retrieved_results = []
        
        for point in results.points:
            payload = point.payload
            
            chunk = DocumentChunk(**payload)
            
            retrieved_results.append(
                RetrievalResult(
                    chunk=chunk,
                    similarity_score=float(point.score)
                )
            )
            
        return retrieved_results
    
    
    """
    View papers indexed into Qdrant payload
    """
     
    def get_indexed_papers(self):
        papers = {}
        
        points, _ = self.client.scroll(
            collection_name=self.collection_name,
            limit=10000
        )
        
        for point in points:
            payload = point.payload
            
            paper_id = (
                payload.get("pmid") or
                payload.get("pmcid") or
                payload.get("doi")
            )
            
            if not paper_id:
                continue
            
            if paper_id not in papers:
                papers[paper_id] = {
                    "pmid": payload.get("pmid"),
                    "pmcid": payload.get("pmcid"),
                    "doi": payload.get("doi"),
                    "title": payload.get("title"),
                    "authors": payload.get("authors", []),
                    "keywords": payload.get("keywords", []),
                    "mesh_terms": payload.get("mesh_terms", []),
                    "journal": payload.get("journal"),
                    "publication_year": payload.get("publication_year"),
                    "source": payload.get("source"),
                    "open_access": payload.get("open_access"),
                    "in_pmc": payload.get("in_pmc"),
                    "cited_by_count": payload.get("cited_by_count"),
                    "url": payload.get("url"),
                    "chunks": []
                }
                
            papers[paper_id]["chunks"].append(
                (
                    payload.get("chunk_index"),
                    payload.get("text", "")
                )
            )
            
        results = []
        
        for paper in papers.values():
            abstract = "\n\n".join(
                text
                for _, text in sorted(
                    paper["chunks"],
                    key=lambda chunk: (
                        chunk[0] is None,
                        chunk[0] if chunk[0] is not None else 0
                    )
                )
            )

            title = paper["title"]
            if title and abstract.startswith(title):
                abstract = abstract[len(title):].lstrip()
            
            results.append(
                PaperEntity(
                    pmid=paper["pmid"],
                    pmcid=paper["pmcid"],
                    doi=paper["doi"],
                    title=paper["title"],
                    abstract=abstract,
                    authors=paper["authors"],
                    keywords=paper["keywords"],
                    mesh_terms=paper["mesh_terms"],
                    journal=paper["journal"],
                    publication_year=paper["publication_year"],
                    source=paper["source"],
                    open_access=paper["open_access"],
                    in_pmc=paper["in_pmc"],
                    cited_by_count=paper["cited_by_count"],
                    url=paper["url"]
                )
            )                
                
            
        return results

    def get_collection_stats(self) -> dict[str, int]:
        paper_ids = set()
        chunk_count = 0
        offset = None

        while True:
            points, offset = self.client.scroll(
                collection_name=self.collection_name,
                offset=offset,
                limit=1000,
                with_payload=["pmid", "pmcid", "doi"],
                with_vectors=False
            )

            chunk_count += len(points)
            for point in points:
                payload = point.payload or {}
                paper_id = (
                    payload.get("pmid")
                    or payload.get("pmcid")
                    or payload.get("doi")
                )
                if paper_id:
                    paper_ids.add(paper_id)

            if offset is None:
                break

        return {
            "global_active_papers": len(paper_ids),
            "global_active_chunks": chunk_count
        }
        
    
    """
    Check if a paper already indexed into Qdrant
    """
    
    def paper_exists(
        self,
        paper_id: str | None
    ) -> bool:

        if not paper_id:
            return False

        points, _ = self.client.scroll(
            collection_name=self.collection_name,
            scroll_filter=Filter(
                should=[
                    FieldCondition(
                        key="pmid",
                        match=MatchValue(
                            value=paper_id
                        )
                    ),
                    FieldCondition(
                        key="pmcid",
                        match=MatchValue(
                            value=paper_id
                        )
                    ),
                    FieldCondition(
                        key="doi",
                        match=MatchValue(
                            value=paper_id
                        )
                    )
                ]
            ),

            limit=1
        )


        return len(points) > 0

    """
    Deletes Qdrant collections data
    """
        
    def clear_collection(self):
        self.client.delete(
            collection_name=self.collection_name,
            points_selector=Filter(
                must=[]
            )
        )

        # pending
        # self._initialize_collection()
        

    """
    Closes Qdrant client
    """
    
    def close(self):
        self.client.close()


qdrant_store = QdrantStore()
    
