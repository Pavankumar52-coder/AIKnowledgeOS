import torch
from functools import lru_cache
from sentence_transformers import SentenceTransformer
from app.core.config import settings
from app.core.logging import logger


class EmbeddingService:
    def __init__(self):
        self.model_name = settings.EMBED_MODEL_NAME
        logger.info(f"Loading embedding model: {self.model_name}")
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        self.model = SentenceTransformer(self.model_name, device=self.device)
        logger.info(f"Embedding model loaded on device: {self.device}")

        # LRU cache for repeated query embeddings (saves ~30-100ms CPU inference per hit)
        @lru_cache(maxsize=512)
        def _cached_encode(query_text: str) -> tuple:
            vec = self.model.encode(query_text, show_progress_bar=False)
            return tuple(vec.tolist())

        self._cached_encode = _cached_encode

    def embed_documents(self, texts: list[str], batch_size: int = 64) -> list[list[float]]:
        """
        Embeds a list of text documents in memory-safe batches.
        """
        if not texts:
            return []
        embeddings = self.model.encode(
            texts,
            batch_size=batch_size,
            show_progress_bar=False,
        )
        return embeddings.tolist()

    def embed_query(self, text: str) -> list[float]:
        """
        Embeds a single query string using an LRU cache.
        """
        return list(self._cached_encode(text))


embedding_service = EmbeddingService()
