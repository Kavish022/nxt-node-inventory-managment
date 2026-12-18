import unittest
from decimal import Decimal

from app.core.security import create_access_token, decode_access_token, hash_password, verify_password
from app.main import create_app
from app.schemas.auth import UpdateProfileInput
from pydantic import ValidationError
from app.utils.identifiers import build_document_number, slugify
from app.utils.stock_math import apply_stock_delta, calculate_available_stock, money_line_total


class TestStockMath(unittest.TestCase):
    def test_available_stock(self):
        self.assertEqual(calculate_available_stock(100, 25), Decimal("75"))

    def test_apply_stock_delta_positive(self):
        self.assertEqual(apply_stock_delta(50, 20, False), Decimal("70"))

    def test_apply_stock_delta_rejects_negative_when_disallowed(self):
        with self.assertRaises(ValueError):
            apply_stock_delta(10, -15, False)

    def test_apply_stock_delta_allows_negative_when_enabled(self):
        self.assertEqual(apply_stock_delta(10, -15, True), Decimal("-5"))

    def test_money_line_total(self):
        result = money_line_total(10, 50, 10, 50)
        self.assertEqual(result["subtotal"], Decimal("450.00"))
        self.assertEqual(result["tax_amount"], Decimal("45.00"))
        self.assertEqual(result["line_total"], Decimal("495.00"))


class TestSecurityAndApp(unittest.TestCase):
    def test_password_hash_and_verify(self):
        hashed = hash_password("Admin@123456")
        self.assertTrue(verify_password("Admin@123456", hashed))
        self.assertFalse(verify_password("WrongPass", hashed))

    def test_jwt_round_trip(self):
        token = create_access_token(42, "admin@inventory.com")
        payload = decode_access_token(token)
        self.assertEqual(payload["id"], 42)
        self.assertEqual(payload["email"], "admin@inventory.com")

    def test_identifiers(self):
        self.assertEqual(slugify("Electronics & Gadgets!"), "electronics-gadgets")
        self.assertTrue(build_document_number("PO").startswith("PO-"))

    def test_fastapi_routes_registered(self):
        app = create_app()
        paths = set(app.openapi()["paths"].keys())
        self.assertIn("/api/v1/health", paths)
        self.assertIn("/api/v1/auth/login", paths)
        self.assertIn("/api/v1/users/me", paths)
        self.assertIn("/api/v1/products", paths)
        self.assertIn("/api/v1/inventory/adjust", paths)
        self.assertIn("/api/v1/purchase-orders", paths)
        self.assertIn("/api/v1/sales-orders", paths)
        self.assertIn("/api/v1/dashboard/overview", paths)
        self.assertIn("/api/v1/reports/stock-valuation", paths)

    def test_profile_phone_validation(self):
        valid = UpdateProfileInput(phone="+1 202 555 0199", jobTitle="Lead", department="Ops")
        self.assertIn("202", str(valid.phone))
        with self.assertRaises(ValidationError):
            UpdateProfileInput(phone="975398348983434344442")


if __name__ == "__main__":
    unittest.main()
