from pydantic import BaseModel, Field
from typing import Literal

class Component(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    shape: Literal['ellipsoid', 'box', 'cylinder', 'cone', 'torus']
    center_mm: list[float] = Field(min_length=3, max_length=3)
    size_mm: list[float] = Field(min_length=3, max_length=3)
    color_hex: str = Field(default='#8b9bb4', pattern=r'^#[0-9a-fA-F]{6}$')

class ModelPlan(BaseModel):
    title: str
    category: Literal['character', 'object', 'animal', 'mechanical', 'decorative']
    summary: str
    components: list[Component] = Field(min_length=1, max_length=80)
    suggested_height_mm: float = Field(default=100, ge=10, le=220)
    warnings: list[str] = Field(default_factory=list)
