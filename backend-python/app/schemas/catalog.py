from pydantic import BaseModel, Field


class CategoryCreateInput(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    description: str | None = None
    parentId: int | None = None


class CategoryUpdateInput(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = None
    parentId: int | None = None


class ProductImageInput(BaseModel):
    url: str = Field(max_length=500)
    altText: str | None = Field(default=None, max_length=160)


class ProductCreateInput(BaseModel):
    sku: str = Field(min_length=1, max_length=64)
    barcode: str | None = Field(default=None, max_length=64)
    name: str = Field(min_length=1, max_length=180)
    description: str | None = None
    categoryId: int
    brand: str | None = Field(default=None, max_length=120)
    unitOfMeasure: str = Field(default="pcs", max_length=32)
    costPrice: float
    sellingPrice: float
    minStockLevel: float = 0
    maxStockLevel: float | None = None
    reorderQuantity: float = 0
    status: str = "ACTIVE"
    images: list[ProductImageInput] | None = None


class ProductUpdateInput(BaseModel):
    sku: str | None = Field(default=None, min_length=1, max_length=64)
    barcode: str | None = Field(default=None, max_length=64)
    name: str | None = Field(default=None, min_length=1, max_length=180)
    description: str | None = None
    categoryId: int | None = None
    brand: str | None = Field(default=None, max_length=120)
    unitOfMeasure: str | None = Field(default=None, max_length=32)
    costPrice: float | None = None
    sellingPrice: float | None = None
    minStockLevel: float | None = None
    maxStockLevel: float | None = None
    reorderQuantity: float | None = None
    status: str | None = None
    images: list[ProductImageInput] | None = None


class WarehouseCreateInput(BaseModel):
    code: str = Field(min_length=1, max_length=32)
    name: str = Field(min_length=1, max_length=160)
    address: str | None = None
    city: str | None = None
    country: str | None = None
    managerId: int | None = None
    status: str = "ACTIVE"


class WarehouseUpdateInput(BaseModel):
    code: str | None = None
    name: str | None = None
    address: str | None = None
    city: str | None = None
    country: str | None = None
    managerId: int | None = None
    status: str | None = None


class SupplierCreateInput(BaseModel):
    name: str = Field(min_length=1, max_length=180)
    email: str | None = None
    phone: str | None = None
    address: str | None = None
    city: str | None = None
    country: str | None = None
    taxId: str | None = None
    productIds: list[int] | None = None


class SupplierUpdateInput(BaseModel):
    name: str | None = None
    email: str | None = None
    phone: str | None = None
    address: str | None = None
    city: str | None = None
    country: str | None = None
    taxId: str | None = None
    status: str | None = None
    productIds: list[int] | None = None


class CustomerCreateInput(BaseModel):
    name: str = Field(min_length=1, max_length=180)
    email: str | None = None
    phone: str | None = None
    billingAddress: str | None = None
    shippingAddress: str | None = None
    city: str | None = None
    country: str | None = None


class CustomerUpdateInput(BaseModel):
    name: str | None = None
    email: str | None = None
    phone: str | None = None
    billingAddress: str | None = None
    shippingAddress: str | None = None
    city: str | None = None
    country: str | None = None
    status: str | None = None
