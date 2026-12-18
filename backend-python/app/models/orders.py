from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING
from sqlalchemy import DateTime, ForeignKey, Integer, Numeric, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base

if TYPE_CHECKING:
    from app.models.catalog import Product
    from app.models.inventory import Warehouse
    from app.models.partners import Customer, Supplier


class PurchaseOrder(Base):
    __tablename__ = "purchase_orders"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    orderNumber: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    supplierId: Mapped[int] = mapped_column(ForeignKey("suppliers.id", ondelete="RESTRICT"), nullable=False)
    warehouseId: Mapped[int] = mapped_column(ForeignKey("warehouses.id", ondelete="RESTRICT"), nullable=False)
    status: Mapped[str] = mapped_column(String(30), default="DRAFT", nullable=False)
    subtotal: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    taxAmount: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0"), nullable=False)
    discountAmount: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0"), nullable=False)
    total: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    createdById: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    approvedAt: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    cancelledAt: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    createdAt: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updatedAt: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())

    supplier: Mapped["Supplier"] = relationship(back_populates="purchaseOrders")
    warehouse: Mapped["Warehouse"] = relationship()
    items: Mapped[list["PurchaseOrderItem"]] = relationship(back_populates="purchaseOrder", cascade="all, delete-orphan")
    receipts: Mapped[list["GoodsReceipt"]] = relationship(back_populates="purchaseOrder")


class PurchaseOrderItem(Base):
    __tablename__ = "purchase_order_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    purchaseOrderId: Mapped[int] = mapped_column(ForeignKey("purchase_orders.id", ondelete="CASCADE"), nullable=False)
    productId: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="RESTRICT"), nullable=False)
    quantity: Mapped[Decimal] = mapped_column(Numeric(14, 4), nullable=False)
    receivedQty: Mapped[Decimal] = mapped_column(Numeric(14, 4), default=Decimal("0"), nullable=False)
    unitPrice: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    taxRate: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=Decimal("0"), nullable=False)
    discountAmount: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0"), nullable=False)
    lineTotal: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)

    purchaseOrder: Mapped["PurchaseOrder"] = relationship(back_populates="items")
    product: Mapped["Product"] = relationship()


class GoodsReceipt(Base):
    __tablename__ = "goods_receipts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    receiptNumber: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    purchaseOrderId: Mapped[int] = mapped_column(ForeignKey("purchase_orders.id", ondelete="RESTRICT"), nullable=False)
    warehouseId: Mapped[int] = mapped_column(ForeignKey("warehouses.id", ondelete="RESTRICT"), nullable=False)
    notes: Mapped[str | None] = mapped_column(String(500), nullable=True)
    createdById: Mapped[int | None] = mapped_column(Integer, nullable=True)
    createdAt: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    purchaseOrder: Mapped["PurchaseOrder"] = relationship(back_populates="receipts")
    items: Mapped[list["GoodsReceiptItem"]] = relationship(back_populates="goodsReceipt", cascade="all, delete-orphan")


class GoodsReceiptItem(Base):
    __tablename__ = "goods_receipt_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    goodsReceiptId: Mapped[int] = mapped_column(ForeignKey("goods_receipts.id", ondelete="CASCADE"), nullable=False)
    productId: Mapped[int] = mapped_column(Integer, nullable=False)
    quantity: Mapped[Decimal] = mapped_column(Numeric(14, 4), nullable=False)

    goodsReceipt: Mapped["GoodsReceipt"] = relationship(back_populates="items")


class SalesOrder(Base):
    __tablename__ = "sales_orders"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    orderNumber: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    customerId: Mapped[int] = mapped_column(ForeignKey("customers.id", ondelete="RESTRICT"), nullable=False)
    warehouseId: Mapped[int] = mapped_column(ForeignKey("warehouses.id", ondelete="RESTRICT"), nullable=False)
    status: Mapped[str] = mapped_column(String(30), default="DRAFT", nullable=False)
    subtotal: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    taxAmount: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0"), nullable=False)
    discountAmount: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0"), nullable=False)
    total: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    createdById: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    cancelledAt: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    createdAt: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())
    updatedAt: Mapped[datetime] = mapped_column(DateTime, server_default=func.now(), onupdate=func.now())

    customer: Mapped["Customer"] = relationship(back_populates="salesOrders")
    warehouse: Mapped["Warehouse"] = relationship()
    items: Mapped[list["SalesOrderItem"]] = relationship(back_populates="salesOrder", cascade="all, delete-orphan")
    fulfillments: Mapped[list["SalesFulfillment"]] = relationship(back_populates="salesOrder")
    returns: Mapped[list["SalesReturn"]] = relationship(back_populates="salesOrder")


class SalesOrderItem(Base):
    __tablename__ = "sales_order_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    salesOrderId: Mapped[int] = mapped_column(ForeignKey("sales_orders.id", ondelete="CASCADE"), nullable=False)
    productId: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="RESTRICT"), nullable=False)
    quantity: Mapped[Decimal] = mapped_column(Numeric(14, 4), nullable=False)
    fulfilledQty: Mapped[Decimal] = mapped_column(Numeric(14, 4), default=Decimal("0"), nullable=False)
    reservedQty: Mapped[Decimal] = mapped_column(Numeric(14, 4), default=Decimal("0"), nullable=False)
    unitPrice: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    taxRate: Mapped[Decimal] = mapped_column(Numeric(5, 2), default=Decimal("0"), nullable=False)
    discountAmount: Mapped[Decimal] = mapped_column(Numeric(12, 2), default=Decimal("0"), nullable=False)
    lineTotal: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)

    salesOrder: Mapped["SalesOrder"] = relationship(back_populates="items")
    product: Mapped["Product"] = relationship()


class SalesFulfillment(Base):
    __tablename__ = "sales_fulfillments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    fulfillmentNo: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    salesOrderId: Mapped[int] = mapped_column(ForeignKey("sales_orders.id", ondelete="RESTRICT"), nullable=False)
    warehouseId: Mapped[int] = mapped_column(ForeignKey("warehouses.id", ondelete="RESTRICT"), nullable=False)
    notes: Mapped[str | None] = mapped_column(String(500), nullable=True)
    createdById: Mapped[int | None] = mapped_column(Integer, nullable=True)
    createdAt: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    salesOrder: Mapped["SalesOrder"] = relationship(back_populates="fulfillments")
    items: Mapped[list["SalesFulfillmentItem"]] = relationship(back_populates="fulfillment", cascade="all, delete-orphan")


class SalesFulfillmentItem(Base):
    __tablename__ = "sales_fulfillment_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    fulfillmentId: Mapped[int] = mapped_column(ForeignKey("sales_fulfillments.id", ondelete="CASCADE"), nullable=False)
    productId: Mapped[int] = mapped_column(Integer, nullable=False)
    quantity: Mapped[Decimal] = mapped_column(Numeric(14, 4), nullable=False)

    fulfillment: Mapped["SalesFulfillment"] = relationship(back_populates="items")


class SalesReturn(Base):
    __tablename__ = "sales_returns"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    returnNumber: Mapped[str] = mapped_column(String(40), unique=True, nullable=False)
    salesOrderId: Mapped[int] = mapped_column(ForeignKey("sales_orders.id", ondelete="RESTRICT"), nullable=False)
    reason: Mapped[str | None] = mapped_column(String(500), nullable=True)
    createdById: Mapped[int | None] = mapped_column(Integer, nullable=True)
    createdAt: Mapped[datetime] = mapped_column(DateTime, server_default=func.now())

    salesOrder: Mapped["SalesOrder"] = relationship(back_populates="returns")
    items: Mapped[list["SalesReturnItem"]] = relationship(back_populates="salesReturn", cascade="all, delete-orphan")


class SalesReturnItem(Base):
    __tablename__ = "sales_return_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    salesReturnId: Mapped[int] = mapped_column(ForeignKey("sales_returns.id", ondelete="CASCADE"), nullable=False)
    productId: Mapped[int] = mapped_column(Integer, nullable=False)
    quantity: Mapped[Decimal] = mapped_column(Numeric(14, 4), nullable=False)

    salesReturn: Mapped["SalesReturn"] = relationship(back_populates="items")
