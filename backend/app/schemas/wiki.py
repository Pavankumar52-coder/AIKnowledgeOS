from pydantic import BaseModel, Field

class WikiCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=100, description="Title of the wiki article")
    category: str = Field("General", min_length=2, max_length=50, description="Category of the wiki article")
    content: str = Field(..., min_length=10, description="Markdown content of the wiki article")
