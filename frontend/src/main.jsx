import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { fields, assetCategories, assetStatuses, subCategories, cycles } from './fields'
import './style.css'
import { demoApi } from './pages-demo.js'
import { currentRequest, visibleState } from './request-state.js'

const isDemo = import.meta.env.MODE === 'demo'

const money = value => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(Number(value))
const date = value => value ? new Date(value + 'T00:00:00+05:30').toLocaleDateString('en-IN', { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }) : '—'
const pct = value => Number(value).toLocaleString('en-IN', { maximumFractionDigits: 1 }) + '%'

async function api(path, method = 'GET', data) {
  if (isDemo) return demoApi(path, method, data)
  const response = await fetch('/api' + path, {
    method, headers: data ? { 'Content-Type': 'application/json' } : {},
    body: data ? JSON.stringify(data) : undefined,
  })
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(result.error || 'Could not reach the server. Please try again.')
  return result.data
}

function useData(paths, version = 0) {
  const key = currentRequest(paths, version)
  const [state, set] = useState({ loading: true })
  useEffect(() => {
    let current = true
    set({ key, loading: true })
    Promise.all(JSON.parse(key)[0].map(path => api(path))).then(
      data => { if (current) set({ key, data }) },
      error => { if (current) set({ key, error: error.message }) },
    )
    return () => { current = false }
  }, [key])
  // Effects run after rendering; do not render an old response with new inputs.
  return visibleState(state, key)
}

function Content({ state, children }) {
  if (state.loading) return <p className="panel muted" role="status">Loading…</p>
  if (state.error) return <p className="panel error" role="alert">{state.error}</p>
  return children(...state.data)
}

function Select({ label, items, value, onChange, empty = 'All' }) {
  return <label>{label}<select value={value || ''} onChange={e => onChange(e.target.value)}>
    <option value="">{empty}</option>
    {items.map(item => {
      const [key, name] = Array.isArray(item) ? item : [item, item]
      return <option key={key} value={key}>{name}</option>
    })}
  </select></label>
}

function Table({ headers, rows }) {
  if (!rows.length) return <p className="empty">No records to show.</p>
  return <div className="table-scroll"><table>
    <thead><tr>{headers.map(h => <th key={h}>{h}</th>)}</tr></thead>
    <tbody>{rows.map(([id, ...cells]) => <tr key={id}>{cells.map((cell, i) => <td key={i}>{cell}</td>)}</tr>)}</tbody>
  </table></div>
}

function Badge({ children, warn = false }) {
  return <span className={'badge' + (warn ? ' warn' : '')}>{children}</span>
}

function PageHead({ tag, title, children }) {
  return <div className="page-head"><div><p className="eyebrow">{tag}</p><h1>{title}</h1></div>{children}</div>
}

function Form({ definitions, record = {}, onSave, label = 'Save', children }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e) {
    e.preventDefault()
    const raw = new FormData(e.currentTarget)
    const values = Object.fromEntries(definitions.map(([key, , type]) => [
      key, ['count', 'positive'].includes(type) ? Number(raw.get(key))
        : type === 'boolean' ? raw.has(key) : raw.get(key),
    ]))
    setBusy(true)
    setError('')
    try { await onSave(values, raw) } catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  return <form className="form-grid" onSubmit={submit}>
    {definitions.map(([key, label, type = 'text']) => {
      const value = record[key]
      if (type === 'boolean') return <label className="check" key={key}><input type="checkbox" name={key} defaultChecked={value} />{label}</label>
      const number = ['money', 'count', 'positive'].includes(type)
      return <label key={key} className={type === 'textarea' ? 'wide' : ''}>{label}
        {Array.isArray(type) ? <select name={key} defaultValue={value ?? type[0]}>
          {type.map(val => <option key={val}>{val}</option>)}
        </select> : type === 'textarea' ? <textarea name={key} defaultValue={value ?? ''} maxLength={2000} />
          : <input required name={key} type={number ? 'number' : type} defaultValue={value ?? (type === 'count' ? 0 : '')}
            step={type === 'money' ? '.01' : undefined} min={number ? ({ money: '.01', count: 0, positive: 1 })[type] : undefined} />}
      </label>
    })}
    {children}
    {error && <p className="error wide" role="alert">{error}</p>}
    <div className="wide"><button disabled={busy}>{busy ? 'Saving…' : label}</button></div>
  </form>
}

const cards = [
  ['total_assets', 'Total IT assets'], ['assigned_assets', 'Assigned assets'],
  ['available_assets', 'Available assets'], ['maintenance_assets', 'Under maintenance'],
  ['purchase_value', 'Asset purchase value', true], ['active_subscriptions', 'Active subscriptions'],
  ['monthly_expense', 'Monthly subscription cost', true], ['annual_expense', 'Annual subscription cost', true],
  ['renewals', 'Renewing within 30 days'], ['warranty_expiries', 'Warranties expiring in 30 days'],
  ['unused_licenses', 'Unused licenses'], ['unused_monthly_cost', 'Monthly unused seat cost', true],
]

function Bars({ title, values, format = String }) {
  const pairs = Object.entries(values)
  const max = Math.max(1, ...pairs.map(([, value]) => Number(value)))
  return <section className="panel"><h2>{title}</h2>
    {!pairs.length && <p className="empty">No data to show.</p>}
    {pairs.map(([label, value]) => <div className="bar-row" key={label}>
      <div><span>{label}</span><strong>{format(value)}</strong></div>
      <progress value={Number(value)} max={max} aria-label={label} />
    </div>)}
  </section>
}

function Dashboard() {
  const state = useData(['/dashboard/summary', '/dashboard/expenses', '/dashboard/upcoming-renewals'])
  return <><PageHead tag="Overview" title="Technology dashboard" />
    <Content state={state}>{(summary, expenses, upcoming) => <>
      <div className="cards">{cards.map(([key, label, monetary]) => <div className="card" key={key}>
        <span>{label}</span><strong>{monetary ? money(summary[key]) : summary[key]}</strong>
      </div>)}</div>
      <p className="muted">Costs use INR and include active subscriptions only. Unused seat cost is an estimate, not guaranteed savings.</p>
      <div className="two"><Bars title="Monthly cost by category" values={expenses.by_category} format={money} />
        <Bars title="Assets by category" values={expenses.assets_by_category} /></div>
      <div className="two">
        <section className="panel"><h2>Upcoming renewals</h2><Table headers={['Subscription', 'Renewal date']} rows={upcoming.renewals.map(s => [
          s.id, <a href={'#/subscriptions/' + s.id}>{s.subscription_name}</a>, date(s.next_renewal_date),
        ])} /></section>
        <section className="panel"><h2>Expiring warranties</h2><Table headers={['Asset', 'Warranty expiry']} rows={upcoming.warranties.map(a => [
          a.id, <a href={'#/assets/' + a.id}>{a.asset_name}</a>, date(a.warranty_expiry_date),
        ])} /></section>
      </div>
    </>}</Content></>
}

function Employees() {
  const [department, setDepartment] = useState('')
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState(null)
  const [version, setVersion] = useState(0)
  const [notice, setNotice] = useState('')
  const state = useData(['/employees', '/employees?' + new URLSearchParams({ department, search })], version)
  const details = useData(selected ? ['/employees/' + selected] : [], version)
  async function save(data) {
    await api('/employees' + (selected ? '/' + selected : ''), selected ? 'PATCH' : 'POST', data)
    setNotice(selected ? 'Employee updated.' : 'Employee added.')
    setSelected(null)
    setVersion(v => v + 1)
  }
  return <><PageHead tag="People" title="Employees" />
    {notice && <p className="success" role="status">{notice}</p>}
    <section className="panel">
      <div className="filters"><label>Search employees<input type="search" value={search} placeholder="Name, ID or email" onChange={e => setSearch(e.target.value)} /></label></div>
      <Content state={state}>{(all, employees) => <>
      <div className="filters"><Select label="Department" items={[...new Set(all.map(e => e.department))].sort()} value={department} onChange={setDepartment} /></div>
      <Table headers={['ID', 'Name', 'Email', 'Department', 'Status', '']} rows={employees.map(e => [
        e.id, e.employee_id, e.employee_name, e.email, e.department, <Badge>{e.employment_status}</Badge>,
        <button className="secondary" onClick={() => { setNotice(''); setSelected(e.id) }}>View / edit</button>,
      ])} />
    </>}</Content></section>
    <section className="panel"><h2>{selected ? 'Employee details' : 'Add employee'}</h2>
      {selected ? <Content state={details}>{employee => <>
        <Form key={selected + ':' + version} definitions={fields.employees} record={employee} onSave={save} />
        <h3>Assigned assets</h3><Table headers={['Asset ID', 'Name']} rows={employee.assets.map(a => [
          a.id, a.asset_code, <a href={'#/assets/' + a.id}>{a.asset_name}</a>,
        ])} />
        <button className="secondary" onClick={() => setSelected(null)}>Back to add employee</button>
      </>}</Content> : <Form key={'new-' + version} definitions={fields.employees} onSave={save} label="Add employee" />}
    </section></>
}

function List({ module }) {
  const assets = module === 'assets'
  const [filter, set] = useState({})
  const query = new URLSearchParams(Object.entries(filter).filter(([, value]) => value))
  const change = key => value => set({ ...filter, [key]: value })
  const state = useData(['/' + module + '?' + query, ...(assets ? ['/employees'] : [])])
  const title = assets ? 'IT assets' : 'Subscriptions'
  return <><PageHead tag={assets ? 'Inventory' : 'Recurring expenses'} title={title}>
    <a className="button" href={'#/' + module + '/new'}>{assets ? 'Register asset' : 'Add subscription'}</a>
  </PageHead>
  <section className="panel">
    <div className="filters">
      <label>Search<input type="search" placeholder={assets ? 'Name, ID or serial' : 'Name or provider'} value={filter.search || ''} onChange={e => change('search')(e.target.value)} /></label>
      <Select label="Category" items={assets ? assetCategories : subCategories} value={filter.category} onChange={change('category')} />
      <Select label="Status" items={assets ? assetStatuses : ['Active', 'Expired', 'Cancelled']} value={filter.status} onChange={change('status')} />
      {assets ? <Content state={state}>{(_rows, employees) => <Select label="Assigned to" items={[
        ['unassigned', 'Unassigned'], ...employees.map(e => [e.id, e.employee_name]),
      ]} value={filter.employee} onChange={change('employee')} />}</Content>
        : <Select label="Billing cycle" items={cycles} value={filter.billing_cycle} onChange={change('billing_cycle')} />}
      <Select label="Sort by" empty="Default" items={assets ? [['purchase_date', 'Purchase date'], ['purchase_price', 'Purchase price']]
        : [['next_renewal_date', 'Renewal date'], ['subscription_cost', 'Cost per cycle']]} value={filter.sort} onChange={change('sort')} />
      <Select label="Order" empty="Ascending" items={[[ 'desc', 'Descending' ]]} value={filter.order} onChange={change('order')} />
    </div>
    <Content state={state}>{rows => assets ? <Table headers={['Asset ID', 'Name', 'Category', 'Brand', 'Price', 'Assigned to', 'Warranty', 'Status']}
      rows={rows.map(a => [a.id, <a href={'#/assets/' + a.id}>{a.asset_code}</a>, a.asset_name, a.asset_category, a.brand,
        money(a.purchase_price), a.assigned_employee_name || '—', date(a.warranty_expiry_date), <Badge>{a.asset_status}</Badge>])} />
      : <Table headers={['Subscription', 'Provider', 'Category', 'Cost', 'Cycle', 'Renewal', 'Seats used', 'Status']}
        rows={rows.map(s => [s.id, <a href={'#/subscriptions/' + s.id}>{s.subscription_name}</a>, s.service_provider,
          s.subscription_category, money(s.subscription_cost), s.billing_cycle, date(s.next_renewal_date),
          <Badge warn={s.low_utilization}>{pct(s.license_utilization)}</Badge>, <Badge>{s.subscription_status}</Badge>])} />}</Content>
  </section></>
}

function Detail({ module, id }) {
  const assets = module === 'assets'
  const isNew = id === 'new'
  const [version, setVersion] = useState(0)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [employee, setEmployee] = useState('')
  const path = '/' + module + (isNew ? '' : '/' + id)
  const state = useData([...(isNew ? [] : [path]), ...(assets ? ['/employees?status=Active'] : [])], version)
  async function save(values, raw) {
    if (assets && isNew && raw.get('assigned_employee_id')) values.assigned_employee_id = Number(raw.get('assigned_employee_id'))
    const saved = await api(path, isNew ? 'POST' : 'PATCH', values)
    if (isNew) {
      sessionStorage.setItem('asset-desk-created', '#' + path + '/' + saved.id)
      location.hash = path + '/' + saved.id
    } else {
      setNotice('Changes saved.')
      setVersion(v => v + 1)
    }
  }
  async function action(name, values, message) {
    setBusy(true); setError(''); setNotice('')
    try {
      await api(path + '/' + name, 'POST', values)
      setNotice(message); setEmployee(''); setVersion(v => v + 1)
    } catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  useEffect(() => {
    if (sessionStorage.getItem('asset-desk-created') === location.hash) {
      sessionStorage.removeItem('asset-desk-created')
      setNotice('Record created.')
    }
  }, [])
  return <><a className="back" href={'#/' + module}>← Back to {assets ? 'IT assets' : 'subscriptions'}</a>
    <Content state={state}>{(...items) => {
      const record = isNew ? {} : items[0]
      const employees = assets ? items[isNew ? 0 : 1] : []
      const status = record.asset_status
      const definitions = assets && !isNew && status !== 'Assigned'
        ? [...fields.assets, ['asset_status', 'Status', ['Available', 'Under Maintenance', 'Retired']]]
        : fields[module]
      return <><PageHead tag={assets ? 'Inventory' : 'Recurring expenses'}
        title={isNew ? (assets ? 'Register asset' : 'Add subscription') : record.asset_name || record.subscription_name} />
        {notice && <p role="status" className="success">{notice}</p>}
        {!isNew && !assets && <div className="cards compact">
          <div className="card"><span>Monthly equivalent</span><strong>{money(record.monthly_equivalent)}</strong></div>
          <div className="card"><span>Annual equivalent</span><strong>{money(record.annual_equivalent)}</strong></div>
          <div className="card"><span>Seat utilization</span><strong><Badge warn={record.low_utilization}>{pct(record.license_utilization)}</Badge></strong></div>
          <div className="card"><span>Unused seats · monthly cost</span><strong>{record.unused_licenses} · {money(record.unused_monthly_cost)}</strong></div>
        </div>}
        <section className="panel"><h2>{isNew ? 'New record' : 'Edit details'}</h2>
          <Form key={version} definitions={definitions} record={record} onSave={save} label={isNew ? 'Create' : 'Save changes'}>
            {assets && isNew && <label>Assign on creation (optional)<select name="assigned_employee_id">
              <option value="">Leave available</option>
              {employees.map(e => <option key={e.id} value={e.id}>{e.employee_name}</option>)}
            </select></label>}
          </Form>
        </section>
        {!isNew && <section className="panel">
          <h2>{assets ? 'Assignment' : 'Renewal'}</h2>
          {error && <p className="error" role="alert">{error}</p>}
          {assets ? <>
            <p><Badge>{status}</Badge> {record.assigned_employee_name || 'No employee assigned.'}</p>
            {status === 'Assigned' && <button disabled={busy} onClick={() => action('unassign', null, 'Asset unassigned.')}>Unassign</button>}
            {status === 'Available' && <div className="actions">
              <Select label="Active employee" empty="Choose an employee" value={employee} onChange={setEmployee}
                items={employees.map(e => [e.id, e.employee_name])} />
              <button disabled={!employee || busy} onClick={() => action('assign', { employee_id: Number(employee) }, 'Asset assigned.')}>Assign asset</button>
            </div>}
          </> : <><p>Next renewal: <strong>{date(record.next_renewal_date)}</strong> · {record.billing_cycle}</p>
            <button disabled={busy || record.subscription_status !== 'Active'} onClick={() => action('renew', null, 'Renewal date updated.')}>Renew for one cycle</button>
            <p className="muted">Updates the date only. No payment is made.</p></>}
        </section>}
      </>
    }}</Content></>
}

function App() {
  const [hash, setHash] = useState(location.hash || '#/')
  useEffect(() => {
    const update = () => { setHash(location.hash || '#/'); scrollTo(0, 0) }
    addEventListener('hashchange', update)
    return () => removeEventListener('hashchange', update)
  }, [])
  const [, module, id] = hash.slice(1).split('/')
  const links = [['', 'Dashboard'], ['employees', 'Employees'], ['assets', 'IT assets'], ['subscriptions', 'Subscriptions']]
  return <><header className="top"><a href="#/" className="brand">Asset Desk</a><nav aria-label="Main navigation">
    {links.map(([key, label]) => <a key={key} aria-current={module === key ? 'page' : undefined} href={'#/' + key}>{label}</a>)}
  </nav></header><main>{isDemo && <p className="panel muted">Demo with fictional data. Changes stay in this tab and reset on reload. No backend is connected.</p>}
    {!module ? <Dashboard /> : module === 'employees' ? <Employees /> : ['assets', 'subscriptions'].includes(module)
      ? id ? <Detail key={hash} module={module} id={id} /> : <List key={module} module={module} />
      : <p className="panel">Page not found. <a href="#/">Go to dashboard</a></p>}
  </main><footer>Asset Desk · Internal technology inventory</footer></>
}

createRoot(document.getElementById('root')).render(<App />)
