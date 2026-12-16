import torch
from typing import List, Dict, Any
from sentence_transformers import CrossEncoder
from app.core.logging import logger

class RerankerService:
    def __init__(self):
        self.model_name = "cross-encoder/ms-marco-MiniLM-L-6-v2"
        logger.info(f"Loading local Cross-Encoder reranker model: {self.model_name}")
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        try:
            self.model = CrossEncoder(self.model_name, device=self.device)
            logger.info(f"Reranker model loaded successfully on: {self.device}")
            self.enabled = True
        except Exception as e:
            logger.error(f"Failed to load reranker model: {str(e)}. Reranking will be disabled.")
            self.enabled = False

    def rerank(self, query: str, documents: List[Dict[str, Any]], top_n: int = 3) -> List[Dict[str, Any]]:
        """
        Reranks a list of retrieved documents based on cross-encoder similarity score.
        """
        if not self.enabled or not documents:
            return documents[:top_n]

        # Structure pairs: [[query, document_content_1], [query, document_content_2], ...]
        pairs = [[query, doc["content"]] for doc in documents]
        
        logger.info(f"Reranking {len(documents)} document chunks for query...")
        scores = self.model.predict(pairs)
        
        # Add scores to documents
        for i, score in enumerate(scores):
            documents[i]["rerank_score"] = float(score)

        # Sort documents by rerank score descending
        reranked_docs = sorted(documents, key=lambda x: x["rerank_score"], reverse=True)
        
        logger.info(f"Reranking complete. Selected top {min(top_n, len(reranked_docs))} items.")
        return reranked_docs[:top_n]

reranker_service = RerankerService()
