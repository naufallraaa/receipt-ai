import re
from typing import Literal, Optional
from pydantic import BaseModel, Field, field_validator

ReceiptCategory = Literal[
    "Makanan & Minuman",
    "Belanja Harian",
    "Transportasi",
    "Kesehatan",
    "Hiburan",
    "Tagihan & Utilitas",
    "Pendidikan",
    "Belanja Online/Fashion",
    "Lainnya",
]

ISO_DATE_PATTERN = re.compile(r"^\d{4}-\d{2}-\d{2}$")


class ReceiptItemExtraction(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    qty: int = Field(ge=1, le=10000)
    unit_price: Optional[int] = Field(default=None, ge=0)
    subtotal: Optional[int] = Field(default=None, ge=0)

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("Item name cannot be blank")
        return stripped


class ReceiptExtraction(BaseModel):
    is_receipt: bool
    merchant: Optional[str] = Field(default=None, max_length=200)
    date: Optional[str] = Field(default=None)
    items: list[ReceiptItemExtraction] = Field(default_factory=list, max_length=200)
    subtotal: Optional[int] = Field(default=None, ge=0)
    tax: int = Field(default=0, ge=0)
    service_charge: int = Field(default=0, ge=0)
    discount: int = Field(default=0, ge=0)
    total: Optional[int] = Field(default=None, ge=0)
    category: Optional[ReceiptCategory] = Field(default=None)
    confidence: float = Field(ge=0.0, le=1.0)
    notes: Optional[str] = Field(default=None, max_length=500)

    @field_validator("merchant")
    @classmethod
    def normalize_merchant(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        stripped = value.strip()
        return stripped or None

    @field_validator("date")
    @classmethod
    def validate_iso_date(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        stripped = value.strip()
        if not ISO_DATE_PATTERN.match(stripped):
            raise ValueError("Date must be YYYY-MM-DD or null")
        return stripped

    @field_validator("tax", "service_charge", "discount", mode="before")
    @classmethod
    def default_null_charges(cls, value: object) -> object:
        return 0 if value is None else value


class GeminiReceiptItemResponseSchema(BaseModel):
    """Constraint-free schema passed to Gemini structured output to stay within FSM limits."""

    name: str
    qty: int
    unit_price: Optional[int] = None
    subtotal: Optional[int] = None


class GeminiReceiptResponseSchema(BaseModel):
    """Constraint-free schema for Gemini response_schema; strict bounds run in ReceiptExtraction."""

    is_receipt: bool
    merchant: Optional[str] = None
    date: Optional[str] = None
    items: list[GeminiReceiptItemResponseSchema]
    subtotal: Optional[int] = None
    tax: int
    service_charge: int
    discount: int
    total: Optional[int] = None
    category: Optional[str] = None
    confidence: float
    notes: Optional[str] = None


class ExtractionMeta(BaseModel):
    ai_model: str
    latency_ms: int = Field(ge=0)
    retry_count: int = Field(ge=0, le=1)
    escalated: bool = False
    fallback_used: Optional[str] = None
    image_hash: str


class ValidationWarning(BaseModel):
    code: str
    message: str
    field: Optional[str] = None
    item_index: Optional[int] = None
    expected: Optional[int] = None
    actual: Optional[int] = None
    difference: Optional[int] = None


class InternalExtractResponse(BaseModel):
    extraction: ReceiptExtraction
    meta: ExtractionMeta
    validation_warnings: list[ValidationWarning] = Field(default_factory=list)
