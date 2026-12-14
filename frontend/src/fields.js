export const assetCategories = ['Laptop', 'Desktop', 'Mobile Phone', 'Monitor', 'Networking Equipment', 'Accessories', 'Other']
export const assetStatuses = ['Available', 'Assigned', 'Under Maintenance', 'Retired']
export const subCategories = ['Productivity Software', 'Cloud Infrastructure', 'Artificial Intelligence', 'Developer Tools', 'Security', 'Domain and Hosting', 'Communication', 'Other']
export const cycles = ['Monthly', 'Quarterly', 'Half-Yearly', 'Yearly']
export const fields = {
  employees: [
    ['employee_id', 'Employee ID'], ['employee_name', 'Name'], ['email', 'Email', 'email'],
    ['department', 'Department'], ['employment_status', 'Status', ['Active', 'Inactive']],
  ],
  assets: [
    ['asset_code', 'Asset ID'], ['asset_name', 'Asset name'], ['asset_category', 'Category', assetCategories],
    ['brand', 'Brand'], ['model', 'Model'], ['serial_number', 'Serial number'],
    ['purchase_date', 'Purchase date', 'date'], ['purchase_price', 'Purchase price (INR)', 'money'],
    ['warranty_expiry_date', 'Warranty expires', 'date'], ['notes', 'Notes', 'textarea'],
  ],
  subscriptions: [
    ['subscription_name', 'Subscription name'], ['service_provider', 'Service provider'],
    ['subscription_category', 'Category', subCategories], ['subscription_cost', 'Cost per cycle (INR)', 'money'],
    ['billing_cycle', 'Billing cycle', cycles], ['subscription_start_date', 'Start date', 'date'],
    ['next_renewal_date', 'Next renewal date', 'date'], ['total_licenses', 'Purchased licenses', 'positive'],
    ['used_licenses', 'Used licenses', 'count'], ['subscription_status', 'Status', ['Active', 'Expired', 'Cancelled']],
    ['auto_renewal', 'Auto-renewal enabled', 'boolean'], ['notes', 'Notes', 'textarea'],
  ],
}
