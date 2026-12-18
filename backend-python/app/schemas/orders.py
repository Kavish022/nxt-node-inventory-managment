from pydantic import BaseModel, Field


class StockAdjustInput(BaseModel):
    productId: int
    warehouseId: int
    quantity: float = Field(gt=0)
    type: str  # STOCK_IN, STOCK_OUT, ADJUSTMENT, OPENING, RECONCILIATION
    notes: str | None = None


class StockTransferInput(BaseModel):
    productId: int
    fromWarehouseId: int
    toWarehouseId: int
    quantity: float = Field(gt=0)
    notes: str | None = None


class InventorySettingsInput(BaseModel):
    allowNegativeStock: bool


class OrderItemInput(BaseModel):
    productId: int
    quantity: float = Field(gt=0)
    unitPrice: float = Field(ge=0)
    taxRate: float = 0
    discountAmount: float = 0


class PurchaseOrderCreateInput(BaseModel):
    supplierId: int
    warehouseId: int
    notes: str | None = None
    items: list[OrderItemInput]


class OrderQtyItemInput(BaseModel):
    productId: int
    quantity: float = Field(gt=0)


class PurchaseOrderReceiveInput(BaseModel):
    items: list[OrderQtyItemInput]
    notes: str | None = None


class SalesOrderCreateInput(BaseModel):
    customerId: int
    warehouseId: int
    notes: str | None = None
    items: list[OrderItemInput]


class SalesOrderFulfillInput(BaseModel):
    items: list[OrderQtyItemInput]
    notes: str | None = None


class SalesOrderReturnInput(BaseModel):
    items: list[OrderQtyItemInput]
    reason: str | None = None
