import os
from typing import List, Union
from pydantic import AnyHttpUrl, BeforeValidator, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from typing_extensions import Annotated


def parse_cors_origins(v: Union[str, List[str]]) -> List[str]:
    if isinstance(v, str) and not v.startswith("["):
        return [i.strip() for i in v.split(",")]
    elif isinstance(v, (list, str)):
        return v
    raise ValueError(v)


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), ".env"),
        env_ignore_empty=True,
        extra="ignore"
    )

    PROJECT_NAME: str = "AI Knowledge OS"
    API_V1_STR: str = "/api/v1"
    SECRET_KEY: str = "super-secret-workspace-key-999"
    
    # CORS Origins
    BACKEND_CORS_ORIGINS: Annotated[
        List[str], BeforeValidator(parse_cors_origins)
    ] = ["http://localhost:3001", "http://127.0.0.1:3001"]

    # Vector DB
    VECTOR_DB_DIR: str = "./chroma_db"

    # Embeddings
    EMBED_MODEL_NAME: str = "BAAI/bge-base-en-v1.5"

    # LLM Settings
    LLM_API_BASE: str = "https://integrate.api.nvidia.com/v1"
    LLM_API_KEY: str = ""
    LLM_MODEL: str = "nvidia/nemotron-3.5-lightning-30b-a3b"

settings = Settings()
