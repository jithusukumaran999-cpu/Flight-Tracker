import { createFileRoute } from "@tanstack/react-router"
import { Bell, ChevronDown, Plane } from "lucide-react"
import { useEffect, useMemo, useRef, useState } from "react"
import {
  Area,
  AreaChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import {
  DOC_CHECKS,
  INDIA_AIRPORTS,
  UAE_AIRPORTS,
  addDays,
  airportByCode,
  bagChecks,
  bookingHint,
  checkInNote,
  cityOf,
  dayNumber,
  daysBetween,
  defaultSettings,
  directionCopy,
  editTripDate,
  fetchFlightQuotes,
  flexDays,
  formatFull,
  formatMoney,
  formatShort,
  formatDuration,
  formatWeekday,
  fromAed,
  historyFor,
  legAirports,
  loadSettings,
  lowestPrice,
  quoteFlights,
  relativeDay,
  saveSettings,
  toAed,
  todayIso,
  buildSchedule,
  type Airport,
  type Currency,
  type FlightQuote,
  type Settings,
  type Trip,
} from "@/lib/fieldbreak"

export const Route = createFileRoute("/")({ component: Home })

function Home() {
  return <Desk />
}

function Desk() {
  const [settings, setSettings] = useState<Settings>(() => defaultSettings())
  const [ready, setReady] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [previewDate, setPreviewDate] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draftDate, setDraftDate] = useState("")
  const [targetDraft, setTargetDraft] = useState("")
  const [liveQuotes, setLiveQuotes] = useState<FlightQuote[] | null>(null)
  const [notifyState, setNotifyState] = useState<NotificationPermission | "unsupported">("default")
  const alerted = useRef(new Set<string>())

  const today = todayIso()
  const horizon = addDays(today, 365)

  useEffect(() => {
    setSettings(loadSettings())
    setReady(true)
  }, [])

  useEffect(() => {
    if (!ready) return
    saveSettings(settings)
  }, [settings, ready])

  useEffect(() => {
    if (typeof Notification === "undefined") setNotifyState("unsupported")
    else setNotifyState(Notification.permission)
  }, [])

  const upcoming = useMemo(
    () => [...settings.trips].sort((a, b) => a.date.localeCompare(b.date)),
    [settings.trips],
  )
  const selected = upcoming.find((trip) => trip.id === selectedId) ?? upcoming[0] ?? null
  const activeDate = previewDate && selected && flexDays(selected.date).includes(previewDate) ? previewDate : selected?.date ?? today

  useEffect(() => {
    setPreviewDate(null)
  }, [selected?.id])

  useEffect(() => {
    if (!selected) {
      setTargetDraft("")
      return
    }
    setTargetDraft(
      selected.targetAed != null ? String(fromAed(selected.targetAed, settings.currency, settings.rate)) : "",
    )
  }, [selected?.id, selected?.targetAed, settings.currency, settings.rate])

  const leg = selected ? legAirports(selected.direction, settings.uae, settings.india) : null

  const fareQuery = useMemo(() => {
    if (!leg || !selected) return null
    return {
      origin: leg.origin,
      destination: leg.destination,
      departDate: activeDate,
      observedOn: today,
      baggageIncluded: settings.baggage,
      nonstopOnly: settings.nonstop,
    }
  }, [leg?.origin, leg?.destination, activeDate, today, settings.baggage, settings.nonstop, selected])

  const modeledQuotes = useMemo(() => (fareQuery ? quoteFlights(fareQuery) : []), [fareQuery])

  useEffect(() => {
    if (!fareQuery) return
    let cancel = false
    setLiveQuotes(null)
    fetchFlightQuotes(fareQuery)
      .then((quotes) => {
        if (!cancel) setLiveQuotes(quotes)
      })
      .catch(() => {
        if (!cancel) setLiveQuotes(null)
      })
    return () => {
      cancel = true
    }
  }, [fareQuery])

  const quotes = liveQuotes ?? modeledQuotes
  const low = lowestPrice(quotes)

  const history = useMemo(() => {
    if (!leg) return []
    return historyFor(
      {
        origin: leg.origin,
        destination: leg.destination,
        departDate: activeDate,
        baggageIncluded: settings.baggage,
        nonstopOnly: settings.nonstop,
      },
      today,
    )
  }, [leg?.origin, leg?.destination, activeDate, settings.baggage, settings.nonstop, today])

  const flex = useMemo(() => {
    if (!selected || !leg) return []
    const origin = legAirports(selected.direction, settings.uae, settings.india).origin
    const destination = legAirports(selected.direction, settings.uae, settings.india).destination
    return flexDays(selected.date).map((date) => ({
      date,
      priceAed: lowestPrice(
        quoteFlights({
          origin,
          destination,
          departDate: date,
          observedOn: today,
          baggageIncluded: settings.baggage,
          nonstopOnly: settings.nonstop,
        }),
      ),
    }))
  }, [selected, settings.uae, settings.india, settings.baggage, settings.nonstop, today])

  const rowFares = useMemo(() => {
    const map = new Map<string, { price: number | null; previous: number | null }>()
    for (const trip of upcoming) {
      const route = legAirports(trip.direction, settings.uae, settings.india)
      const base = {
        origin: route.origin,
        destination: route.destination,
        departDate: trip.date,
        baggageIncluded: settings.baggage,
        nonstopOnly: settings.nonstop,
      }
      const todayQuotes = quoteFlights({ ...base, observedOn: today })
      const yesterdayQuotes = quoteFlights({ ...base, observedOn: addDays(today, -1) })
      map.set(trip.id, { price: lowestPrice(todayQuotes), previous: lowestPrice(yesterdayQuotes) })
    }
    return map
  }, [upcoming, settings.uae, settings.india, settings.baggage, settings.nonstop, today])

  const prices = history.map((day) => day.priceAed).filter((price): price is number => price != null)
  const yesterday = history.length >= 2 ? history[history.length - 2].priceAed : null
  const spiked =
    low != null && yesterday != null && yesterday > 0 && (low - yesterday) / yesterday >= 0.06 && low - yesterday >= 40
  const under = selected?.targetAed != null && low != null && low <= selected.targetAed

  useEffect(() => {
    if (!ready || !selected || low == null || !leg) return
    if (!under && !spiked) return
    if (notifyState !== "granted") return
    const kind = under ? "under" : "spike"
    const key = `${selected.id}:${kind}:${low}`
    if (settings.notified[key] === today || alerted.current.has(key)) return
    alerted.current.add(key)
    const route = `${leg.origin} to ${cityOf(leg.destination)}`
    const body = under
      ? `${route} on ${formatShort(selected.date)} is ${formatMoney(low, settings.currency, settings.rate)}, under your target.`
      : `${route} on ${formatShort(selected.date)} jumped to ${formatMoney(low, settings.currency, settings.rate)}.`
    try {
      new Notification("Fieldbreak", { body })
    } catch {
      return
    }
    setSettings((current) => ({ ...current, notified: { ...current.notified, [key]: today } }))
  }, [ready, selected?.id, low, under, spiked, notifyState, today])

  function patch(partial: Partial<Settings> | ((current: Settings) => Settings)) {
    setSettings((current) => (typeof partial === "function" ? partial(current) : { ...current, ...partial }))
  }

  function rebuild(next: Pick<Settings, "referenceDate" | "referenceKind">) {
    patch((current) => ({
      ...current,
      ...next,
      trips: buildSchedule(next.referenceDate, next.referenceKind, today, horizon),
    }))
    setSelectedId(null)
    setEditingId(null)
    setPreviewDate(null)
  }

  function commitDate(trip: Trip) {
    if (!draftDate || draftDate === trip.date) {
      setEditingId(null)
      return
    }
    const nextId = `${trip.direction}:${draftDate}`
    patch((current) => ({ ...current, trips: editTripDate(current.trips, trip.id, draftDate, horizon) }))
    setSelectedId(nextId)
    setEditingId(null)
    setPreviewDate(null)
  }

  function choose(id: string) {
    setSelectedId(id)
    if (window.innerWidth < 1024) {
      document.getElementById("fare-desk")?.scrollIntoView({ block: "start" })
    }
  }

  function saveTarget(trip: Trip) {
    const amount = Number(targetDraft)
    const targetAed = targetDraft.trim() === "" || !Number.isFinite(amount) || amount <= 0 ? null : toAed(amount, settings.currency, settings.rate)
    patch((current) => ({
      ...current,
      trips: current.trips.map((item) => (item.id === trip.id ? { ...item, targetAed } : item)),
    }))
  }

  function toggleCheck(trip: Trip, id: string) {
    patch((current) => ({
      ...current,
      trips: current.trips.map((item) =>
        item.id === trip.id ? { ...item, checks: { ...item.checks, [id]: !item.checks[id] } } : item,
      ),
    }))
  }

  async function allowAlerts() {
    if (typeof Notification === "undefined") return
    const result = await Notification.requestPermission()
    setNotifyState(result)
  }

  return (
    <main className="min-h-screen bg-paper pb-24">
      <header className="sticky top-0 z-20 border-b border-line bg-paper">
        <div className="mx-auto flex max-w-6xl items-start justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-muted">56 on · 28 off</p>
            <h1 className="font-display text-2xl leading-none text-ink sm:text-3xl">Fieldbreak</h1>
          </div>
          <div className="grid shrink-0 grid-cols-2 gap-1 rounded-full bg-foam p-1" role="group" aria-label="Currency">
            {(["AED", "INR"] as const).map((currency) => (
              <button
                key={currency}
                type="button"
                aria-pressed={settings.currency === currency}
                onClick={() => patch({ currency })}
                className={`h-11 min-w-14 rounded-full px-3 text-sm font-semibold ${
                  settings.currency === currency ? "bg-teal text-paper" : "text-ink"
                }`}
              >
                {currency}
              </button>
            ))}
          </div>
        </div>
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 pb-3">
          <label className="flex items-center gap-2 text-sm text-ink">
            ₹ per AED
            <input
              aria-label="Indian rupees per 1 UAE dirham"
              type="number"
              min={5}
              max={60}
              step={0.01}
              value={settings.rate}
              onChange={(event) => {
                const rate = Number(event.target.value)
                if (Number.isFinite(rate) && rate >= 5 && rate <= 60) patch({ rate: Math.round(rate * 100) / 100 })
              }}
              className="h-11 w-24 rounded-xl border border-line bg-surface px-2 text-base tabular-nums text-ink"
            />
          </label>
          <p className="text-sm tabular-nums text-muted">AED 100 = {formatMoney(100, "INR", settings.rate)}</p>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-6 lg:grid-cols-3 lg:px-6">
        <div className="flex min-w-0 flex-col gap-8 lg:col-span-1">
          <section className="flex flex-col gap-4">
            <h2 className="font-display text-2xl text-ink">Rotation</h2>
            <label className="flex flex-col gap-1 text-sm font-medium text-ink">
              Reference date
              <input
                type="date"
                value={settings.referenceDate}
                onChange={(event) => {
                  if (event.target.value) rebuild({ referenceDate: event.target.value, referenceKind: settings.referenceKind })
                }}
                className="h-12 rounded-xl border border-line bg-surface px-3 text-base text-ink"
              />
            </label>
            <div className="grid gap-2" role="group" aria-label="What this date starts">
              <CycleButton
                pressed={settings.referenceKind === "work"}
                onClick={() => rebuild({ referenceDate: settings.referenceDate, referenceKind: "work" })}
                title="56-day work starts"
                detail="You fly to the UAE on this date"
              />
              <CycleButton
                pressed={settings.referenceKind === "break"}
                onClick={() => rebuild({ referenceDate: settings.referenceDate, referenceKind: "break" })}
                title="28-day break starts"
                detail="You fly home to India on this date"
              />
            </div>
            <p className="text-sm text-muted">
              Home flights open a 28-day break. Site flights open 56 days on rotation. Editing one date rebuilds every trip after it.
            </p>
            <AirportPicker label="UAE airport" airports={UAE_AIRPORTS} value={settings.uae} onChange={(uae) => patch({ uae })} />
            <AirportPicker label="India airport" airports={INDIA_AIRPORTS} value={settings.india} onChange={(india) => patch({ india })} />
          </section>

          <section className="flex flex-col gap-3">
            <div className="flex items-end justify-between gap-3">
              <h2 className="font-display text-2xl text-ink">Next 12 months</h2>
              <p className="text-sm text-muted">{upcoming.length} trips</p>
            </div>
            {upcoming.length === 0 ? (
              <p className="rounded-2xl border border-line bg-surface p-4 text-sm text-muted">
                No trips in the next year. Move the reference date closer to today.
              </p>
            ) : (
              <ul className="flex flex-col gap-3">
                {upcoming.map((trip) => {
                  const route = legAirports(trip.direction, settings.uae, settings.india)
                  const copy = directionCopy(trip.direction)
                  const fare = rowFares.get(trip.id)
                  const isSelected = selected?.id === trip.id
                  const rowUnder = trip.targetAed != null && fare?.price != null && fare.price <= trip.targetAed
                  const rowSpike =
                    fare?.price != null &&
                    fare.previous != null &&
                    fare.previous > 0 &&
                    (fare.price - fare.previous) / fare.previous >= 0.06 &&
                    fare.price - fare.previous >= 40
                  return (
                    <li
                      key={trip.id}
                      className={`rounded-2xl border p-3 ${isSelected ? "border-teal bg-foam" : "border-line bg-surface"}`}
                    >
                      <div className="flex items-start gap-2">
                        <button type="button" onClick={() => choose(trip.id)} className="min-w-0 flex-1 py-1 text-left">
                          <p className="font-display text-xl leading-none text-ink">{formatFull(trip.date)}</p>
                          <p className="mt-2 text-sm text-ink">
                            {copy.short} · {route.origin} → {route.destination}
                          </p>
                          <p className="mt-1 text-sm text-muted">
                            {relativeDay(trip.date, today)} · {copy.stay}
                          </p>
                          <p className="mt-2 text-base font-semibold tabular-nums text-ink">
                            {fare?.price != null ? formatMoney(fare.price, settings.currency, settings.rate) : "No fare"}
                          </p>
                          {rowUnder ? <p className="mt-1 text-sm font-semibold text-down">Under target</p> : null}
                          {rowSpike && !rowUnder ? <p className="mt-1 text-sm font-semibold text-up">Price spike</p> : null}
                        </button>
                        {editingId !== trip.id ? (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(trip.id)
                              setDraftDate(trip.date)
                            }}
                            className="h-11 shrink-0 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-ink"
                            aria-label={`Edit ${formatFull(trip.date)}`}
                          >
                            Edit
                          </button>
                        ) : null}
                      </div>
                      {editingId === trip.id ? (
                        <form
                          className="mt-3 flex flex-col gap-2"
                          onSubmit={(event) => {
                            event.preventDefault()
                            commitDate(trip)
                          }}
                        >
                          <label className="sr-only" htmlFor={`edit-${trip.id}`}>
                            New date for {formatFull(trip.date)}
                          </label>
                          <input
                            id={`edit-${trip.id}`}
                            type="date"
                            required
                            value={draftDate}
                            onChange={(event) => setDraftDate(event.target.value)}
                            className="h-12 rounded-xl border border-line bg-paper px-3 text-base text-ink"
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <button type="submit" className="h-12 rounded-xl bg-teal text-sm font-semibold text-paper">
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="h-12 rounded-xl border border-line bg-surface text-sm font-semibold text-ink"
                            >
                              Cancel
                            </button>
                          </div>
                          <p className="text-sm text-muted">Later trips rebuild from this date. Earlier ones stay.</p>
                        </form>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            )}
            <button
              type="button"
              onClick={() => rebuild({ referenceDate: settings.referenceDate, referenceKind: settings.referenceKind })}
              className="self-start text-sm font-semibold text-teal"
            >
              Rebuild dates from the reference
            </button>
          </section>
        </div>

        <section id="fare-desk" className="flex min-w-0 scroll-mt-24 flex-col gap-5 lg:col-span-2">
          {selected && leg ? (
            <FareDesk
              trip={selected}
              origin={leg.origin}
              destination={leg.destination}
              activeDate={activeDate}
              today={today}
              settings={settings}
              quotes={quotes}
              low={low}
              history={history}
              flex={flex}
              prices={prices}
              yesterday={yesterday}
              spiked={spiked}
              under={under}
              targetDraft={targetDraft}
              notifyState={notifyState}
              onPreview={(date) => setPreviewDate(date === selected.date ? null : date)}
              onShift={(date) => {
                const nextId = `${selected.direction}:${date}`
                patch((current) => ({ ...current, trips: editTripDate(current.trips, selected.id, date, horizon) }))
                setSelectedId(nextId)
                setPreviewDate(null)
              }}
              onBack={() => setPreviewDate(null)}
              onBaggage={() => patch({ baggage: !settings.baggage })}
              onNonstop={() => patch({ nonstop: !settings.nonstop })}
              onTargetDraft={setTargetDraft}
              onSaveTarget={() => saveTarget(selected)}
              onClearTarget={() => {
                setTargetDraft("")
                patch((current) => ({
                  ...current,
                  trips: current.trips.map((item) => (item.id === selected.id ? { ...item, targetAed: null } : item)),
                }))
              }}
              onToggleCheck={(id) => toggleCheck(selected, id)}
              onAllowAlerts={() => void allowAlerts()}
              onClearChecks={() =>
                patch((current) => ({
                  ...current,
                  trips: current.trips.map((item) => (item.id === selected.id ? { ...item, checks: {} } : item)),
                }))
              }
            />
          ) : (
            <p className="rounded-2xl border border-line bg-surface p-4 text-muted">Pick a reference date to build the year.</p>
          )}
        </section>
      </div>
    </main>
  )
}

function CycleButton({
  pressed,
  onClick,
  title,
  detail,
}: {
  pressed: boolean
  onClick: () => void
  title: string
  detail: string
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`rounded-2xl border px-4 py-3 text-left ${pressed ? "border-teal bg-teal text-paper" : "border-line bg-surface text-ink"}`}
    >
      <span className="block text-base font-semibold">{title}</span>
      <span className={`mt-1 block text-sm ${pressed ? "text-paper" : "text-muted"}`}>{detail}</span>
    </button>
  )
}

function AirportPicker({
  label,
  airports,
  value,
  onChange,
}: {
  label: string
  airports: Airport[]
  value: string
  onChange: (code: string) => void
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const selected = airports.find((airport) => airport.code === value) ?? airports[0]
  const needle = query.trim().toLowerCase()
  const filtered = airports.filter((airport) => `${airport.code} ${airport.city} ${airport.name}`.toLowerCase().includes(needle))

  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="flex w-full items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3 text-left"
      >
        <span className="min-w-0">
          <span className="block text-xs font-medium uppercase tracking-wide text-muted">{label}</span>
          <span className="mt-1 block text-base font-semibold text-ink">
            {selected.code} · {selected.city}
          </span>
          <span className="block truncate text-sm text-muted">{selected.name}</span>
        </span>
        <ChevronDown className="size-5 shrink-0 text-muted" aria-hidden="true" />
      </button>
      {open ? (
        <div className="mt-2 rounded-2xl border border-line bg-surface p-2">
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="City, name or code"
            aria-label={`Search ${label}`}
            className="h-12 w-full rounded-xl border border-line bg-paper px-3 text-base text-ink"
          />
          <ul className="mt-2 max-h-64 overflow-y-auto">
            {filtered.length === 0 ? <li className="px-2 py-3 text-sm text-muted">No airport matches.</li> : null}
            {filtered.map((airport) => (
              <li key={airport.code}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(airport.code)
                    setOpen(false)
                    setQuery("")
                  }}
                  className="flex min-h-12 w-full items-center gap-3 rounded-xl px-2 py-2 text-left"
                >
                  <span className="w-12 shrink-0 font-semibold text-teal">{airport.code}</span>
                  <span className="min-w-0">
                    <span className="block font-medium text-ink">{airport.city}</span>
                    <span className="block truncate text-sm text-muted">{airport.name}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}

function FareDesk(props: {
  trip: Trip
  origin: string
  destination: string
  activeDate: string
  today: string
  settings: Settings
  quotes: FlightQuote[]
  low: number | null
  history: { date: string; priceAed: number | null }[]
  flex: { date: string; priceAed: number | null }[]
  prices: number[]
  yesterday: number | null
  spiked: boolean
  under: boolean
  targetDraft: string
  notifyState: NotificationPermission | "unsupported"
  onPreview: (date: string) => void
  onShift: (date: string) => void
  onBack: () => void
  onBaggage: () => void
  onNonstop: () => void
  onTargetDraft: (value: string) => void
  onSaveTarget: () => void
  onClearTarget: () => void
  onToggleCheck: (id: string) => void
  onAllowAlerts: () => void
  onClearChecks: () => void
}) {
  const {
    trip,
    origin,
    destination,
    activeDate,
    today,
    settings,
    quotes,
    low,
    history,
    flex,
    prices,
    yesterday,
    spiked,
    under,
    targetDraft,
    notifyState,
  } = props
  const copy = directionCopy(trip.direction)
  const previewing = activeDate !== trip.date
  const cheapestFlex = flex.reduce<number | null>((min, day) => {
    if (day.priceAed == null) return min
    return min == null ? day.priceAed : Math.min(min, day.priceAed)
  }, null)
  const departTime = quotes[0]?.depart ?? null
  const note = checkInNote(activeDate, today, departTime)
  const checks = [...DOC_CHECKS, ...bagChecks(trip.direction)]
  const done = checks.filter((item) => trip.checks[item.id]).length
  const chart = history
    .filter((day): day is { date: string; priceAed: number } => day.priceAed != null)
    .map((day) => ({
      label: `${formatWeekday(day.date)} ${dayNumber(day.date)}`,
      price: fromAed(day.priceAed, settings.currency, settings.rate),
      aed: day.priceAed,
    }))
  const targetLine = trip.targetAed != null ? fromAed(trip.targetAed, settings.currency, settings.rate) : null
  const spikePct = yesterday && low != null ? Math.round(((low - yesterday) / yesterday) * 100) : 0

  return (
    <div className="flex flex-col gap-5">
      <div>
        <p className="text-sm font-medium text-muted">{copy.title}</p>
        <h2 className="mt-1 font-display text-3xl text-ink">{formatFull(activeDate)}</h2>
        <p className="mt-2 flex flex-wrap items-center gap-2 text-lg font-semibold text-ink">
          <Plane className="size-5 text-teal" aria-hidden="true" />
          {origin} → {destination}
          <span className="text-base font-medium text-muted">{cityOf(destination)}</span>
        </p>
        <p className="mt-1 text-sm text-muted">
          {relativeDay(activeDate, today)} · {copy.stay}
          {previewing ? " · preview, rotation date unchanged" : ""}
        </p>
      </div>

      {under && low != null && trip.targetAed != null ? (
        <div className="rounded-2xl bg-down-soft px-4 py-3 text-down" role="status">
          <p className="font-semibold">Under your target</p>
          <p className="mt-1 text-sm">
            Lowest is {formatMoney(low, settings.currency, settings.rate)}. Your target is{" "}
            {formatMoney(trip.targetAed, settings.currency, settings.rate)}.
          </p>
        </div>
      ) : null}
      {spiked && !under && low != null && yesterday != null ? (
        <div className="rounded-2xl bg-up-soft px-4 py-3 text-up" role="status">
          <p className="font-semibold">Price spike</p>
          <p className="mt-1 text-sm">
            Up {spikePct}% since yesterday, when the low was {formatMoney(yesterday, settings.currency, settings.rate)}.
          </p>
        </div>
      ) : null}

      <div className="grid gap-2 sm:grid-cols-2">
        <FilterChip pressed={settings.baggage} onClick={props.onBaggage} label="Check-in bag 20kg+" />
        <FilterChip pressed={settings.nonstop} onClick={props.onNonstop} label="Non-stop only" />
      </div>

      {previewing ? (
        <div className="rounded-2xl bg-clay-soft px-4 py-3 text-clay">
          <p className="text-sm">
            Previewing {formatFull(activeDate)} instead of the rotation date {formatShort(trip.date)}.
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <button type="button" onClick={() => props.onShift(activeDate)} className="h-12 rounded-xl bg-clay px-3 text-sm font-semibold text-paper">
              Use this date and rebuild later trips
            </button>
            <button type="button" onClick={props.onBack} className="h-12 rounded-xl border border-clay bg-surface px-3 text-sm font-semibold text-clay">
              Back to {formatShort(trip.date)}
            </button>
          </div>
        </div>
      ) : null}

      <div>
        <h3 className="font-display text-xl text-ink">Fares</h3>
        <p className="mt-1 text-sm text-muted">Lowest first. Green ↓ and red ↑ compare each fare with yesterday.</p>
        {quotes.length === 0 ? (
          <div className="mt-3 rounded-2xl border border-line bg-surface p-4">
            <p className="text-sm text-ink">No fares match these filters.</p>
            <p className="mt-1 text-sm text-muted">
              {settings.nonstop
                ? `${airportByCode(origin)?.city ?? origin} rarely has a non-stop to ${cityOf(destination)}. Try connections.`
                : "Widen the filters to see the sample fares."}
            </p>
            {settings.nonstop ? (
              <button type="button" onClick={props.onNonstop} className="mt-3 h-11 rounded-xl bg-teal px-4 text-sm font-semibold text-paper">
                Show connections
              </button>
            ) : null}
          </div>
        ) : (
          <ul className="mt-3 flex flex-col gap-3">
            {quotes.map((quote) => {
              const isLow = low != null && quote.priceAed === low
              return (
                <li key={quote.id} className={`rounded-2xl border p-4 ${isLow ? "border-teal bg-foam" : "border-line bg-surface"}`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="font-sans text-base font-semibold text-ink">{quote.site}</h4>
                    {isLow ? <span className="rounded-full bg-teal px-2 py-1 text-xs font-semibold text-paper">Lowest</span> : null}
                  </div>
                  <p className="mt-2 text-sm text-ink">
                    {quote.airline} · {quote.flight}
                  </p>
                  <p className="mt-1 text-sm text-muted">
                    {quote.depart} → {quote.arrive}
                    {quote.arrivePlus > 0 ? ` +${quote.arrivePlus}` : ""} · {formatDuration(quote.durationMin)} ·{" "}
                    {quote.stops === 0 ? "Non-stop" : `1 stop via ${quote.via}`} ·{" "}
                    {quote.baggageKg >= 20 ? `${quote.baggageKg} kg bag` : "Cabin bag only"}
                  </p>
                  <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
                    <p className="font-display text-3xl tabular-nums text-ink">{formatMoney(quote.priceAed, settings.currency, settings.rate)}</p>
                    <Delta deltaAed={quote.priceAed - quote.previousAed} currency={settings.currency} rate={settings.rate} />
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <div>
        <h3 className="font-display text-xl text-ink">Three days either side</h3>
        <p className="mt-1 text-sm text-muted">Lowest fare each day. Tap a day to preview it.</p>
        <div className="mt-3 grid grid-cols-7 gap-1">
          {flex.map((day) => {
            const active = day.date === activeDate
            const planned = day.date === trip.date
            const cheap = cheapestFlex != null && day.priceAed === cheapestFlex
            return (
              <button
                key={day.date}
                type="button"
                onClick={() => props.onPreview(day.date)}
                className={`flex min-h-20 min-w-0 flex-col items-center justify-center overflow-hidden rounded-xl px-0.5 py-2 ${
                  active ? "bg-teal text-paper" : "border border-line bg-surface text-ink"
                }`}
              >
                <span className={`text-xs ${active ? "text-paper" : "text-muted"}`}>{formatWeekday(day.date)}</span>
                <span className="font-display text-lg leading-none tabular-nums">{dayNumber(day.date)}</span>
                <span className={`mt-1 text-xs tabular-nums ${active ? "text-paper" : cheap ? "font-semibold text-down" : "text-ink"}`}>
                  {day.priceAed == null ? "—" : fromAed(day.priceAed, settings.currency, settings.rate).toLocaleString("en-US")}
                </span>
                {planned ? <span className={`text-xs ${active ? "text-paper" : "text-muted"}`}>Plan</span> : null}
              </button>
            )
          })}
        </div>
      </div>

      <div>
        <h3 className="font-display text-xl text-ink">Last 7 days</h3>
        <p className="mt-1 text-sm text-ink">{bookingHint(prices)}</p>
        {chart.length > 1 ? <TrendChart chart={chart} targetLine={targetLine} currency={settings.currency} rate={settings.rate} /> : null}
        <ul className="mt-2">
          {history.map((day, index) => {
            const prev = index > 0 ? history[index - 1].priceAed : null
            const isToday = day.date === today
            return (
              <li key={day.date} className="flex items-center justify-between gap-3 border-t border-line py-3">
                <span className="text-sm text-ink">
                  {formatShort(day.date)}
                  {isToday ? " · today" : ""}
                </span>
                {day.priceAed == null ? (
                  <span className="text-sm text-muted">No fare</span>
                ) : (
                  <span className="flex items-center gap-2">
                    <span className="text-sm font-semibold tabular-nums text-ink">{formatMoney(day.priceAed, settings.currency, settings.rate)}</span>
                    {prev != null ? <Delta deltaAed={day.priceAed - prev} currency={settings.currency} rate={settings.rate} /> : null}
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      </div>

      <form
        className="rounded-2xl border border-line bg-surface p-4"
        onSubmit={(event) => {
          event.preventDefault()
          props.onSaveTarget()
        }}
      >
        <h3 className="font-display text-xl text-ink">Target price</h3>
        <p className="mt-1 text-sm text-muted">Stored in dirhams. The banner and a phone alert fire when the lowest fare drops to it, or spikes.</p>
        <label className="mt-3 flex flex-col gap-1 text-sm font-medium text-ink">
          Target in {settings.currency}
          <input
            inputMode="decimal"
            value={targetDraft}
            onChange={(event) => props.onTargetDraft(event.target.value)}
            placeholder={settings.currency === "AED" ? "700" : "16000"}
            className="h-12 rounded-xl border border-line bg-paper px-3 text-base tabular-nums text-ink"
          />
        </label>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button type="submit" className="h-12 rounded-xl bg-teal text-sm font-semibold text-paper">
            Set target
          </button>
          <button type="button" onClick={props.onClearTarget} className="h-12 rounded-xl border border-line text-sm font-semibold text-ink">
            Clear
          </button>
        </div>
        <div className="mt-4 flex items-start gap-3">
          <Bell className="mt-0.5 size-5 shrink-0 text-teal" aria-hidden="true" />
          <div className="min-w-0">
            {notifyState === "granted" ? <p className="text-sm text-ink">Phone alerts are on for this browser.</p> : null}
            {notifyState === "denied" ? (
              <p className="text-sm text-muted">Alerts are blocked in the browser settings. The on-screen warning still shows.</p>
            ) : null}
            {notifyState === "default" ? (
              <button type="button" onClick={props.onAllowAlerts} className="h-11 rounded-xl border border-teal px-4 text-sm font-semibold text-teal">
                Allow price alerts
              </button>
            ) : null}
            {notifyState === "unsupported" ? (
              <p className="text-sm text-muted">This browser has no notifications. The on-screen alert still works.</p>
            ) : null}
          </div>
        </div>
      </form>

      <div className={`rounded-2xl px-4 py-3 ${note.tone === "now" ? "bg-clay-soft text-clay" : note.tone === "soon" ? "bg-foam text-teal" : "border border-line bg-surface text-ink"}`}>
        <h3 className="font-display text-xl">24-hour web check-in</h3>
        <p className="mt-2 text-sm">{note.text}</p>
      </div>

      <div>
        <div className="flex items-end justify-between gap-3">
          <h3 className="font-display text-xl text-ink">Baggage and documents</h3>
          <p className="text-sm tabular-nums text-muted">
            {done} of {checks.length}
          </p>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-line" aria-hidden="true">
          <div className="h-full bg-teal" style={{ width: `${checks.length ? (done / checks.length) * 100 : 0}%` }} />
        </div>
        <ul className="mt-3 flex flex-col gap-2">
          {checks.map((item) => {
            const on = Boolean(trip.checks[item.id])
            return (
              <li key={item.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => props.onToggleCheck(item.id)}
                  className={`flex w-full items-start gap-3 rounded-2xl border px-3 py-3 text-left ${on ? "border-teal bg-foam" : "border-line bg-surface"}`}
                >
                  <span
                    className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-md border text-sm font-semibold ${
                      on ? "border-teal bg-teal text-paper" : "border-line bg-paper text-transparent"
                    }`}
                    aria-hidden="true"
                  >
                    ✓
                  </span>
                  <span>
                    <span className="block font-medium text-ink">{item.label}</span>
                    <span className="block text-sm text-muted">{item.hint}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
        <button type="button" onClick={props.onClearChecks} className="mt-3 text-sm font-semibold text-teal">
          Clear checklist
        </button>
      </div>
    </div>
  )
}

function TrendChart({
  chart,
  targetLine,
  currency,
  rate,
}: {
  chart: { label: string; price: number; aed: number }[]
  targetLine: number | null
  currency: Currency
  rate: number
}) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  if (!mounted) return <div className="mt-3 h-40 w-full" />
  return (
    <div className="mt-3 h-40 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <XAxis dataKey="label" tick={{ fill: "var(--color-muted)", fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis hide domain={["dataMin - 30", "dataMax + 30"]} />
          <Tooltip formatter={(value) => [formatMoney(toAed(Number(value), currency, rate), currency, rate), "Lowest"]} />
          {targetLine != null ? <ReferenceLine y={targetLine} stroke="var(--color-clay)" strokeDasharray="4 4" /> : null}
          <Area type="monotone" dataKey="price" stroke="var(--color-teal)" fill="var(--color-foam)" strokeWidth={2} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

function FilterChip({ pressed, onClick, label }: { pressed: boolean; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={`h-12 rounded-full border px-4 text-sm font-semibold ${pressed ? "border-teal bg-teal text-paper" : "border-line bg-surface text-ink"}`}
    >
      {label}
    </button>
  )
}

function Delta({ deltaAed, currency, rate }: { deltaAed: number; currency: Currency; rate: number }) {
  const shown = fromAed(Math.abs(deltaAed), currency, rate)
  if (shown < 1) return <span className="text-sm text-muted">No change</span>
  const down = deltaAed < 0
  const label = `${down ? "Down" : "Up"} ${shown.toLocaleString("en-US")} ${currency === "AED" ? "dirhams" : "rupees"} versus the day before`
  return (
    <span
      aria-label={label}
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-sm font-semibold tabular-nums ${
        down ? "bg-down-soft text-down" : "bg-up-soft text-up"
      }`}
    >
      {down ? "↓" : "↑"} {shown.toLocaleString("en-US")}
    </span>
  )
}
