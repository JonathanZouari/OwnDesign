"""Pure cost/rounding logic for favorites (PRD section 11): no Supabase needed, runs anywhere."""

from decimal import Decimal

from app.routes.favorites import _line_cost, _money, _totals


def row(price, quantity, status="pending"):
    return {"product": {"price": price}, "quantity": quantity, "approval_status": status}


def test_line_cost_is_price_times_quantity():
    assert _line_cost(row(120, "20")) == Decimal("2400")
    assert _line_cost(row("3000.00", "1")) == Decimal("3000.00")


def test_prd_worked_example_11_3():
    # Sofa 3000 x1 (approved) + lamp 400 x2 (pending) + parquet 120/sqm x20 (approved).
    rows = [
        row("3000.00", "1", "approved"),
        row("400.00", "2", "pending"),
        row("120.00", "20", "approved"),
    ]
    totals = _totals(rows)
    assert totals == {"all_favorites": 6200.00, "approved": 5400.00}


def test_totals_round_to_two_decimals():
    # 33.333 x 3 = 99.999 -> rounds to 100.00
    totals = _totals([row("33.333", "3", "approved")])
    assert totals["all_favorites"] == 100.00
    assert totals["approved"] == 100.00


def test_totals_empty_list_is_zero():
    assert _totals([]) == {"all_favorites": 0.0, "approved": 0.0}


def test_pending_items_excluded_from_approved_total():
    rows = [row("500.00", "1", "pending"), row("250.00", "1", "approved")]
    assert _totals(rows) == {"all_favorites": 750.00, "approved": 250.00}


def test_money_rounds_half_up():
    assert _money(Decimal("10.005")) == 10.01
    assert _money(Decimal("10.004")) == 10.00
