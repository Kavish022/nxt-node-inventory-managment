from decimal import Decimal, ROUND_HALF_UP


def to_decimal(value: Decimal | int | float | str) -> Decimal:
    if isinstance(value, Decimal):
        return value
    return Decimal(str(value))


def calculate_available_stock(
    quantity: Decimal | int | float | str,
    reserved_quantity: Decimal | int | float | str,
) -> Decimal:
    return to_decimal(quantity) - to_decimal(reserved_quantity)


def apply_stock_delta(
    current_quantity: Decimal | int | float | str,
    delta: Decimal | int | float | str,
    allow_negative_stock: bool,
) -> Decimal:
    next_quantity = to_decimal(current_quantity) + to_decimal(delta)
    if not allow_negative_stock and next_quantity < Decimal("0"):
        raise ValueError("INSUFFICIENT_STOCK")
    return next_quantity


def money_line_total(
    quantity: Decimal | int | float | str,
    unit_price: Decimal | int | float | str,
    tax_rate: Decimal | int | float | str,
    discount_amount: Decimal | int | float | str,
) -> dict[str, Decimal]:
    subtotal = (to_decimal(quantity) * to_decimal(unit_price)) - to_decimal(discount_amount)
    tax_amount = subtotal * to_decimal(tax_rate) / Decimal("100")
    line_total = subtotal + tax_amount
    return {
        "subtotal": subtotal.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP),
        "tax_amount": tax_amount.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP),
        "line_total": line_total.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP),
    }
