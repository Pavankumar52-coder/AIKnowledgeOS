# Database & Vector Infrastructure Standards (ENG-DB-210)

## Vector Index & HNSW Tuning
ChromaDB and Qdrant collections use cosine distance with HNSW parameters `M=16` and `ef_construction=200`. Hybrid search combines dense embeddings with SQLite FTS5 BM25 via Reciprocal Rank Fusion (RRF, k=60).

## Relational Database & Caching
Production PostgreSQL clusters require automated daily snapshots with an RPO of 15 minutes and an RTO of 1 hour. Redis session caches use a default TTL of 3600 seconds and LRU eviction (`maxmemory-policy allkeys-lru`).
