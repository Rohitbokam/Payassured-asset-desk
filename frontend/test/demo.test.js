import test from 'node:test'
import assert from 'node:assert/strict'
let run = 0
const freshApi = async () => (await import('../src/pages-demo.js?test=' + (++run))).demoApi

test('employee search accepts ID and email, case insensitively', async () => {
  const api = await freshApi()
  assert.equal((await api('/employees?search=e101'))[0].employee_name, 'Asha Rao')
  assert.equal((await api('/employees?search=JAY%40EXAMPLE.TEST'))[0].employee_id, 'E102')
})

test('assigned asset cannot be retired, then release and offboard employee', async () => {
  const api = await freshApi()
  await assert.rejects(api('/assets/1', 'PATCH', { asset_status: 'Retired' }), /Assign or Unassign/)
  await assert.rejects(api('/employees/1', 'PATCH', { employment_status: 'Inactive' }), /Unassign/)
  assert.equal((await api('/assets/1')).asset_status, 'Assigned')
  await api('/assets/1/unassign', 'POST')
  await assert.rejects(api('/assets/1/unassign', 'POST'), /not assigned/)
  await api('/employees/1', 'PATCH', { employment_status: 'Inactive' })
  await assert.rejects(api('/assets/1/assign', 'POST', { employee_id: 1 }), /active employee/)
  await api('/assets/1', 'PATCH', { asset_status: 'Retired' })
  assert.equal((await api('/assets/1')).assigned_employee_id, null)
})

test('asset assignment updates employee and dashboard views', async () => {
  const api = await freshApi()
  await api('/assets/2/assign', 'POST', { employee_id: 3 })
  assert.equal((await api('/employees/3')).assets[0].asset_code, 'IT-102')
  assert.equal((await api('/dashboard/summary')).assigned_assets, 3)
  await api('/assets/2/unassign', 'POST')
  assert.equal((await api('/employees/3')).assets.length, 0)
  assert.equal((await api('/dashboard/summary')).assigned_assets, 2)
})

test('license validation and calendar renewal', async () => {
  const api = await freshApi()
  await assert.rejects(api('/subscriptions/2', 'PATCH', { used_licenses: 11 }), /license counts/)
  await api('/subscriptions/2', 'PATCH', { next_renewal_date: '2099-01-31', billing_cycle: 'Monthly' })
  const sub = await api('/subscriptions/2/renew', 'POST')
  assert.equal(sub.next_renewal_date, '2099-02-28')
  assert.equal(sub.low_utilization, true)
  assert.equal(sub.unused_licenses, 6)
})
