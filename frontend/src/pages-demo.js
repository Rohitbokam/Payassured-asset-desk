// Sample data for GitHub Pages only. It starts fresh on every reload.
const day = (offset = 0) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10)
const employees = [
  { id: 1, employee_id: 'E101', employee_name: 'Asha Rao', email: 'asha@example.test', department: 'Engineering', employment_status: 'Active' },
  { id: 2, employee_id: 'E102', employee_name: 'Jay Shah', email: 'jay@example.test', department: 'Finance', employment_status: 'Active' },
  { id: 3, employee_id: 'E103', employee_name: 'Mira Das', email: 'mira@example.test', department: 'Design', employment_status: 'Active' },
]
const assets = [
  ['Laptop', 'Developer laptop', 'Lenovo', 'ThinkPad', 79500, 9, 'Assigned', 1],
  ['Monitor', 'Design monitor', 'Dell', 'UltraSharp', 32000, 22, 'Available', null],
  ['Mobile Phone', 'Test phone', 'Samsung', 'Galaxy', 28500, 95, 'Under Maintenance', null],
  ['Laptop', 'Finance laptop', 'HP', 'ProBook', 64000, 140, 'Assigned', 2],
].map(([asset_category, asset_name, brand, model, purchase_price, days, asset_status, assigned_employee_id], i) => ({
  id: i + 1, asset_code: 'IT-10' + (i + 1), serial_number: 'DEMO-' + (i + 1), asset_category, asset_name, brand, model,
  purchase_price, purchase_date: day(-250), warranty_expiry_date: day(days), asset_status, assigned_employee_id, notes: '',
}))
const subscriptions = [
  ['Team workspace', 'Demo Office', 'Productivity Software', 12000, 'Yearly', 8, 7, 13],
  ['Design workspace', 'Demo Design', 'Developer Tools', 6000, 'Quarterly', 10, 4, 25],
  ['Cloud sandbox', 'Demo Cloud', 'Cloud Infrastructure', 4200, 'Monthly', 4, 3, 8],
].map(([subscription_name, service_provider, subscription_category, subscription_cost, billing_cycle, total_licenses, used_licenses, days], i) => ({
  id: i + 1, subscription_name, service_provider, subscription_category, subscription_cost, billing_cycle, total_licenses, used_licenses,
  subscription_start_date: day(-180), next_renewal_date: day(days), subscription_status: 'Active', auto_renewal: false, notes: '',
}))
const months = { Monthly: 1, Quarterly: 3, 'Half-Yearly': 6, Yearly: 12 }
const groups = { employees, assets, subscriptions }
const sum = (rows, key) => rows.reduce((total, row) => total + Number(row[key]), 0)
const count = (rows, key, value) => rows.filter(row => row[key] === value).length
const inMonth = date => date >= day() && date <= day(30)
const assetView = row => ({ ...row, assigned_employee_name: employees.find(e => e.id === row.assigned_employee_id)?.employee_name })
function subView(row) {
  const monthly = row.subscription_cost / months[row.billing_cycle]
  const ratio = row.used_licenses / row.total_licenses
  const unused = row.total_licenses - row.used_licenses
  return { ...row, monthly_equivalent: monthly, annual_equivalent: monthly * 12,
    license_utilization: ratio * 100, low_utilization: ratio < 0.5, unused_licenses: unused, unused_monthly_cost: monthly * (1 - ratio) }
}
function byCategory(rows, category, value) {
  return rows.reduce((totals, row) => {
    const name = row[category]
    totals[name] = (totals[name] || 0) + (value ? row[value] : 1)
    return totals
  }, {})
}
function dashboard(section) {
  const active = subscriptions.filter(row => row.subscription_status === 'Active').map(subView)
  const renewals = active.filter(row => inMonth(row.next_renewal_date)).sort((a, b) => a.next_renewal_date.localeCompare(b.next_renewal_date))
  const warranties = assets.filter(row => row.asset_status !== 'Retired' && inMonth(row.warranty_expiry_date)).sort((a, b) => a.warranty_expiry_date.localeCompare(b.warranty_expiry_date))
  if (section === 'upcoming-renewals') return { renewals, warranties }
  if (section === 'expenses') return { by_category: byCategory(active, 'subscription_category', 'monthly_equivalent'), assets_by_category: byCategory(assets, 'asset_category') }
  return { total_assets: assets.length, assigned_assets: count(assets, 'asset_status', 'Assigned'), available_assets: count(assets, 'asset_status', 'Available'),
    maintenance_assets: count(assets, 'asset_status', 'Under Maintenance'), purchase_value: sum(assets, 'purchase_price'), active_subscriptions: active.length,
    monthly_expense: sum(active, 'monthly_equivalent'), annual_expense: sum(active, 'annual_equivalent'), renewals: renewals.length, warranty_expiries: warranties.length,
    unused_licenses: sum(active, 'unused_licenses'), unused_monthly_cost: sum(active, 'unused_monthly_cost') }
}
function list(kind, query) {
  const search = (query.get('search') || '').toLowerCase()
  const rows = groups[kind].filter(row => Array.from(query).every(([key, val]) => {
    if (!val || key === 'sort' || key === 'order') return true
    if (key === 'search') return [row.asset_code, row.asset_name, row.serial_number, row.subscription_name, row.service_provider, row.employee_name, row.employee_id, row.email].join(' ').toLowerCase().includes(search)
    if (key === 'employee') return val === 'unassigned' ? !row.assigned_employee_id : row.assigned_employee_id === Number(val)
    const prefix = { employees: 'employment', assets: 'asset', subscriptions: 'subscription' }[kind]
    const field = key === 'status' || key === 'category' ? prefix + '_' + key : key
    return String(row[field]) === val
  }))
  const sort = query.get('sort')
  if (sort) rows.sort((a, b) => {
    const order = sort.endsWith('price') || sort.endsWith('cost') ? Number(a[sort]) - Number(b[sort]) : String(a[sort]).localeCompare(String(b[sort]))
    return query.get('order') === 'desc' ? -order : order
  })
  return rows.map(kind === 'assets' ? assetView : kind === 'subscriptions' ? subView : x => x)
}
function checkEmployee(id) {
  if (!employees.some(e => e.id === id && e.employment_status === 'Active')) throw new Error('Choose an active employee.')
}
function renew(row) {
  if (row.subscription_status !== 'Active') throw new Error('Only active subscriptions can be renewed.')
  const [year, month, date] = row.next_renewal_date.split('-').map(Number)
  const next = new Date(Date.UTC(year, month - 1 + months[row.billing_cycle], 1))
  const last = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate()
  next.setUTCDate(Math.min(date, last))
  row.next_renewal_date = next.toISOString().slice(0, 10)
}
export async function demoApi(path, method = 'GET', data) {
  const url = new URL(path, 'https://demo.invalid')
  const [, kind, id, action] = url.pathname.split('/')
  if (kind === 'dashboard') return dashboard(id)
  const records = groups[kind]
  const row = records.find(item => item.id === Number(id))
  if (id && !row) throw new Error('Record not found.')
  if (method === 'GET') {
    if (!row) return list(kind, url.searchParams)
    if (kind === 'employees') return { ...row, assets: assets.filter(a => a.assigned_employee_id === row.id) }
    return kind === 'assets' ? assetView(row) : subView(row)
  }
  if (action === 'assign') {
    if (row.asset_status !== 'Available') throw new Error('Only available assets can be assigned.')
    checkEmployee(data.employee_id)
    return Object.assign(row, { asset_status: 'Assigned', assigned_employee_id: data.employee_id })
  }
  if (action === 'unassign') {
    if (row.asset_status !== 'Assigned') throw new Error('This asset is not assigned.')
    return Object.assign(row, { asset_status: 'Available', assigned_employee_id: null })
  }
  if (action === 'renew') { renew(row); return subView(row) }
  const next = { ...row, ...data }
  const unique = kind === 'employees' ? ['employee_id', 'email'] : kind === 'assets' ? ['asset_code', 'serial_number'] : []
  if (unique.some(key => records.some(r => r !== row && String(r[key]).toLowerCase() === String(next[key]).toLowerCase()))) throw new Error('That ID, email or serial number is already in use.')
  if (kind === 'subscriptions' && (next.used_licenses > next.total_licenses || next.next_renewal_date < next.subscription_start_date)) throw new Error('Check the license counts and renewal date.')
  if (kind === 'assets' && next.warranty_expiry_date < next.purchase_date) throw new Error('Warranty expiry must follow the purchase date.')
  if (row && kind === 'assets' && (next.asset_status === 'Assigned') !== (row.assigned_employee_id != null)) {
    throw new Error('Use Assign or Unassign to change who holds the asset.')
  }
  if (row && kind === 'employees' && next.employment_status === 'Inactive' && assets.some(a => a.assigned_employee_id === row.id)) {
    throw new Error("Unassign this employee's assets before making them inactive.")
  }
  if (row) return Object.assign(row, next)
  if (kind === 'assets') {
    if (next.assigned_employee_id) checkEmployee(next.assigned_employee_id)
    next.asset_status = next.assigned_employee_id ? 'Assigned' : 'Available'
  }
  next.id = Math.max(0, ...records.map(r => r.id)) + 1
  records.push(next)
  return next
}
