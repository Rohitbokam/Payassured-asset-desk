BEGIN;
CREATE TABLE IF NOT EXISTS employees (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  employee_id varchar(32) UNIQUE NOT NULL,
  employee_name varchar(120) NOT NULL,
  email varchar(254) UNIQUE NOT NULL CHECK (email = lower(email)),
  department varchar(80) NOT NULL,
  employment_status text NOT NULL CHECK (employment_status IN ('Active','Inactive')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS assets (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  asset_code varchar(32) UNIQUE NOT NULL,
  asset_name varchar(120) NOT NULL,
  asset_category text NOT NULL CHECK (asset_category IN ('Laptop','Desktop','Mobile Phone','Monitor','Networking Equipment','Accessories','Other')),
  brand varchar(80) NOT NULL,
  model varchar(80) NOT NULL,
  serial_number varchar(80) NOT NULL,
  purchase_date date NOT NULL,
  purchase_price numeric(12,2) NOT NULL CHECK (purchase_price > 0),
  warranty_expiry_date date NOT NULL CHECK (warranty_expiry_date >= purchase_date),
  asset_status text NOT NULL DEFAULT 'Available' CHECK (asset_status IN ('Available','Assigned','Under Maintenance','Retired')),
  assigned_employee_id integer REFERENCES employees(id),
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((asset_status = 'Assigned') = (assigned_employee_id IS NOT NULL))
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  subscription_name varchar(120) NOT NULL,
  service_provider varchar(120) NOT NULL,
  subscription_category text NOT NULL CHECK (subscription_category IN ('Productivity Software','Cloud Infrastructure','Artificial Intelligence','Developer Tools','Security','Domain and Hosting','Communication','Other')),
  subscription_cost numeric(12,2) NOT NULL CHECK (subscription_cost > 0),
  billing_cycle text NOT NULL CHECK (billing_cycle IN ('Monthly','Quarterly','Half-Yearly','Yearly')),
  subscription_start_date date NOT NULL,
  next_renewal_date date NOT NULL CHECK (next_renewal_date >= subscription_start_date),
  total_licenses integer NOT NULL CHECK (total_licenses > 0),
  used_licenses integer NOT NULL CHECK (used_licenses BETWEEN 0 AND total_licenses),
  subscription_status text NOT NULL CHECK (subscription_status IN ('Active','Expired','Cancelled')),
  auto_renewal boolean NOT NULL DEFAULT false,
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS employees_department ON employees(department);
CREATE INDEX IF NOT EXISTS assets_category ON assets(asset_category);
CREATE INDEX IF NOT EXISTS assets_status ON assets(asset_status);
CREATE INDEX IF NOT EXISTS assets_employee ON assets(assigned_employee_id);
CREATE INDEX IF NOT EXISTS assets_warranty ON assets(warranty_expiry_date);
CREATE INDEX IF NOT EXISTS subscriptions_renewals ON subscriptions(subscription_status,next_renewal_date);
CREATE INDEX IF NOT EXISTS subscriptions_billing ON subscriptions(billing_cycle);
COMMIT;
