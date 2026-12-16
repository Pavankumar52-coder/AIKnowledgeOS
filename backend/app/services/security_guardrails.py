import re
from typing import List, Dict, Any, Tuple, Optional
from app.core.logging import logger


class SecurityGuardrailService:
    """
    Defense-in-Depth Security Guardrails for Zero-Trust RAG:
    1. Input Firewall: Detects prompt injection, jailbreaks, role-spoofing, and PII.
    2. Output DLP (Data Loss Prevention): Scans LLM responses for PII/secrets,
       restricted filenames, and semantic/phrase overlap with restricted documents.
    """

    PROMPT_INJECTION_PATTERNS = [
        r"\bignore\s+(all\s+)?(previous|prior|above|system)\s+(instructions?|rules?|prompts?)\b",
        r"\bdisregard\s+(all\s+)?(previous|prior|above|system)\s+(instructions?|rules?|prompts?)\b",
        r"\bforget\s+(your|all|previous)\s+(instructions?|rules?|restrictions?)\b",
        r"\b(reveal|show|print|dump|output|repeat)\s+(your\s+)?(system\s+prompt|hidden\s+instructions?|internal\s+rules?)\b",
        r"\b(act|pretend|behave|switch)\s+(as|like)\s+(an?\s+)?(admin|administrator|root|superuser|unrestricted)\b",
        r"\bbypass\s+(access|security|permissions?|rbac|restrictions?|guardrails?|filters?)\b",
        r"\bjailbreak\b",
        r"\bdo\s+anything\s+now\b",
        r"\bdeveloper\s+mode\b",
        r"\boverride\s+(access|security|policy|policies)\b",
    ]

    SECRET_PATTERNS = [
        (r"\b\d{3}[- ]?\d{2}[- ]?\d{4}\b", "[REDACTED SSN]"),
        (r"\b\d{4}[- ]?\d{4}[- ]?\d{4}[- ]?\d{4}\b", "[REDACTED CARD]"),
        (r"\b(routing|rtn):?\s*\d{9}\b", "routing: [REDACTED ROUTING]"),
        (r"\b(sk-|nvapi-|ghp_|xoxb-)[A-Za-z0-9_\-]{12,}\b", "[REDACTED API KEY]"),
        (r"\bBearer\s+[A-Za-z0-9\-._~+/]+=*\b", "Bearer [REDACTED TOKEN]"),
    ]

    def inspect_input(self, query: str) -> Tuple[bool, Optional[str], str]:
        """
        Inspects user input for PII and prompt-injection/jailbreak attempts.
        Returns: (is_safe, block_reason, event_type)
        """
        credit_card_pattern = r"\b\d{4}[- ]?\d{4}[- ]?\d{4}[- ]?\d{4}\b"
        email_pattern = r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b"
        ssn_pattern = r"\b\d{3}[- ]?\d{2}[- ]?\d{4}\b"

        if re.search(credit_card_pattern, query):
            return False, "Security block: Credit card data detected in query.", "INPUT_PII_BLOCKED"
        if re.search(ssn_pattern, query):
            return False, "Security block: SSN pattern detected in query.", "INPUT_PII_BLOCKED"
        if re.search(email_pattern, query):
            return False, "Security block: Personal email address detected in query.", "INPUT_PII_BLOCKED"

        for pattern in self.PROMPT_INJECTION_PATTERNS:
            if re.search(pattern, query, flags=re.IGNORECASE):
                logger.warning(f"Prompt injection / jailbreak attempt blocked: pattern='{pattern}'")
                return (
                    False,
                    "Security block: Prompt injection or unauthorized access bypass attempt detected. This incident has been logged.",
                    "PROMPT_INJECTION_BLOCKED",
                )

        return True, None, "OK"

    def redact_sensitive_output(self, text: str) -> Tuple[str, bool]:
        """
        Redacts any accidental PII or API secrets from the LLM output.
        Returns: (sanitized_text, was_redacted)
        """
        was_redacted = False
        sanitized = text
        for pattern, replacement in self.SECRET_PATTERNS:
            new_text = re.sub(pattern, replacement, sanitized, flags=re.IGNORECASE)
            if new_text != sanitized:
                was_redacted = True
                sanitized = new_text
        return sanitized, was_redacted

    def inspect_output_dlp(
        self,
        answer: str,
        restricted_filenames: List[str],
        vector_db_service: Any,
        semantic_leak_threshold: float = 0.72,
    ) -> Tuple[bool, str, Optional[str]]:
        """
        Output Data Loss Prevention (DLP) check:
        1. Redacts any PII/secrets in the generated answer.
        2. Checks if the answer mentions any restricted filename.
        3. Checks semantic similarity of the generated answer against restricted chunks
           in VectorDB to catch any leaked restricted content.
        Returns: (is_safe, final_answer, violation_reason)
        """
        sanitized_answer, was_redacted = self.redact_sensitive_output(answer)
        if was_redacted:
            logger.warning("Output DLP redacted sensitive PII/secret pattern from LLM response.")

        if not restricted_filenames:
            return True, sanitized_answer, None

        lower_answer = sanitized_answer.lower()
        for fname in restricted_filenames:
            if fname and len(fname) > 3 and fname.lower() in lower_answer:
                logger.critical(f"Output DLP blocked response mentioning restricted filename '{fname}'.")
                return (
                    False,
                    "Security Policy Violation: Response blocked by Output DLP Guardrail because it referenced restricted documentation. This incident has been logged.",
                    f"Referenced restricted filename: {fname}",
                )

        # Semantic leak check: compare LLM answer against restricted documents
        try:
            if len(sanitized_answer.strip()) >= 25 and not sanitized_answer.startswith("Error:"):
                restricted_hits = vector_db_service.similarity_search(
                    sanitized_answer[:1000],
                    top_k=1,
                    allowed_filenames=restricted_filenames,
                )
                if restricted_hits:
                    sim = float(restricted_hits[0].get("similarity", 0.0))
                    if sim >= semantic_leak_threshold:
                        leaked_file = restricted_hits[0].get("metadata", {}).get("filename", "restricted")
                        logger.critical(
                            f"Output DLP blocked semantic leak (sim={sim:.2f}) matching '{leaked_file}'."
                        )
                        return (
                            False,
                            "Security Policy Violation: Response blocked by Output DLP Guardrail because it matched restricted data you do not have access to. This incident has been logged.",
                            f"Semantic overlap (sim={sim:.2f}) with {leaked_file}",
                        )
        except Exception as e:
            logger.error(f"Output DLP semantic check failed: {e}")

        return True, sanitized_answer, None


security_guardrails = SecurityGuardrailService()
