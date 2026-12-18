import { useCallback, useEffect, useState } from 'react'
import { api, streamUrl } from '../lib/api'
import { peso, todayISO } from '../lib/format'
import { Button, Field, Spinner, inputCls } from '../components/ui'

function StatCard({ label, value, accent = false }) {
  return (
    <div
      className={`rounded-xl border p-4 shadow-sm ${
        accent ? 'border-gold-400 bg-gold-500 text-maroon-900' : 'border-stone-200 bg-white'
      }`}
    >
      <div className={`text-xs uppercase ${accent ? 'text-maroon-800/70' : 'text-stone-400'}`}>
        {label}
      </div>
      <div className="mt-1 text-3xl font-extrabold">{value}</div>
    </div>
  )
}

export default function DashboardPage() {
  const [date, setDate] = useState(todayISO())
  const [dashboard, setDashboard] = useState(null)
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      const [d, s] = await Promise.all([api.dashboard(date), api.summary({ date })])
      setDashboard(d)
      setSummary(s)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [date])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    const source = new EventSource(streamUrl('staff'))
    const onUpdate = () => load()
    source.addEventListener('orders-updated', onUpdate)
    return () => {
      source.removeEventListener('orders-updated', onUpdate)
      source.close()
    }
  }, [load])

  if (loading) return <Spinner className="mx-auto mt-20" />
  if (error)
    return (
      <div className="mt-20 space-y-3 text-center">
        <p className="text-red-700">{error}</p>
        <Button onClick={load}>Retry</Button>
      </div>
    )

  const topItems = summary?.topItems || []

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-maroon-800">Dashboard</h1>
          <p className="text-sm text-stone-500">Sales and order status for the selected day</p>
        </div>
        <div className="flex items-end gap-2">
          <Field label="Date">
            <input
              className={inputCls}
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </Field>
          <Button variant="ghost" onClick={() => setDate(todayISO())}>
            Today
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Awaiting payment" value={dashboard?.awaitingPayment || 0} />
        <StatCard label="In barista queue" value={dashboard?.inBaristaQueue || 0} />
        <StatCard label="Completed today" value={dashboard?.completedToday || 0} />
        <StatCard
          label="Collected sales"
          value={peso(dashboard?.collectedSalesToday)}
          accent
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
          <h2 className="mb-4 font-bold text-maroon-800">Payment breakdown</h2>
          <div className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-stone-500">Cash orders</span>
              <span className="font-semibold">
                {summary?.cashOrdersCount || 0} · {peso(summary?.cashSalesTotal)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-stone-500">Online orders</span>
              <span className="font-semibold">
                {summary?.onlineOrdersCount || 0} · {peso(summary?.onlineSalesTotal)}
              </span>
            </div>
            <div className="flex justify-between border-t border-stone-100 pt-3">
              <span className="text-stone-500">Gross sales</span>
              <span className="font-bold text-maroon-700">{peso(summary?.grossSalesTotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-stone-500">Paid orders</span>
              <span className="font-semibold">{summary?.totalPaidOrders || 0}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-stone-500">Voided / expired</span>
              <span className="font-semibold">{summary?.voidedOrExpiredOrders || 0}</span>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
          <h2 className="mb-4 font-bold text-maroon-800">Top selling items</h2>
          {topItems.length === 0 ? (
            <p className="py-6 text-center text-sm text-stone-500">No sales yet.</p>
          ) : (
            <ol className="space-y-3">
              {topItems.map((item, index) => (
                <li key={item.productName} className="flex items-center gap-3 text-sm">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-maroon-50 text-xs font-bold text-maroon-700">
                    {index + 1}
                  </span>
                  <span className="flex-1 font-semibold">{item.productName}</span>
                  <span className="text-stone-500">{item.quantitySold} sold</span>
                  <span className="w-20 text-right font-bold text-maroon-700">
                    {peso(item.revenue)}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  )
}
