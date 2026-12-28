import calendar
import os
import re
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from zoneinfo import ZoneInfo

import psycopg
from flask import Flask, g, jsonify, request
from psycopg import sql
from psycopg.rows import dict_row
from werkzeug.exceptions import HTTPException

app = Flask(__name__)

ASSET_CATEGORIES = ("Laptop", "Desktop", "Mobile Phone", "Monitor",
                    "Networking Equipment", "Accessories", "Other")
SUB_CATEGORIES = ("Productivity Software", "Cloud Infrastructure", "Artificial Intelligence",
                  "Developer Tools", "Security", "Domain and Hosting", "Communication", "Other")
MONTHS = {"Monthly": 1, "Quarterly": 3, "Half-Yearly": 6, "Yearly": 12}
FIELDS = {
    "employees": ("employee_id", "employee_name", "email", "department", "employment_status"),
    "assets": ("asset_code", "asset_name", "asset_category", "brand", "model", "serial_number",
               "purchase_date", "purchase_price", "warranty_expiry_date", "asset_status", "notes"),
    "subscriptions": ("subscription_name", "service_provider", "subscription_category",
                      "subscription_cost", "billing_cycle", "subscription_start_date", "next_renewal_date",
                      "total_licenses", "used_licenses", "subscription_status", "auto_renewal", "notes"),
}
CHOICES = {
    "employment_status": ("Active", "Inactive"),
    "asset_category": ASSET_CATEGORIES,
    "asset_status": ("Available", "Assigned", "Under Maintenance", "Retired"),
    "subscription_category": SUB_CATEGORIES,
    "billing_cycle": MONTHS,
    "subscription_status": ("Active", "Expired", "Cancelled"),
}
LIMITS = {"employee_id": 32, "asset_code": 32, "department": 80, "brand": 80,
          "model": 80, "serial_number": 80, "email": 254, "notes": 2000}
DEFAULTS = {"employment_status": "Active", "asset_status": "Available", "notes": "",
            "subscription_status": "Active", "auto_renewal": False, "used_licenses": 0}


class Problem(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


@app.errorhandler(Problem)
def invalid(error):
    return jsonify(error=str(error)), error.status


@app.errorhandler(HTTPException)
def http_error(error):
    return jsonify(error=error.description), error.code


@app.errorhandler(psycopg.errors.UniqueViolation)
def duplicate(error):
    field = {"employees_email_key": "Email", "employees_employee_id_key": "Employee ID",
             "assets_asset_code_key": "Asset ID"}.get(error.diag.constraint_name, "Value")
    return jsonify(error=f"{field} already exists."), 409


@app.errorhandler(psycopg.Error)
def storage_error(error):
    app.logger.error("Database error: %s", type(error).__name__)
    return jsonify(error="The database could not complete the request."), 503


def db():
    if "db" not in g:
        g.db = psycopg.connect(os.environ["DATABASE_URL"], row_factory=dict_row)
    return g.db


@app.teardown_appcontext
def close_db(_error):
    connection = g.pop("db", None)
    if connection is not None:
        connection.close()


def body(fields):
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or not data:
        raise Problem("Send a non-empty JSON object.")
    unknown = data.keys() - set(fields)
    if unknown:
        raise Problem(f"Unknown field: {sorted(unknown)[0]}.")
    return data


def clean(field, value):
    label = field.replace("_", " ").capitalize()
    if field in CHOICES:
        if not isinstance(value, str) or value not in CHOICES[field]:
            raise Problem(f"Choose a valid {label.lower()}.")
    elif field in ("purchase_price", "subscription_cost"):
        try:
            value = Decimal(str(value))
            if not value.is_finite() or not 0 < value < 10_000_000_000 or value != value.quantize(Decimal(".01")):
                raise InvalidOperation
        except (InvalidOperation, ValueError):
            raise Problem(f"{label} must be positive and use at most two decimal places.") from None
    elif field.endswith("_date"):
        try:
            if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
                raise ValueError
            value = date.fromisoformat(value)
        except ValueError:
            raise Problem(f"{label} must be a valid date.") from None
    elif field in ("total_licenses", "used_licenses"):
        if type(value) is not int or not (int(field == "total_licenses") <= value <= 2_147_483_647):
            raise Problem(f"Enter a valid whole number for {label.lower()}.")
    elif field == "auto_renewal":
        if type(value) is not bool:
            raise Problem("Auto renewal must be true or false.")
    else:
        if not isinstance(value, str):
            raise Problem(f"{label} is required.")
        value = value.strip()
        if (not value and field != "notes") or len(value) > LIMITS.get(field, 120):
            raise Problem(f"Enter a valid {label.lower()}.")
        if field == "email":
            value = value.lower()
            if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", value):
                raise Problem("Enter a valid email address.")
    return value


def validate(table, data):
    values = {}
    for field in FIELDS[table]:
        if field in data:
            values[field] = clean(field, data[field])
        elif field in DEFAULTS:
            values[field] = DEFAULTS[field]
        else:
            raise Problem(f"{field.replace('_', ' ').capitalize()} is required.")
    if table == "assets" and values["warranty_expiry_date"] < values["purchase_date"]:
        raise Problem("Warranty expiry cannot be before purchase.")
    if table == "subscriptions":
        if values["used_licenses"] > values["total_licenses"]:
            raise Problem("Used licenses cannot exceed purchased licenses.")
        if values["next_renewal_date"] < values["subscription_start_date"]:
            raise Problem("Renewal cannot be before the subscription start date.")
    return values


def encode(value):
    if isinstance(value, dict):
        return {k: encode(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [encode(v) for v in value]
    if isinstance(value, (date, datetime)):
        return value.isoformat()
    if isinstance(value, Decimal):
        return str(value.quantize(Decimal(".01"), rounding=ROUND_HALF_UP))
    return value


def result(data, status=200):
    return jsonify(data=encode(data)), status


def one(table, item_id, lock=False):
    if item_id < 1 or item_id > 2_147_483_647:
        raise Problem("Record not found.", 404)
    query = sql.SQL("SELECT * FROM {} WHERE id = %s").format(sql.Identifier(table))
    if lock:
        query += sql.SQL(" FOR UPDATE")
    row = db().execute(query, (item_id,)).fetchone()
    if row is None:
        raise Problem("Record not found.", 404)
    return row


def write(table, values, item_id=None):
    cols = list(values)
    name = sql.Identifier(table)
    if item_id is None:
        query = sql.SQL("INSERT INTO {} ({}) VALUES ({}) RETURNING *").format(
            name, sql.SQL(", ").join(map(sql.Identifier, cols)),
            sql.SQL(", ").join(sql.Placeholder() for _ in cols))
        params = list(values.values())
    else:
        query = sql.SQL("UPDATE {} SET {}, updated_at = now() WHERE id = %s RETURNING *").format(
            name, sql.SQL(", ").join(sql.SQL("{} = %s").format(sql.Identifier(k)) for k in cols))
        params = [*values.values(), item_id]
    return db().execute(query, params).fetchone()


def active_employee(item_id):
    if type(item_id) is not int:
        raise Problem("Choose an active employee.")
    if one("employees", item_id, lock=True)["employment_status"] != "Active":
        raise Problem("This employee is inactive.", 409)


def subscription_totals(row):
    months = MONTHS[row["billing_cycle"]]
    costs = row["subscription_cost"]
    unused = row["total_licenses"] - row["used_licenses"]
    monthly = costs / months
    return dict(monthly_equivalent=monthly, annual_equivalent=costs * (12 // months),
                unused_licenses=unused, license_utilization=Decimal(100 * row["used_licenses"]) / row["total_licenses"],
                unused_monthly_cost=monthly * unused / row["total_licenses"],
                low_utilization=2 * row["used_licenses"] < row["total_licenses"])


def related(table, row):
    if table == "employees":
        row["assets"] = db().execute(
            "SELECT id, asset_code, asset_name FROM assets WHERE assigned_employee_id=%s ORDER BY asset_code",
            (row["id"],)).fetchall()
    elif table == "assets":
        employee = row["assigned_employee_id"]
        row["assigned_employee_name"] = one("employees", employee)["employee_name"] if employee else None
    elif table == "subscriptions":
        row.update(subscription_totals(row))
    return row


FILTERS = {
    "employees": {"department": "department", "status": "employment_status"},
    "assets": {"category": "asset_category", "status": "asset_status", "employee": "assigned_employee_id"},
    "subscriptions": {"category": "subscription_category", "status": "subscription_status",
                      "billing_cycle": "billing_cycle"},
}
SORTS = {"employees": ("employee_name",), "assets": ("purchase_price", "purchase_date", "asset_name"),
         "subscriptions": ("next_renewal_date", "subscription_cost", "subscription_name")}
SEARCH = {"employees": ("employee_name", "employee_id", "email"),
          "assets": ("asset_name", "asset_code", "serial_number"),
          "subscriptions": ("subscription_name", "service_provider")}


@app.route("/<any(employees,assets,subscriptions):table>", methods=["GET", "POST"])
def collection(table):
    if request.method == "POST":
        extra = ("assigned_employee_id",) if table == "assets" else ()
        data = body((*FIELDS[table], *extra))
        values = validate(table, data)
        with db().transaction():
            if table == "assets":
                employee = data.get("assigned_employee_id")
                if values["asset_status"] != "Available":
                    raise Problem("Register the asset as available before changing its status.")
                if employee is not None:
                    active_employee(employee)
                    values.update(assigned_employee_id=employee, asset_status="Assigned")
            return result(related(table, write(table, values)), 201)

    params, clauses = [], []
    for key, column in FILTERS[table].items():
        val = request.args.get(key, "").strip()
        if not val:
            continue
        if key == "employee" and val == "unassigned":
            clauses.append(sql.SQL("r.assigned_employee_id IS NULL"))
            continue
        if key == "employee" and (not val.isdecimal() or not 1 <= int(val) <= 2_147_483_647):
            raise Problem("Choose a valid employee filter.")
        clauses.append(sql.SQL("r.{} = %s").format(sql.Identifier(column)))
        params.append(int(val) if key == "employee" else val)

    search = request.args.get("search", "").strip()
    if search:
        clauses.append(sql.SQL("(") + sql.SQL(" OR ").join(
            sql.SQL("strpos(lower(r.{}), lower(%s)) > 0").format(sql.Identifier(k))
            for k in SEARCH[table]) + sql.SQL(")"))
        params.extend([search] * len(SEARCH[table]))

    order = request.args.get("sort", SORTS[table][0])
    direction = request.args.get("order", "asc").lower()
    if order not in SORTS[table] or direction not in ("asc", "desc"):
        raise Problem("Choose a valid sort.")
    query = sql.SQL("SELECT r.* FROM {} r").format(sql.Identifier(table))
    if table == "assets":
        query = sql.SQL("SELECT r.*, e.employee_name AS assigned_employee_name FROM assets r "
                        "LEFT JOIN employees e ON e.id = r.assigned_employee_id")
    if clauses:
        query += sql.SQL(" WHERE ") + sql.SQL(" AND ").join(clauses)
    query += sql.SQL(" ORDER BY r.{} {}, r.id").format(sql.Identifier(order), sql.SQL(direction))
    rows = db().execute(query, params).fetchall()
    if table == "subscriptions":
        for row in rows:
            row.update(subscription_totals(row))
    return result(rows)


@app.route("/<any(employees,assets,subscriptions):table>/<int:item_id>", methods=["GET", "PATCH"])
def record(table, item_id):
    if request.method == "GET":
        return result(related(table, one(table, item_id)))
    changes = body(FIELDS[table])
    with db().transaction():
        original = one(table, item_id, lock=True)
        # Stored dates and money are returned by PostgreSQL as native Python values.
        fields = {k: original[k].isoformat() if isinstance(original[k], date) else original[k]
                  for k in FIELDS[table]}
        values = validate(table, {**fields, **changes})
        if table == "employees" and values["employment_status"] == "Inactive":
            if db().execute("SELECT 1 FROM assets WHERE assigned_employee_id = %s LIMIT 1",
                            (item_id,)).fetchone():
                raise Problem("Unassign this employee's assets before making them inactive.", 409)
        if table == "assets":
            if (values["asset_status"] == "Assigned") != (original["assigned_employee_id"] is not None):
                raise Problem("Use Assign or Unassign to change who holds the asset.", 409)
        return result(related(table, write(table, values, item_id)))


@app.post("/assets/<int:item_id>/assign")
def assign(item_id):
    employee = body(("employee_id",)).get("employee_id")
    with db().transaction():
        asset = one("assets", item_id, lock=True)
        if asset["asset_status"] != "Available":
            raise Problem("Only assets that are available can be assigned.", 409)
        active_employee(employee)
        return result(related("assets", write("assets", {
            "assigned_employee_id": employee, "asset_status": "Assigned"}, item_id)))


@app.post("/assets/<int:item_id>/unassign")
def unassign(item_id):
    with db().transaction():
        if one("assets", item_id, lock=True)["asset_status"] != "Assigned":
            raise Problem("This asset is not assigned.", 409)
        return result(related("assets", write("assets", {
            "assigned_employee_id": None, "asset_status": "Available"}, item_id)))


def add_months(day, months):
    year, month = divmod(day.year * 12 + day.month - 1 + months, 12)
    return date(year, month + 1, min(day.day, calendar.monthrange(year, month + 1)[1]))


@app.post("/subscriptions/<int:item_id>/renew")
def renew(item_id):
    with db().transaction():
        row = one("subscriptions", item_id, lock=True)
        if row["subscription_status"] != "Active":
            raise Problem("Only active subscriptions can be renewed.", 409)
        try:
            next_date = add_months(row["next_renewal_date"], MONTHS[row["billing_cycle"]])
        except ValueError:
            raise Problem("The next renewal date is outside the supported range.") from None
        return result(related("subscriptions", write("subscriptions", {"next_renewal_date": next_date}, item_id)))


@app.get("/dashboard/<any(summary,expenses,'upcoming-renewals'):section>")
def dashboard(section):
    today = datetime.now(ZoneInfo("Asia/Kolkata")).date()
    end = today + timedelta(days=30)
    # Obtain both tables from one consistent snapshot.
    with db().transaction():
        db().execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
        assets = db().execute("SELECT * FROM assets ORDER BY warranty_expiry_date,id").fetchall()
        subs = db().execute("SELECT * FROM subscriptions WHERE subscription_status='Active' "
                            "ORDER BY next_renewal_date,id").fetchall()
    renewals = [s for s in subs if today <= s["next_renewal_date"] <= end]
    warranties = [a for a in assets if a["asset_status"] != "Retired"
                  and today <= a["warranty_expiry_date"] <= end]
    if section == "upcoming-renewals":
        return result(dict(renewals=renewals, warranties=warranties))
    categories = defaultdict(Decimal)
    monthly = annual = unused_cost = Decimal(0)
    unused_licenses = 0
    for s in subs:
        totals = subscription_totals(s)
        monthly += totals["monthly_equivalent"]
        annual += totals["annual_equivalent"]
        unused_cost += totals["unused_monthly_cost"]
        unused_licenses += totals["unused_licenses"]
        categories[s["subscription_category"]] += totals["monthly_equivalent"]
    if section == "expenses":
        return result(dict(monthly=monthly, annual=annual, unused_monthly_cost=unused_cost,
                           by_category=dict(sorted(categories.items())),
                           assets_by_category=dict(Counter(a["asset_category"] for a in assets))))
    status = Counter(a["asset_status"] for a in assets)
    return result(dict(total_assets=len(assets), assigned_assets=status["Assigned"],
                       available_assets=status["Available"], maintenance_assets=status["Under Maintenance"],
                       purchase_value=sum((a["purchase_price"] for a in assets), Decimal(0)),
                       active_subscriptions=len(subs), monthly_expense=monthly, annual_expense=annual,
                       renewals=len(renewals), warranty_expiries=len(warranties),
                       unused_licenses=unused_licenses, unused_monthly_cost=unused_cost))
