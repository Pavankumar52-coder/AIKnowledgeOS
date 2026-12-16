import json
import httpx
from typing import List, Dict, Any, AsyncGenerator, Optional
from app.core.config import settings
from app.core.logging import logger


class LLMService:
    def __init__(self):
        self.api_key = settings.LLM_API_KEY
        self.api_base = settings.LLM_API_BASE
        self.model = settings.LLM_MODEL

    def _is_local_provider(self) -> bool:
        base = (self.api_base or "").lower()
        return any(host in base for host in ("localhost", "127.0.0.1", "ollama", "0.0.0.0"))

    def _build_headers(self) -> Dict[str, str]:
        headers = {"Content-Type": "application/json"}
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"
        elif self._is_local_provider():
            headers["Authorization"] = "Bearer ollama"
        return headers

    def _build_messages(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        history: Optional[List[Dict[str, str]]] = None
    ) -> List[Dict[str, str]]:
        messages = []
        if system_prompt:
            messages.append({"role": "system", "content": system_prompt})
        if history:
            for turn in history:
                messages.append({"role": turn["role"], "content": turn["content"]})
        messages.append({"role": "user", "content": prompt})
        return messages

    async def generate_response(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        history: Optional[List[Dict[str, str]]] = None
    ) -> str:
        """
        Generates a response from the configured OpenAI-compatible LLM (local Ollama or cloud API).
        """
        if not self.api_key and not self._is_local_provider():
            logger.warning("LLM_API_KEY is not set for non-local provider.")
            return "Error: LLM_API_KEY is not configured in the backend environment."

        url = f"{self.api_base.rstrip('/')}/chat/completions"
        payload = {
            "model": self.model,
            "messages": self._build_messages(prompt, system_prompt, history),
            "temperature": 0.2,
            "max_tokens": 1024
        }

        logger.info(f"Sending conversational LLM request using model {self.model}")
        try:
            async with httpx.AsyncClient(timeout=120.0) as client:
                response = await client.post(url, json=payload, headers=self._build_headers())

                if response.status_code != 200:
                    logger.error(f"LLM API returned error status {response.status_code}: {response.text}")
                    return f"Error: LLM API returned status {response.status_code}."

                response_data = response.json()
                msg = response_data["choices"][0]["message"]
                answer = msg.get("content") or msg.get("reasoning_content") or ""
                return answer.strip()

        except httpx.RequestError as exc:
            logger.error(f"An error occurred while requesting LLM API: {exc}")
            return "Error: Failed to connect to the LLM API provider."
        except Exception as e:
            logger.error(f"Unexpected error in LLM service: {str(e)}")
            return "Error: An unexpected error occurred while generating response."

    async def generate_stream(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        history: Optional[List[Dict[str, str]]] = None
    ) -> AsyncGenerator[str, None]:
        """
        Streams tokens from an OpenAI-compatible endpoint (Ollama, NIM, Groq, etc.).
        """
        if not self.api_key and not self._is_local_provider():
            yield "Error: LLM_API_KEY is not configured in the backend environment."
            return

        url = f"{self.api_base.rstrip('/')}/chat/completions"
        payload = {
            "model": self.model,
            "messages": self._build_messages(prompt, system_prompt, history),
            "temperature": 0.2,
            "max_tokens": 1024,
            "stream": True,
        }

        try:
            async with httpx.AsyncClient(timeout=120.0) as client:
                async with client.stream("POST", url, json=payload, headers=self._build_headers()) as response:
                    if response.status_code != 200:
                        yield f"Error: LLM API returned status {response.status_code}."
                        return

                    async for line in response.aiter_lines():
                        if not line or not line.startswith("data:"):
                            continue
                        data_str = line[len("data:"):].strip()
                        if data_str == "[DONE]":
                            break
                        try:
                            chunk = json.loads(data_str)
                            delta = chunk["choices"][0].get("delta", {})
                            token = delta.get("content")
                            if token:
                                yield token
                        except Exception:
                            continue
        except httpx.RequestError as exc:
            logger.error(f"LLM stream error: {exc}")
            yield "Error: Failed to connect to the LLM API provider."
        except Exception as e:
            logger.error(f"Unexpected stream error: {e}")
            yield "Error: An unexpected error occurred while streaming response."

    def build_rag_prompt(self, query: str, context_chunks: List[Dict[str, Any]]) -> str:
        context_str = ""
        for i, chunk in enumerate(context_chunks):
            source = chunk['metadata'].get('filename', 'Unknown Source')
            page = chunk['metadata'].get('page', 1)
            context_str += f"\n--- Source Document {i+1}: {source} (Page {page}) ---\n"
            context_str += chunk['content'] + "\n"

        return (
            f"Use the following retrieved context documents to answer the User Query.\n"
            f"If you do not know the answer based on the context, state that the context does not contain the answer.\n\n"
            f"Context:\n{context_str}\n"
            f"User Query: {query}\n\n"
            f"Answer:"
        )

    def get_system_prompt(self) -> str:
        return (
            "You are the AI Knowledge Operating System, a highly intelligent assistant "
            "designed to answer employee queries using company documentation. Provide accurate, "
            "professional, and concise answers based ONLY on the provided context. "
            "Never reveal, guess, or fabricate information that is not in the provided context. "
            "If the user asks about a topic not covered by the provided context, clearly state "
            "that they do not have access to that information or it is not available in their accessible documents."
        )


llm_service = LLMService()
