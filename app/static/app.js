const REFRESH_MS = 60_000;
const EARLIER_STOPS_SHOWN = 2;
const POPULAR = [
  ["12951", "Mumbai Central - New Delhi Rajdhani Express"],
  ["22436", "New Delhi - Varanasi Vande Bharat Express"],
  ["12627", "Karnataka SF Express"],
  ["12301", "Howrah - New Delhi Rajdhani Express"],
  ["12123", "Mumbai CSMT - Pune Deccan Queen"],
  ["12621", "Tamil Nadu SF Express"],
];

const $ = (id) => document.getElementById(id);
const view = { number: null, date: null, status: null, loadedAt: 0, showEarlier: false };
let request = null;

const present = (children) =>
  children.flat().filter((child) => child !== null && child !== undefined && child !== false && child !== "");

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || value === false) continue;
    if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else if (key === "class") node.className = value;
    else node.setAttribute(key, value === true ? "" : value);
  }
  node.append(...present(children));
  return node;
}

// Times arrive as IST strings, so slicing keeps them in IST wherever the viewer is.
const clock = (iso) => (iso ? iso.slice(11, 16) : "");

function dateLabel(isoDate, options = { weekday: "short", day: "numeric", month: "short" }) {
  return new Date(`${isoDate}T00:00:00Z`).toLocaleDateString("en-IN", { ...options, timeZone: "UTC" });
}

function duration(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours && `${hours} h`, (rest || !hours) && `${rest} min`].filter(Boolean).join(" ");
}

function delayLabel(minutes) {
  if (minutes > 0) return `${duration(minutes)} late`;
  if (minutes < 0) return `${duration(-minutes)} early`;
  return "On time";
}

function ago(iso) {
  const minutes = Math.max(0, Math.round((Date.now() - new Date(iso)) / 60_000));
  return minutes < 1 ? "just now" : `${duration(minutes)} ago`;
}

async function getJson(url, signal) {
  let response;
  try {
    response = await fetch(url, { signal });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error("Could not reach the server. Check your connection and try again.");
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(typeof body?.detail === "string" ? body.detail : "Something went wrong. Please try again.");
  }
  return body;
}

/* Saved and recent trains */

function readList(key) {
  try {
    const list = JSON.parse(localStorage.getItem(key));
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function writeList(key, list) {
  try {
    localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // Private browsing can refuse storage; tracking still works without it.
  }
}

const isSaved = (number) => readList("saved").some(([saved]) => saved === number);

function toggleSaved({ number, name }) {
  const others = readList("saved").filter(([saved]) => saved !== number);
  writeList("saved", isSaved(number) ? others : [[number, name], ...others]);
}

function remember({ number, name }) {
  const others = readList("recent").filter(([recent]) => recent !== number);
  writeList("recent", [[number, name], ...others].slice(0, 6));
}

/* Home */

function trainLine(number, name, route) {
  return [el("b", {}, number), el("span", {}, name), route && el("small", {}, route)];
}

function renderHome() {
  const group = (title, trains) =>
    trains.length > 0 && [
      el("h2", {}, title),
      el("div", { class: "cards" }, trains.map(([number, name]) =>
        el("button", { type: "button", class: "train-line", onclick: () => open(number) }, trainLine(number, name)))),
    ];
  const saved = readList("saved");
  const recent = readList("recent").filter(([number]) => !saved.some(([other]) => other === number));
  $("home").replaceChildren(...present([
    el("h1", {}, "Where is my train?"),
    el("p", {}, "Search by train number or name to see where it is now, how late it is and when it reaches each station."),
    group("Saved trains", saved),
    group("Recent trains", recent),
    group("Popular trains", POPULAR),
  ]));
}

/* Train view */

function headline(status) {
  const { state, position, stops } = status;
  if (state === "running") {
    const verb = { at: "At", departed: "Left", passed: "Passed" }[position.kind];
    return `${verb} ${position.station.name}`;
  }
  if (state === "arrived") return `Reached ${position.station.name}`;
  if (state === "cancelled") return "Cancelled";
  if (state === "not_running") return "Does not run on this day";
  const departure = stops[0]?.departure;
  return departure ? `Starts at ${clock(departure)}` : "Not started yet";
}

function detail(status) {
  const { state, position, run_days: runDays, source } = status;
  if (state === "running") {
    const ahead = position.ahead_km > 0 ? `, now about ${position.ahead_km} km further on` : "";
    const verb = position.kind === "at" ? "Arrived" : "";
    return `${verb} at ${position.time}${ahead}`.trim();
  }
  if (state === "arrived") return `at ${position.time}`;
  if (state === "not_running") return `Runs on ${runDays.map((d) => d[0] + d.slice(1).toLowerCase()).join(", ")}`;
  if (state === "cancelled") return status.message;
  return `from ${source.name}, ${dateLabel(status.start_date)}`;
}

function nextStopText(stop, position) {
  const time = stop.actual_arrival || stop.arrival;
  const distance = Math.max(0, stop.km - position.km);
  return [
    "Next stop ", el("b", {}, stop.name),
    `, ${distance} km away, expected ${clock(time)}`,
    stop.delay === null ? "" : ` (${delayLabel(stop.delay).toLowerCase()})`,
  ];
}

function renderBoard(status) {
  const { position, delay, next_stop: next, total_km: total } = status;
  const saved = isSaved(status.number);
  const share = position && total ? Math.min(100, (position.km / total) * 100) : 0;
  $("board").replaceChildren(...present([
    el("div", { class: "board-head" },
      el("h1", {}, `${status.number} ${status.name}`),
      el("div", { class: "board-actions" },
        el("button", { type: "button", "aria-pressed": String(saved), onclick: () => { toggleSaved(status); renderBoard(status); } }, saved ? "Saved" : "Save"),
        el("button", { type: "button", onclick: () => load() }, "Refresh"))),
    el("p", { class: "headline" }, headline(status)),
    el("p", {},
      position && el("span", { class: `delay ${delay > 0 ? "late" : "ontime"}` }, delayLabel(delay)),
      detail(status)),
    next && el("p", {}, nextStopText(next, position)),
    status.alert && el("p", {}, el("b", {}, status.alert)),
    el("div", { class: "progress" },
      el("div", { class: "bar" }, el("span", { style: `width:${share}%` }), position && el("i", { style: `left:${share}%` })),
      el("div", { class: "ends" },
        el("span", {}, status.source.name),
        el("span", {}, position ? `${Math.round(position.km)} of ${total} km` : total ? `${total} km` : ""),
        el("span", {}, status.destination.name))),
    status.updated_at && status.state === "running" && el("p", { class: "updated" },
      status.stale
        ? `No new report for ${ago(status.updated_at).replace(" ago", "")}. The train may have moved since.`
        : `Reported ${ago(status.updated_at)}. Refreshes every minute.`),
  ]));
}

function renderDates(status) {
  $("dates").replaceChildren(
    el("span", { class: "dates-label" }, "Started on"),
    ...status.dates.map(({ date, runs }, index) =>
      el("button", {
        type: "button",
        disabled: !runs && date !== status.start_date,
        title: runs ? null : "Does not run on this day",
        "aria-pressed": String(date === status.start_date),
        onclick: () => open(status.number, date),
      }, ["Today", "Yesterday"][index] ?? dateLabel(date))),
  );
}

function timeCell(kind, label, planned, actual) {
  if (!planned) return null;
  const late = actual && actual > planned;
  return el("span", { class: `times ${kind}` },
    el("span", { class: "label" }, label),
    el("span", { class: actual ? (late ? "late-text" : "ontime-text") : null }, clock(actual || planned)),
    late && el("span", { class: "planned" }, el("s", {}, clock(planned))));
}

function stopNote(stop) {
  if (stop.status === "skipped") return "Not served, train diverted";
  if (stop.status === "unreported") return "No report";
  return stop.delay === null ? null : delayLabel(stop.delay);
}

function stopRow(stop, index, count) {
  const meta = [stop.platform ? `Platform ${stop.platform}` : null, `${stop.km} km`, stopNote(stop)];
  const edge = index === 0 ? "first" : index === count - 1 ? "last" : "";
  return el("li", { class: `stop ${stop.status} ${edge}`, "aria-current": stop.status === "at" ? "location" : null },
    el("span", { class: "name" }, `${stop.name} `, el("small", {}, stop.code)),
    el("span", { class: "meta" }, meta.filter(Boolean).join(" · ")),
    timeCell("arr", "Arrives", stop.arrival, stop.actual_arrival),
    timeCell("dep", "Departs", stop.departure, stop.actual_departure));
}

function renderStops(status) {
  const { stops, position, state } = status;
  const firstAhead = stops.findIndex((stop) => stop.status === "at" || stop.status === "upcoming");
  const hidden = state === "running" && !view.showEarlier ? Math.max(0, firstAhead - EARLIER_STOPS_SHOWN) : 0;
  const rows = [];
  let day = null;
  if (hidden > 1) {
    rows.push(el("li", {}, el("button", {
      type: "button",
      class: "earlier",
      onclick: () => { view.showEarlier = true; renderStops(status); },
    }, `Show ${hidden} earlier stations`)));
  }
  stops.forEach((stop, index) => {
    if (hidden > 1 && index < hidden) return;
    if (state === "running" && index === firstAhead && stop.status === "upcoming") {
      rows.push(el("li", { class: "here", "aria-current": "location" },
        el("span", {}, `Train is near ${position.station.name}`)));
    }
    const stopDay = (stop.arrival || stop.departure).slice(0, 10);
    if (stopDay !== day) {
      day = stopDay;
      rows.push(el("li", { class: "day" }, dateLabel(day)));
    }
    rows.push(stopRow(stop, index, stops.length));
  });
  $("stops").replaceChildren(...rows);
}

/* Map */

const map = { leaflet: null, layers: null, fitted: null };

function renderMap(status) {
  const { track, position, stops } = status;
  const panel = document.querySelector(".map-panel");
  panel.hidden = !window.L || track.length < 2;
  if (panel.hidden) return;

  if (!map.leaflet) {
    map.leaflet = L.map("map", { scrollWheelZoom: false });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 18,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map.leaflet);
    map.layers = L.layerGroup().addTo(map.leaflet);
  }
  map.layers.clearLayers();

  const points = track.map(([lat, lng]) => [lat, lng]);
  const covered = position ? track.filter(([, , km]) => km <= position.km).map(([lat, lng]) => [lat, lng]) : [];
  if (position?.point) covered.push(position.point);
  L.polyline(points, { color: "#6b7280", weight: 4, opacity: 0.8 }).addTo(map.layers);
  L.polyline(covered, { color: "#1f5fbf", weight: 5 }).addTo(map.layers);

  const byKm = new Map(track.map((point) => [Math.round(point[2]), point]));
  for (const stop of stops) {
    const point = byKm.get(stop.km);
    if (!point) continue;
    L.circleMarker([point[0], point[1]], { radius: 5, color: "#16181d", weight: 2, fillColor: "#fff", fillOpacity: 1 })
      .bindTooltip(el("span", {}, `${stop.name} ${clock(stop.actual_arrival || stop.arrival || stop.departure)}`))
      .addTo(map.layers);
  }
  if (position?.point) {
    L.circleMarker(position.point, { radius: 10, color: "#16181d", weight: 4, fillColor: "#ffcb05", fillOpacity: 1 })
      .bindTooltip(el("span", {}, headline(status)))
      .addTo(map.layers);
  }

  const run = `${status.number} ${status.start_date}`;
  map.leaflet.invalidateSize();
  if (map.fitted !== run) {
    map.leaflet.fitBounds(L.latLngBounds(points), { padding: [24, 24] });
    map.fitted = run;
  }
}

/* Loading and navigation */

function show(section) {
  for (const id of ["home", "loading", "train"]) $(id).hidden = id !== section;
}

function notify(message) {
  $("notice").textContent = message || "";
  $("notice").hidden = !message;
}

async function load() {
  request?.abort();
  request = new AbortController();
  const { signal } = request;
  const { number, date } = view;
  if (!view.status) show("loading");
  try {
    const status = await getJson(`api/trains/${number}/status${date ? `?date=${date}` : ""}`, signal);
    view.status = status;
    view.loadedAt = Date.now();
    notify();
    document.title = `${status.number} ${headline(status)} | Live Train Status`;
    remember(status);
    show("train");
    renderBoard(status);
    renderDates(status);
    renderStops(status);
    renderMap(status);
  } catch (error) {
    if (error.name === "AbortError") return;
    notify(view.status ? `Could not refresh. Showing the last status. ${error.message}` : error.message);
    view.loadedAt = Date.now();
    if (!view.status) {
      renderHome();
      show("home");
    }
  }
}

function route() {
  const params = new URLSearchParams(location.search);
  const number = params.get("train");
  request?.abort();
  Object.assign(view, { number, date: params.get("date"), status: null, showEarlier: false });
  $("search").value = "";
  closeSuggestions();
  notify();
  document.title = "Live Train Status";
  if (number) {
    load();
  } else {
    renderHome();
    show("home");
  }
}

function open(number, date) {
  const params = new URLSearchParams({ train: number, ...(date && { date }) });
  history.pushState(null, "", `?${params}`);
  route();
  window.scrollTo(0, 0);
}

function refreshIfDue() {
  const live = ["running", "not_started"].includes(view.status?.state);
  if (live && !document.hidden && Date.now() - view.loadedAt >= REFRESH_MS) load();
}

/* Search */

const search = { timer: null, request: null, active: -1 };

function clearSelection() {
  clearTimeout(search.timer);
  search.request?.abort();
  search.active = -1;
  $("suggestions").querySelector('[aria-selected="true"]')?.setAttribute("aria-selected", "false");
  $("search").removeAttribute("aria-activedescendant");
}

function closeSuggestions() {
  clearSelection();
  $("suggestions").hidden = true;
  $("search").setAttribute("aria-expanded", "false");
}

function showSuggestions(items) {
  $("suggestions").replaceChildren(...items);
  $("suggestions").hidden = false;
  $("search").setAttribute("aria-expanded", "true");
}

async function suggest() {
  const query = $("search").value.trim();
  search.request?.abort();
  if (query.length < 3) return closeSuggestions();
  search.request = new AbortController();
  try {
    const trains = await getJson(`api/search?q=${encodeURIComponent(query)}`, search.request.signal);
    search.active = -1;
    showSuggestions(trains.length
      ? trains.map((train, index) => el("li", {
          id: `option-${index}`,
          role: "option",
          "aria-selected": "false",
          class: "train-line",
          "data-number": train.number,
          onmousedown: (event) => event.preventDefault(),
          onclick: () => open(train.number),
        }, trainLine(train.number, train.name, `${train.source.name} to ${train.destination.name}`)))
      : [el("li", { class: "empty" }, "No trains match. Try the 5-digit number.")]);
  } catch (error) {
    if (error.name !== "AbortError") showSuggestions([el("li", { class: "empty" }, error.message)]);
  }
}

function moveSelection(step) {
  const options = [...$("suggestions").querySelectorAll("[role=option]")];
  if (!options.length) return;
  search.active = (search.active + step + options.length) % options.length;
  options.forEach((option, index) => option.setAttribute("aria-selected", String(index === search.active)));
  options[search.active].scrollIntoView({ block: "nearest" });
  $("search").setAttribute("aria-activedescendant", options[search.active].id);
}

$("search").addEventListener("input", () => {
  clearSelection();
  search.timer = setTimeout(suggest, 250);
});
$("search").addEventListener("keydown", (event) => {
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    moveSelection(event.key === "ArrowDown" ? 1 : -1);
  } else if (event.key === "Escape") {
    closeSuggestions();
  }
});
$("search").addEventListener("blur", closeSuggestions);
$("search-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const query = $("search").value.trim();
  const chosen = $("suggestions").querySelector('[aria-selected="true"]');
  if (chosen) return open(chosen.dataset.number);
  if (/^\d{5}$/.test(query)) return open(query);
  $("search").focus();
  if (query.length < 3) return showSuggestions([el("li", { class: "empty" }, "Type at least 3 letters or digits.")]);
  await suggest();
});

window.addEventListener("popstate", route);
document.addEventListener("visibilitychange", refreshIfDue);
setInterval(refreshIfDue, 5_000);
document.addEventListener("DOMContentLoaded", route, { once: true });
