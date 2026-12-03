/**
 * Fieldbreak — rotation dates and fare model.
 *
 * Live prices: replace the body of `fetchFlightQuotes` with SerpApi Google
 * Flights or Amadeus Flight Offers Search. Keep the FlightQuery argument and
 * FlightQuote[] return so the screen does not need to change.
 *
 * SerpApi Google Flights
 *   GET https://serpapi.com/search.json?engine=google_flights
 *       &departure_id={origin}&arrival_id={destination}
 *       &outbound_date={departDate}&currency=AED&type=2
 *
 * Amadeus Flight Offers Search
 *   POST https://api.amadeus.com/v1/security/oauth2/token
 *   GET  https://api.amadeus.com/v2/shopping/flight-offers
 *        ?originLocationCode=&destinationLocationCode=&departureDate=&adults=1&currencyCode=AED
 *
 * Normalize every offer into FlightQuote with priceAed in dirhams.
 * previousAed is the same product observed the calendar day before — store a
 * snapshot if the provider has no history. The sample engine fills it itself.
 * Throw on failure; the screen keeps the modeled fares.
 */

export const WORK_DAYS = 56
export const BREAK_DAYS = 28
export const CYCLE_DAYS = WORK_DAYS + BREAK_DAYS
export const STORAGE_KEY = "fieldbreak.v1"
export const DEFAULT_RATE = 23.15

export type Direction = "to-india" | "to-uae"
export type ReferenceKind = "work" | "break"
export type Currency = "AED" | "INR"

export type Airport = {
  code: string
  city: string
  name: string
}

export type Trip = {
  id: string
  date: string
  direction: Direction
  targetAed: number | null
  checks: Record<string, boolean>
}

export type Settings = {
  referenceDate: string
  referenceKind: ReferenceKind
  uae: string
  india: string
  currency: Currency
  rate: number
  trips: Trip[]
  baggage: boolean
  nonstop: boolean
  notified: Record<string, string>
}

export type FlightQuery = {
  origin: string
  destination: string
  departDate: string
  /** Day the fare was observed. Defaults to today. History passes earlier days. */
  observedOn?: string
  baggageIncluded: boolean
  nonstopOnly: boolean
}

export type FlightQuote = {
  id: string
  site: string
  airline: string
  flight: string
  depart: string
  arrive: string
  arrivePlus: number
  durationMin: number
  stops: number
  via: string | null
  baggageKg: number
  priceAed: number
  previousAed: number
}

export const UAE_AIRPORTS: Airport[] = [
  { code: "AUH", city: "Abu Dhabi", name: "Zayed International" },
  { code: "DXB", city: "Dubai", name: "Dubai International" },
  { code: "DWC", city: "Dubai", name: "Al Maktoum International" },
  { code: "SHJ", city: "Sharjah", name: "Sharjah International" },
  { code: "RKT", city: "Ras Al Khaimah", name: "Ras Al Khaimah International" },
  { code: "FJR", city: "Fujairah", name: "Fujairah International" },
  { code: "AAN", city: "Al Ain", name: "Al Ain International" },
]

export const INDIA_AIRPORTS: Airport[] = [
  { code: "COK", city: "Kochi", name: "Cochin International" },
  { code: "CCJ", city: "Kozhikode", name: "Calicut International" },
  { code: "TRV", city: "Thiruvananthapuram", name: "Trivandrum International" },
  { code: "CNN", city: "Kannur", name: "Kannur International" },
  { code: "BOM", city: "Mumbai", name: "Chhatrapati Shivaji Maharaj" },
  { code: "NMI", city: "Navi Mumbai", name: "Navi Mumbai International" },
  { code: "DEL", city: "Delhi", name: "Indira Gandhi International" },
  { code: "BLR", city: "Bengaluru", name: "Kempegowda International" },
  { code: "MAA", city: "Chennai", name: "Chennai International" },
  { code: "HYD", city: "Hyderabad", name: "Rajiv Gandhi International" },
  { code: "AMD", city: "Ahmedabad", name: "Sardar Vallabhbhai Patel" },
  { code: "CCU", city: "Kolkata", name: "Netaji Subhas Chandra Bose" },
  { code: "PNQ", city: "Pune", name: "Pune Airport" },
  { code: "LKO", city: "Lucknow", name: "Chaudhary Charan Singh" },
  { code: "BBI", city: "Bhubaneswar", name: "Biju Patnaik International" },
  { code: "IXB", city: "Bagdogra", name: "Bagdogra Airport" },
  { code: "GOI", city: "Goa", name: "Dabolim Airport" },
  { code: "GOX", city: "Goa", name: "Manohar International" },
  { code: "IXE", city: "Mangaluru", name: "Mangalore International" },
  { code: "JAI", city: "Jaipur", name: "Jaipur International" },
  { code: "ATQ", city: "Amritsar", name: "Sri Guru Ram Dass Jee" },
  { code: "IXC", city: "Chandigarh", name: "Shaheed Bhagat Singh" },
  { code: "GAU", city: "Guwahati", name: "Lokpriya Gopinath Bordoloi" },
  { code: "NAG", city: "Nagpur", name: "Dr. Babasaheb Ambedkar" },
  { code: "IDR", city: "Indore", name: "Devi Ahilyabai Holkar" },
  { code: "PAT", city: "Patna", name: "Jay Prakash Narayan" },
  { code: "VNS", city: "Varanasi", name: "Lal Bahadur Shastri" },
  { code: "CJB", city: "Coimbatore", name: "Coimbatore International" },
  { code: "IXM", city: "Madurai", name: "Madurai Airport" },
  { code: "TRZ", city: "Tiruchirappalli", name: "Tiruchirappalli International" },
  { code: "VTZ", city: "Visakhapatnam", name: "Visakhapatnam Airport" },
  { code: "SXR", city: "Srinagar", name: "Sheikh ul-Alam International" },
  { code: "IXJ", city: "Jammu", name: "Jammu Airport" },
  { code: "IXR", city: "Ranchi", name: "Birsa Munda Airport" },
  { code: "RPR", city: "Raipur", name: "Swami Vivekananda Airport" },
  { code: "BDQ", city: "Vadodara", name: "Vadodara Airport" },
  { code: "STV", city: "Surat", name: "Surat Airport" },
  { code: "DED", city: "Dehradun", name: "Jolly Grant Airport" },
  { code: "IXZ", city: "Port Blair", name: "Veer Savarkar International" },
  { code: "IXU", city: "Chhatrapati Sambhaji Nagar", name: "Aurangabad Airport" },
]

export const DOC_CHECKS = [
  { id: "passport", label: "Passport", hint: "Valid for six months, with blank pages" },
  { id: "eid", label: "Emirates ID", hint: "Carry the card, not only a phone copy" },
  { id: "visa", label: "Visa, OCI or e-arrival", hint: "Whatever this direction needs" },
  { id: "pnr", label: "Booking and PNR", hint: "Saved offline in case airport Wi-Fi drops" },
  { id: "insurance", label: "Insurance details", hint: "Policy number and emergency line" },
  { id: "webcheck", label: "Web check-in", hint: "Opens 24 hours before departure" },
] as const

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

const UAE_CODES = new Set(UAE_AIRPORTS.map((a) => a.code))

const SITES = [
  { id: "direct", name: "Airline Direct", bias: 1.05 },
  { id: "mmt", name: "MakeMyTrip", bias: 0.99 },
  { id: "cleartrip", name: "Cleartrip", bias: 0.975 },
  { id: "goibibo", name: "Goibibo", bias: 1.01 },
  { id: "sky", name: "Skyscanner", bias: 0.955 },
  { id: "booking", name: "Booking.com", bias: 1.04 },
] as const

type Carrier = { code: string; name: string; bag: number }

const CARRIERS: Record<string, Carrier> = {
  EK: { code: "EK", name: "Emirates", bag: 30 },
  EY: { code: "EY", name: "Etihad", bag: 30 },
  FZ: { code: "FZ", name: "flydubai", bag: 0 },
  G9: { code: "G9", name: "Air Arabia", bag: 0 },
  IX: { code: "IX", name: "Air India Express", bag: 0 },
  AI: { code: "AI", name: "Air India", bag: 25 },
  "6E": { code: "6E", name: "IndiGo", bag: 0 },
  QP: { code: "QP", name: "Akasa Air", bag: 0 },
  SG: { code: "SG", name: "SpiceJet", bag: 0 },
}

const INDIA_BLOCK: Record<string, number> = {
  BOM: 190, NMI: 195, PNQ: 205, AMD: 200, GOI: 210, GOX: 215, IDR: 215, BDQ: 205, STV: 200, NAG: 220, IXU: 215,
  DEL: 215, JAI: 220, LKO: 235, ATQ: 235, IXC: 230, DED: 240, SXR: 255, IXJ: 250, VNS: 245,
  HYD: 230, BLR: 240, MAA: 255, CJB: 255, IXM: 260, TRZ: 260, COK: 260, CCJ: 255, TRV: 270, CNN: 255, IXE: 240,
  CCU: 315, BBI: 295, IXB: 335, PAT: 275, GAU: 345, IXR: 285, RPR: 255, VTZ: 275, IXZ: 370,
}

const GULF_EXTRA: Record<string, number> = { DXB: 0, DWC: 10, AUH: 15, SHJ: 8, RKT: 25, AAN: 35, FJR: 40 }

const SEASON = [1.08, 0.94, 0.92, 0.98, 1.12, 1.05, 0.97, 1.02, 0.95, 1.06, 1.12, 1.18]
const DOW = [1.05, 0.93, 0.91, 0.94, 1.06, 1.14, 1.1]
const DEPARTURES = ["01:15", "02:35", "03:50", "08:20", "10:05", "14:40", "18:15", "21:10", "23:35"]

const NS_DXB = new Set(["DEL", "BOM", "NMI", "BLR", "MAA", "HYD", "CCU", "COK", "CCJ", "TRV", "CNN", "AMD", "GOI", "GOX", "IXE", "PNQ", "LKO", "ATQ", "JAI", "CJB", "TRZ", "IXM", "BBI"])
const NS_SHJ = new Set(["COK", "CCJ", "TRV", "CNN", "IXE", "BOM", "DEL", "HYD", "MAA", "BLR", "CCU", "AMD", "GOI", "TRZ", "CJB"])
const NS_DWC = new Set(["DEL", "BOM", "HYD", "COK", "BLR"])

export function bagChecks(direction: Direction) {
  return [
    { id: "hold", label: "Check-in bag", hint: "Within the fare you are buying, 20 kg or more" },
    { id: "cabin", label: "Cabin bag", hint: "Liquids ready, under the airline limit" },
    { id: "meds", label: "Medicines", hint: "In the cabin bag, with the prescription" },
    { id: "power", label: "Chargers and adapter", hint: "UAE and India plugs are different" },
    { id: "money", label: "Cash and cards", hint: "A little currency for the other side" },
    direction === "to-india"
      ? { id: "kit", label: "Site handover", hint: "Badge, keys and PPE left at the camp" }
      : { id: "kit", label: "Rotation kit", hint: "Badge, PPE and site papers packed" },
  ]
}

export function isIso(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value)
}

export function parseISO(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number)
  return new Date(y, m - 1, d, 12, 0, 0, 0)
}

export function isoOf(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, "0")
  const d = String(date.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

export function todayIso(): string {
  return isoOf(new Date())
}

export function addDays(iso: string, days: number): string {
  const date = parseISO(iso)
  date.setDate(date.getDate() + days)
  return isoOf(date)
}

export function daysBetween(fromIso: string, toIso: string): number {
  const ms = parseISO(toIso).getTime() - parseISO(fromIso).getTime()
  return Math.round(ms / 86_400_000)
}

export function formatFull(iso: string): string {
  const date = parseISO(iso)
  return `${WEEKDAYS[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`
}

export function formatShort(iso: string): string {
  const date = parseISO(iso)
  return `${date.getDate()} ${MONTHS[date.getMonth()]}`
}

export function formatWeekday(iso: string): string {
  return WEEKDAYS[parseISO(iso).getDay()]
}

export function dayNumber(iso: string): number {
  return parseISO(iso).getDate()
}

export function relativeDay(iso: string, today: string): string {
  const n = daysBetween(today, iso)
  if (n === 0) return "Today"
  if (n === 1) return "Tomorrow"
  if (n === -1) return "Yesterday"
  if (n < 0) return `${Math.abs(n)} days ago`
  return `In ${n} days`
}

export function formatDuration(mins: number): string {
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return m === 0 ? `${h}h` : `${h}h ${m}m`
}

export function isUae(code: string): boolean {
  return UAE_CODES.has(code)
}

export function airportByCode(code: string): Airport | undefined {
  return [...UAE_AIRPORTS, ...INDIA_AIRPORTS].find((a) => a.code === code)
}

export function cityOf(code: string): string {
  return airportByCode(code)?.city ?? code
}

export function legAirports(direction: Direction, uae: string, india: string) {
  return direction === "to-india"
    ? { origin: uae, destination: india }
    : { origin: india, destination: uae }
}

export function directionCopy(direction: Direction) {
  if (direction === "to-india") {
    return { title: "Break starts · fly home", short: "Home", stay: `${BREAK_DAYS} days off` }
  }
  return { title: "Work starts · fly to site", short: "Site", stay: `${WORK_DAYS} days on` }
}

export function fromAed(aed: number, currency: Currency, rate: number): number {
  if (currency === "AED") return Math.round(aed)
  return Math.round(aed * (rate > 0 ? rate : DEFAULT_RATE))
}

export function toAed(amount: number, currency: Currency, rate: number): number {
  if (currency === "AED") return Math.round(amount)
  const safe = rate > 0 ? rate : DEFAULT_RATE
  return Math.round(amount / safe)
}

export function formatMoney(aed: number, currency: Currency, rate: number): string {
  const body = new Intl.NumberFormat("en-US").format(fromAed(aed, currency, rate))
  return currency === "AED" ? `AED ${body}` : `₹${body}`
}

function blankTrip(direction: Direction, date: string): Trip {
  return { id: `${direction}:${date}`, date, direction, targetAed: null, checks: {} }
}

function nextDirection(direction: Direction): Direction {
  return direction === "to-india" ? "to-uae" : "to-india"
}

function gapAfter(direction: Direction): number {
  return direction === "to-india" ? BREAK_DAYS : WORK_DAYS
}

export function buildSchedule(
  referenceDate: string,
  kind: ReferenceKind,
  fromIso: string,
  untilIso: string,
): Trip[] {
  if (!isIso(referenceDate) || !isIso(fromIso) || !isIso(untilIso)) return []
  let date = referenceDate
  let direction: Direction = kind === "break" ? "to-india" : "to-uae"
  if (date < fromIso) {
    const skipCycles = Math.max(0, Math.floor(daysBetween(date, fromIso) / CYCLE_DAYS) - 1)
    date = addDays(date, skipCycles * CYCLE_DAYS)
  }
  const trips: Trip[] = []
  for (let i = 0; i < 90 && trips.length < 16; i++) {
    if (date >= fromIso && date <= untilIso) trips.push(blankTrip(direction, date))
    if (date > untilIso) break
    date = addDays(date, gapAfter(direction))
    direction = nextDirection(direction)
  }
  return trips
}

function withUniqueId(trips: Trip[], trip: Trip): Trip {
  let id = trip.id
  let n = 2
  while (trips.some((item) => item.id === id)) {
    id = `${trip.id}:${n}`
    n += 1
  }
  return { ...trip, id }
}

export function editTripDate(trips: Trip[], id: string, newDate: string, untilIso: string): Trip[] {
  const idx = trips.findIndex((trip) => trip.id === id)
  if (idx < 0 || !isIso(newDate)) return trips
  const current = trips[idx]
  const out = trips.slice(0, idx)
  out.push(withUniqueId(out, { ...current, date: newDate, id: `${current.direction}:${newDate}` }))
  let direction = current.direction
  let date = newDate
  while (out.length < idx + 16) {
    date = addDays(date, gapAfter(direction))
    direction = nextDirection(direction)
    if (date > untilIso) break
    out.push(withUniqueId(out, blankTrip(direction, date)))
  }
  return out
}

export function defaultSettings(today = todayIso()): Settings {
  const referenceDate = addDays(today, -40)
  const referenceKind: ReferenceKind = "work"
  return {
    referenceDate,
    referenceKind,
    uae: "DXB",
    india: "COK",
    currency: "AED",
    rate: DEFAULT_RATE,
    trips: buildSchedule(referenceDate, referenceKind, today, addDays(today, 365)),
    baggage: false,
    nonstop: false,
    notified: {},
  }
}

function asBoolRecord(value: unknown): Record<string, boolean> {
  if (!value || typeof value !== "object") return {}
  const out: Record<string, boolean> = {}
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (typeof item === "boolean") out[key] = item
  }
  return out
}

export function sanitize(raw: unknown, today = todayIso()): Settings {
  const base = defaultSettings(today)
  if (!raw || typeof raw !== "object") return base
  const value = raw as Partial<Settings>
  const referenceKind: ReferenceKind = value.referenceKind === "break" ? "break" : "work"
  const referenceDate = typeof value.referenceDate === "string" && isIso(value.referenceDate) ? value.referenceDate : base.referenceDate
  const uae = typeof value.uae === "string" && isUae(value.uae) ? value.uae : base.uae
  const india = typeof value.india === "string" && INDIA_AIRPORTS.some((a) => a.code === value.india) ? value.india : base.india
  const currency: Currency = value.currency === "INR" ? "INR" : "AED"
  const rate = typeof value.rate === "number" && value.rate >= 5 && value.rate <= 60 ? Math.round(value.rate * 100) / 100 : DEFAULT_RATE
  const until = addDays(today, 365)
  let trips: Trip[] = []
  if (Array.isArray(value.trips)) {
    for (const item of value.trips) {
      if (!item || typeof item !== "object") continue
      const trip = item as Partial<Trip>
      if (trip.direction !== "to-india" && trip.direction !== "to-uae") continue
      if (typeof trip.date !== "string" || !isIso(trip.date)) continue
      if (trip.date < today) continue
      trips.push({
        id: typeof trip.id === "string" && trip.id ? trip.id : `${trip.direction}:${trip.date}`,
        date: trip.date,
        direction: trip.direction,
        targetAed: typeof trip.targetAed === "number" && trip.targetAed > 0 ? Math.round(trip.targetAed) : null,
        checks: asBoolRecord(trip.checks),
      })
    }
  }
  if (!trips.length) trips = buildSchedule(referenceDate, referenceKind, today, until)
  else {
    trips.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
    let guard = 0
    while (guard < 20 && trips[trips.length - 1] && trips[trips.length - 1].date < until) {
      const last = trips[trips.length - 1]
      const date = addDays(last.date, gapAfter(last.direction))
      if (date > until) break
      trips.push(blankTrip(nextDirection(last.direction), date))
      guard += 1
    }
  }
  const notified: Record<string, string> = {}
  if (value.notified && typeof value.notified === "object") {
    for (const [key, item] of Object.entries(value.notified)) {
      if (typeof item === "string" && isIso(item)) notified[key] = item
    }
  }
  return {
    referenceDate,
    referenceKind,
    uae,
    india,
    currency,
    rate,
    trips,
    baggage: Boolean(value.baggage),
    nonstop: Boolean(value.nonstop),
    notified,
  }
}

export function loadSettings(): Settings {
  const today = todayIso()
  if (typeof localStorage === "undefined") return defaultSettings(today)
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return defaultSettings(today)
    return sanitize(JSON.parse(raw), today)
  } catch {
    return defaultSettings(today)
  }
}

export function saveSettings(settings: Settings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
  } catch {
    /* private mode or a full disk — the screen still works this visit */
  }
}

function hashString(seed: string): number {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function unit(seed: string): number {
  return (hashString(seed) % 10000) / 10000
}

function indiaCode(origin: string, destination: string): string {
  if (isUae(origin)) return destination
  return origin
}

function gulfCode(origin: string, destination: string): string {
  if (isUae(origin)) return origin
  return destination
}

function nonstopPossible(origin: string, destination: string): boolean {
  const gulf = gulfCode(origin, destination)
  const india = indiaCode(origin, destination)
  if (gulf === "DXB" || gulf === "AUH") return NS_DXB.has(india)
  if (gulf === "SHJ") return NS_SHJ.has(india)
  if (gulf === "DWC") return NS_DWC.has(india)
  return false
}

function carrierPool(origin: string, destination: string): Carrier[] {
  const gulf = gulfCode(origin, destination)
  const india = indiaCode(origin, destination)
  const codes: string[] = []
  if (gulf === "DXB") codes.push("EK", "FZ", "6E", "IX", "AI")
  else if (gulf === "AUH") codes.push("EY", "IX", "6E", "AI", "QP")
  else if (gulf === "SHJ") codes.push("G9", "IX", "6E")
  else if (gulf === "DWC") codes.push("FZ", "6E", "EK")
  else codes.push("G9", "FZ", "6E")
  if (["COK", "CCJ", "TRV", "CNN", "IXE"].includes(india)) codes.unshift("IX", "6E")
  if (["DEL", "BOM", "BLR", "HYD", "MAA"].includes(india)) codes.push("AI", "6E", "QP", "SG")
  const seen = new Set<string>()
  const pool: Carrier[] = []
  for (const code of codes) {
    if (seen.has(code) || !CARRIERS[code]) continue
    seen.add(code)
    pool.push(CARRIERS[code])
  }
  return pool.length ? pool : [CARRIERS.IX]
}

function preferredStops(siteId: string, salt: number, canNonstop: boolean, nonstopOnly: boolean): number | null {
  if (nonstopOnly) return canNonstop ? 0 : null
  if (!canNonstop) return 1
  if (siteId === "sky" || siteId === "cleartrip") return salt % 3 === 0 ? 0 : 1
  if (siteId === "goibibo") return salt % 2 === 0 ? 0 : 1
  return 0
}

function blockMinutes(origin: string, destination: string, stops: number, salt: number): number {
  const base = (INDIA_BLOCK[indiaCode(origin, destination)] ?? 260) + (GULF_EXTRA[gulfCode(origin, destination)] ?? 15)
  if (stops === 0) return base
  return base + 150 + (salt % 90)
}

function addMinutes(hhmm: string, mins: number): { time: string; plus: number } {
  const [h, m] = hhmm.split(":").map(Number)
  const total = h * 60 + m + mins
  const plus = Math.floor(total / 1440)
  const mod = ((total % 1440) + 1440) % 1440
  return {
    time: `${String(Math.floor(mod / 60)).padStart(2, "0")}:${String(mod % 60).padStart(2, "0")}`,
    plus,
  }
}

function leadFactor(daysOut: number): number {
  if (daysOut > 120) return 1.06
  if (daysOut > 60) return 1
  if (daysOut > 28) return 0.96
  if (daysOut > 14) return 0.98
  if (daysOut > 7) return 1.03
  if (daysOut > 3) return 1.1
  return 1.2
}

function viaCity(origin: string, destination: string, salt: number): string {
  const candidates = ["DXB", "BOM", "DEL", "AUH", "SHJ"].filter((code) => code !== origin && code !== destination)
  const code = candidates[salt % candidates.length] ?? "DXB"
  return cityOf(code)
}

function fareAed(input: {
  origin: string
  destination: string
  departDate: string
  observedOn: string
  siteBias: number
  siteId: string
  carrier: Carrier
  stops: number
  baggageKg: number
}): number {
  const depart = parseISO(input.departDate)
  const block = (INDIA_BLOCK[indiaCode(input.origin, input.destination)] ?? 260) + (GULF_EXTRA[gulfCode(input.origin, input.destination)] ?? 15)
  let price = (310 + block * 1.05) * SEASON[depart.getMonth()] * DOW[depart.getDay()]
  price *= input.siteBias
  price *= 0.94 + unit(`${input.origin}|${input.destination}|${input.departDate}|${input.siteId}|${input.carrier.code}`) * 0.12
  price *= input.stops === 0 ? 1.08 : 0.9
  if (input.baggageKg < 20) price *= 0.82
  else if (input.carrier.bag < 20) price *= 1.04
  const thin = ["RKT", "FJR", "AAN", "DWC"].includes(gulfCode(input.origin, input.destination))
  if (thin) price *= 1.12
  const secondary = ["IXB", "IXZ", "SXR", "DED", "IXJ", "RPR", "PAT", "GAU", "IXR", "VTZ", "NAG", "IDR", "BBI", "STV"]
  if (secondary.includes(indiaCode(input.origin, input.destination))) price *= 1.1
  if (input.carrier.code === "EK" || input.carrier.code === "EY") price *= 1.18
  const daysOut = daysBetween(input.observedOn, input.departDate)
  price *= leadFactor(Math.max(0, daysOut))
  price *= 0.95 + unit(`${input.observedOn}|${input.departDate}|${input.siteId}|${input.carrier.code}|${input.stops}|${input.baggageKg}`) * 0.1
  const rounded = Math.round(price / 5) * 5
  return Math.min(3200, Math.max(189, rounded))
}

/** Modeled fares. Deterministic for a route, date and observation day. */
export function quoteFlights(query: FlightQuery): FlightQuote[] {
  if (!query.origin || !query.destination || !isIso(query.departDate)) return []
  if (query.origin === query.destination) return []
  const observedOn = query.observedOn && isIso(query.observedOn) ? query.observedOn : todayIso()
  const canNonstop = nonstopPossible(query.origin, query.destination)
  const pool = carrierPool(query.origin, query.destination)
  const quotes: FlightQuote[] = []
  for (const site of SITES) {
    const salt = hashString(`${query.origin}|${query.destination}|${query.departDate}|${site.id}`)
    const stops = preferredStops(site.id, salt, canNonstop, query.nonstopOnly)
    if (stops == null) continue
    const carrier = pool[salt % pool.length]
    const baggageKg = query.baggageIncluded ? Math.max(20, carrier.bag) : carrier.bag >= 20 ? carrier.bag : 0
    const durationMin = blockMinutes(query.origin, query.destination, stops, salt)
    const depart = DEPARTURES[salt % DEPARTURES.length]
    const arrival = addMinutes(depart, durationMin)
    const priceAed = fareAed({
      origin: query.origin,
      destination: query.destination,
      departDate: query.departDate,
      observedOn,
      siteBias: site.bias,
      siteId: site.id,
      carrier,
      stops,
      baggageKg,
    })
    const previousAed = fareAed({
      origin: query.origin,
      destination: query.destination,
      departDate: query.departDate,
      observedOn: addDays(observedOn, -1),
      siteBias: site.bias,
      siteId: site.id,
      carrier,
      stops,
      baggageKg,
    })
    quotes.push({
      id: `${site.id}-${carrier.code}-${query.departDate}-${stops}-${baggageKg}`,
      site: site.name,
      airline: carrier.name,
      flight: `${carrier.code} ${100 + (salt % 860)}`,
      depart,
      arrive: arrival.time,
      arrivePlus: arrival.plus,
      durationMin,
      stops,
      via: stops > 0 ? viaCity(query.origin, query.destination, salt) : null,
      baggageKg,
      priceAed,
      previousAed,
    })
  }
  quotes.sort((a, b) => a.priceAed - b.priceAed || a.stops - b.stops || a.site.localeCompare(b.site))
  return quotes
}

export function lowestPrice(quotes: FlightQuote[]): number | null {
  if (!quotes.length) return null
  return quotes[0].priceAed
}

/**
 * Plug a live provider in here. The screen calls this for the open travel day
 * and falls back to `quoteFlights` if it throws.
 */
export async function fetchFlightQuotes(query: FlightQuery): Promise<FlightQuote[]> {
  return quoteFlights(query)
}

export function checkInNote(departDate: string, today: string, departTime: string | null) {
  const n = daysBetween(today, departDate)
  const time = departTime ?? "the scheduled"
  const opens = formatFull(addDays(departDate, -1))
  if (n < 0) {
    return { tone: "later" as const, text: "This departure has passed. Web check-in is closed." }
  }
  if (n === 0) {
    return {
      tone: "now" as const,
      text: `Web check-in should be open now. Most UAE–India airlines close it 60–90 minutes before the ${time} departure. Finish it before you leave for the airport.`,
    }
  }
  if (n === 1) {
    return {
      tone: "soon" as const,
      text: `Web check-in opens today, 24 hours before the ${time} departure. Keep your passport and PNR with you.`,
    }
  }
  return {
    tone: "later" as const,
    text: `Web check-in opens 24 hours before departure — ${opens}, at ${time}. Doing it the evening before is calmer than the airport queue.`,
  }
}

export function bookingHint(prices: number[]): string {
  if (prices.length < 2) return "Not enough days to compare yet."
  const today = prices[prices.length - 1]
  const min = Math.min(...prices)
  const max = Math.max(...prices)
  if (min === max) return "The fare has not moved in the last 7 days."
  if (today === min) return "Today is the lowest point in the last 7 days. A solid moment to book if this date is fixed."
  if (today === max) return "Today is the high of the last 7 days. Waiting may help if you can shift a day or two."
  if (today <= (min + max) / 2) return "In the lower half of the week. Reasonable to book if a neighbor day is not clearly cheaper."
  return "Above the middle of the last 7 days. Check the three days either side before you commit."
}

export type ObservedFare = { date: string; priceAed: number | null }

export function historyFor(query: Omit<FlightQuery, "observedOn">, today: string): ObservedFare[] {
  const days: ObservedFare[] = []
  for (let i = 6; i >= 0; i--) {
    const date = addDays(today, -i)
    const quotes = quoteFlights({ ...query, observedOn: date })
    days.push({ date, priceAed: lowestPrice(quotes) })
  }
  return days
}

export function flexDays(center: string): string[] {
  return [-3, -2, -1, 0, 1, 2, 3].map((offset) => addDays(center, offset))
}
