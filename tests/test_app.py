import os
from datetime import date
from decimal import Decimal
from pathlib import Path
import unittest

import psycopg

from backend.app import app, add_months, subscription_totals


class Calculations(unittest.TestCase):
    def test_calendar_months(self):
        self.assertEqual(add_months(date(2028, 1, 31), 1), date(2028, 2, 29))
        self.assertEqual(add_months(date(2028, 2, 29), 12), date(2029, 2, 28))

    def test_cost_and_licenses(self):
        row = dict(subscription_cost=Decimal(30000), billing_cycle="Quarterly",
                   used_licenses=2, total_licenses=5)
        totals = subscription_totals(row)
        self.assertEqual(totals["monthly_equivalent"], Decimal(10000))
        self.assertEqual(totals["annual_equivalent"], Decimal(120000))
        self.assertEqual(totals["unused_monthly_cost"], Decimal(6000))
        self.assertEqual(totals["license_utilization"], Decimal(40))
        self.assertTrue(totals["low_utilization"])


@unittest.skipUnless(os.getenv("TEST_DATABASE_URL"), "TEST_DATABASE_URL not configured")
class ApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.url = os.environ["TEST_DATABASE_URL"]
        if psycopg.conninfo.conninfo_to_dict(cls.url).get("dbname") != "assetdesk_test":
            raise RuntimeError("Use a dedicated database named assetdesk_test.")
        cls.original_url = os.getenv("DATABASE_URL")
        os.environ["DATABASE_URL"] = cls.url
        cls.client = app.test_client()

    @classmethod
    def tearDownClass(cls):
        if cls.original_url is None:
            os.environ.pop("DATABASE_URL", None)
        else:
            os.environ["DATABASE_URL"] = cls.original_url

    def setUp(self):
        root = Path(__file__).resolve().parents[1]
        with psycopg.connect(self.url, autocommit=True) as conn:
            conn.execute((root / "db/schema.sql").read_text())
            conn.execute("TRUNCATE assets, employees, subscriptions RESTART IDENTITY")
            conn.execute((root / "db/seed.sql").read_text())

    def test_employee_duplicate_and_filter(self):
        row = dict(employee_id="E106", employee_name="Dev Singh", email="DEV@example.test", department="Engineering")
        self.assertEqual(self.client.post("/employees", json=row).status_code, 201)
        row["employee_id"] = "E107"
        self.assertEqual(self.client.post("/employees", json=row).status_code, 409)
        people = self.client.get("/employees?department=Engineering").json["data"]
        self.assertEqual(len(people), 3)
        self.assertEqual(self.client.get("/employees/9999").status_code, 404)

    def test_asset_assignment(self):
        asset = self.client.get("/assets?search=IT-102").json["data"][0]
        employee = self.client.get("/employees?search=E101").json["data"][0]
        inactive = self.client.get("/employees?search=E104").json["data"][0]
        path = f"/assets/{asset['id']}"
        self.assertEqual(self.client.post(path + "/assign", json={"employee_id": inactive["id"]}).status_code, 409)
        assigned = self.client.post(path + "/assign", json={"employee_id": employee["id"]})
        self.assertEqual(assigned.json["data"]["asset_status"], "Assigned")
        self.assertEqual(self.client.post(path + "/assign", json={"employee_id": employee["id"]}).status_code, 409)
        self.assertEqual(self.client.post(path + "/unassign").json["data"]["asset_status"], "Available")
        self.assertEqual(self.client.patch(path, json={"purchase_price": 0}).status_code, 400)
        self.assertEqual(self.client.patch(path, json={"asset_status": "Under Maintenance"}).status_code, 200)
        self.assertEqual(self.client.post(path + "/assign", json={"employee_id": employee["id"]}).status_code, 409)

    def test_employee_offboarding_requires_asset_release(self):
        employee = self.client.get("/employees?search=E101").json["data"][0]
        path = f"/employees/{employee['id']}"
        assigned = self.client.get(path).json["data"]["assets"]
        self.assertTrue(assigned)
        self.assertEqual(self.client.patch(path, json={"employment_status": "Inactive"}).status_code, 409)
        self.assertEqual(self.client.get(path).json["data"]["employment_status"], "Active")
        for asset in assigned:
            self.assertEqual(self.client.post(f"/assets/{asset['id']}/unassign").status_code, 200)
        self.assertEqual(self.client.patch(path, json={"employment_status": "Inactive"}).status_code, 200)
        self.assertEqual(self.client.post(f"/assets/{assigned[0]['id']}/assign",
                                         json={"employee_id": employee["id"]}).status_code, 409)

    def test_renewal_and_dashboard(self):
        totals = self.client.get("/dashboard/summary").json["data"]
        self.assertEqual(totals["total_assets"], 10)
        self.assertEqual(totals["monthly_expense"], "27725.00")
        self.assertEqual(totals["active_subscriptions"], 6)
        self.assertEqual(len(self.client.get("/dashboard/upcoming-renewals").json["data"]["renewals"]), 4)
        sub = self.client.get("/subscriptions?search=GitHub").json["data"][0]
        path = f"/subscriptions/{sub['id']}"
        self.assertEqual(self.client.patch(path, json={"used_licenses": 16}).status_code, 400)
        updated = self.client.post(path + "/renew").json["data"]
        self.assertEqual(updated["next_renewal_date"], add_months(date.fromisoformat(sub["next_renewal_date"]), 12).isoformat())


if __name__ == "__main__":
    unittest.main()
