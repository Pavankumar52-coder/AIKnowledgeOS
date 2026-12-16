import os
import re
import time
from typing import List, Dict, Any
from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_community.document_loaders import (
    TextLoader,
    UnstructuredFileLoader,
    PyPDFLoader,
    Docx2txtLoader,
    CSVLoader
)
from app.core.logging import logger

class IngestionService:
    def scrub_sensitive_data(self, text: str) -> str:
        """
        Identify and redact sensitive PII patterns (SSNs, Card details, and routing details).
        """
        ssn_pattern = r"\b\d{3}[- ]?\d{2}[- ]?\d{4}\b"
        cc_pattern = r"\b\d{4}[- ]?\d{4}[- ]?\d{4}[- ]?\d{4}\b"
        routing_pattern = r"\b(routing|rtn):?\s*\d{9}\b"
        
        text = re.sub(ssn_pattern, "[REDACTED SSN]", text, flags=re.IGNORECASE)
        text = re.sub(cc_pattern, "[REDACTED CARD]", text, flags=re.IGNORECASE)
        text = re.sub(routing_pattern, "routing: [REDACTED ROUTING]", text, flags=re.IGNORECASE)
        return text

    def __init__(self, chunk_size: int = 2000, chunk_overlap: int = 200):
        """
        Initializes the ingestion service.
        Note: chunk_size of 2000 characters is approximately 500 tokens.
        """
        self.text_splitter = RecursiveCharacterTextSplitter(
            chunk_size=chunk_size,
            chunk_overlap=chunk_overlap,
            length_function=len,
            add_start_index=True
        )

    def load_document(self, file_path: str) -> List[Document]:
        """
        Loads a document based on its file extension with fallbacks if complex libraries fail.
        """
        ext = os.path.splitext(file_path)[1].lower()
        logger.info(f"Loading document: {file_path} with extension {ext}")
        
        try:
            if ext == ".pdf":
                try:
                    loader = UnstructuredFileLoader(file_path)
                    return loader.load()
                except Exception as e:
                    logger.warning(f"Unstructured PDF loader failed: {e}. Falling back to PyPDFLoader.")
                    loader = PyPDFLoader(file_path)
                    return loader.load()
            
            elif ext in [".docx", ".doc"]:
                try:
                    loader = UnstructuredFileLoader(file_path)
                    return loader.load()
                except Exception as e:
                    logger.warning(f"Unstructured DOCX loader failed: {e}. Falling back to Docx2txtLoader.")
                    loader = Docx2txtLoader(file_path)
                    return loader.load()
            
            elif ext == ".csv":
                loader = CSVLoader(file_path)
                return loader.load()
            
            elif ext in [".txt", ".md", ".json"]:
                loader = TextLoader(file_path, encoding="utf-8")
                return loader.load()
            
            else:
                # Default fallback
                logger.info(f"Unknown extension {ext}, using UnstructuredFileLoader.")
                loader = UnstructuredFileLoader(file_path)
                return loader.load()
        except Exception as e:
            logger.error(f"Failed to load document {file_path}: {str(e)}")
            raise e

    def classify_category(self, content: str) -> str:
        """
        Classifies document theme using keyword frequencies.
        """
        text = content.lower()
        keywords = {
            "hr": ["hr", "employee", "benefits", "leave", "holiday", "sick", "salary", "vacation", "insurance", "onboarding"],
            "finance": ["finance", "billing", "invoice", "payment", "revenue", "budget", "cost", "reimbursement", "payroll", "tax"],
            "engineering": ["code", "software", "deploy", "server", "git", "database", "api", "engineering", "testing", "architecture"],
            "operations": ["operations", "process", "workflow", "meeting", "office", "policy", "guidelines", "compliance", "safety", "admin"]
        }
        
        scores = {cat: 0 for cat in keywords}
        for cat, words in keywords.items():
            for word in words:
                scores[cat] += text.count(word)
                
        best_cat = max(scores, key=scores.get)
        # If no keywords matched, default to operations
        if scores[best_cat] == 0:
            return "operations"
        return best_cat

    def process_document(self, file_path: str, original_filename: str) -> List[Document]:
        """
        Loads, chunks, and enriches metadata for a document.
        """
        raw_docs = self.load_document(file_path)
        chunks = self.text_splitter.split_documents(raw_docs)
        
        # Sample text content for classification
        sample_text = "".join([doc.page_content for doc in raw_docs[:3]])
        category = self.classify_category(sample_text)
        
        processed_chunks = []
        for i, chunk in enumerate(chunks):
            # Extract metadata
            metadata: Dict[str, Any] = {
                "source": original_filename,
                "filename": original_filename,
                "chunk_index": i,
                "timestamp": time.time(),
                "page": chunk.metadata.get("page", 1),
                "category": category
            }
            
            # Simple heuristic for section heading
            content_lines = chunk.page_content.strip().split("\n")
            if content_lines and len(content_lines[0]) < 100:
                metadata["section_heading"] = content_lines[0]
            else:
                metadata["section_heading"] = "General Content"
                
            # Create a new document with clean, standardized metadata
            new_doc = Document(
                page_content=self.scrub_sensitive_data(chunk.page_content),
                metadata=metadata
            )
            processed_chunks.append(new_doc)
            
        logger.info(f"Processed {original_filename} (category={category}) into {len(processed_chunks)} chunks.")
        return processed_chunks

ingestion_service = IngestionService()
