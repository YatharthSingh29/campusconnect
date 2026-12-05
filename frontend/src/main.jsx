import { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

const API_BASE_URL = "https://campusconnect-6gcm.onrender.com";

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(body?.error || `Request failed (${response.status})`);
  return body;
}

function readableStatus(status) {
  return status ? status.replace(/[_-]/g, " ") : "open";
}

function eventInitial(title = "") {
  return title.trim().charAt(0).toUpperCase() || "E";
}

const roles = {
  user: {
    label: "User",
    browseLabel: "Discover events",
    registrationsLabel: "My registrations",
    eyebrow: "CAMPUSCONNECT / USER",
    discoverTitle: "Discover campus events",
    registrationsTitle: "My registrations",
    description: "Browse, inspect, and register for live events—no sign-in required.",
  },
  organizer: {
    label: "Organizer",
    browseLabel: "Event catalogue",
    registrationsLabel: "Attendee registrations",
    eyebrow: "CAMPUSCONNECT / ORGANIZER",
    discoverTitle: "Manage your campus events",
    registrationsTitle: "Review event registrations",
    description: "Use the catalogue to inspect events and their attendee lists.",
  },
  admin: {
    label: "Admin",
    browseLabel: "All events",
    registrationsLabel: "Registration records",
    eyebrow: "CAMPUSCONNECT / ADMIN",
    discoverTitle: "Campus event oversight",
    registrationsTitle: "Registration records",
    description: "Review event activity and registration records across campus.",
  },
};

function App() {
  const [events, setEvents] = useState([]);
  const [view, setView] = useState("discover");
  const [role, setRole] = useState("user");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [registrationEvent, setRegistrationEvent] = useState(null);
  const [userId, setUserId] = useState("");
  const [myRegistrations, setMyRegistrations] = useState([]);
  const [attendees, setAttendees] = useState([]);
  const [modalLoading, setModalLoading] = useState(false);
  const [notice, setNotice] = useState("");

  const loadEvents = async () => {
    setLoading(true);
    setError("");
    try {
      setEvents(await request("/api/events"));
    } catch (reason) {
      setError(`Could not load events from the CampusConnect API. ${reason.message}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadEvents(); }, []);

  const visibleEvents = useMemo(() => events.filter((event) => {
    const matchesQuery = event.title?.toLowerCase().includes(query.trim().toLowerCase());
    const matchesStatus = status === "all" || event.status === status;
    return matchesQuery && matchesStatus;
  }), [events, query, status]);

  const openEvent = async (eventId) => {
    setModalLoading(true);
    setSelectedEvent(null);
    setAttendees([]);
    try {
      const [event, eventAttendees] = await Promise.all([
        request(`/api/events/${eventId}`),
        request(`/api/events/${eventId}/registrations`),
      ]);
      setSelectedEvent(event);
      setAttendees(eventAttendees);
    } catch (reason) {
      setNotice(reason.message);
    } finally {
      setModalLoading(false);
    }
  };

  const loadMyRegistrations = async () => {
    if (!userId.trim()) {
      setNotice("Enter a user UUID to view that user's registrations.");
      return;
    }
    setModalLoading(true);
    try {
      setMyRegistrations(await request(`/api/me/registrations?user_id=${encodeURIComponent(userId.trim())}`));
    } catch (reason) {
      setMyRegistrations([]);
      setNotice(reason.message);
    } finally {
      setModalLoading(false);
    }
  };

  const register = async () => {
    if (!userId.trim() || !registrationEvent) {
      setNotice("A user UUID is required to create a registration.");
      return;
    }
    setModalLoading(true);
    try {
      await request("/api/registrations", {
        method: "POST",
        body: JSON.stringify({ user_id: userId.trim(), event_id: registrationEvent.id }),
      });
      setRegistrationEvent(null);
      setNotice("Registration created successfully.");
      await Promise.all([loadEvents(), loadMyRegistrations()]);
    } catch (reason) {
      setNotice(reason.message);
    } finally {
      setModalLoading(false);
    }
  };

  const roleDetails = roles[role];
  const title = view === "mine" ? roleDetails.registrationsTitle : roleDetails.discoverTitle;

  return (
    <div className="app-shell">
      <header className="topbar">
        <button className="brand" onClick={() => setView("discover")}><span className="brand-mark">⌘</span>UniLoop</button>
        <nav aria-label="Primary navigation">
          {role === "user" ? <><button className={view === "discover" ? "nav-active" : ""} onClick={() => setView("discover")}>{roleDetails.browseLabel}</button><button className={view === "mine" ? "nav-active" : ""} onClick={() => setView("mine")}>{roleDetails.registrationsLabel}</button></> : <span className="role-nav-label">{role === "organizer" ? "Organizer Studio" : "Admin Reports"}</span>}
        </nav>
        <label className="role-switcher"><span>Viewing as</span><select value={role} onChange={(e) => { setRole(e.target.value); setView("discover"); }} aria-label="Select account role">{Object.entries(roles).map(([value, details]) => <option key={value} value={value}>{details.label}</option>)}</select></label>
        <label className="identity-input"><span>Database user ID</span><input value={userId} onChange={(e) => setUserId(e.target.value)} placeholder="Paste UUID" aria-label="User UUID" /></label>
      </header>

      <main>
        {role === "organizer" ? <OrganizerStudio events={events} loading={loading} onInspect={openEvent} /> : role === "admin" ? <AdminDashboard events={events} loading={loading} /> : <>
        <section className="page-heading">
          <div><p className="eyebrow">{roleDetails.eyebrow}</p><h1>{title}</h1><p>{roleDetails.description}</p></div>
          <button className="outline-button" onClick={loadEvents} disabled={loading}>↻ Refresh</button>
        </section>

        {notice && <div className="notice" role="status">{notice}<button onClick={() => setNotice("")} aria-label="Dismiss">×</button></div>}
        {error && <div className="error-panel"><strong>Connection unavailable</strong><span>{error}</span><button onClick={loadEvents}>Try again</button></div>}

        {view === "discover" ? <>
          <section className="toolbar" aria-label="Search and filters">
            <label className="search"><span>⌕</span><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search events..." /></label>
            <div className="filters">{["all", "open", "closed", "completed"].map((item) => <button key={item} className={status === item ? "filter active" : "filter"} onClick={() => setStatus(item)}>{item === "all" ? "All events" : readableStatus(item)}</button>)}</div>
          </section>
          <section className="featured" aria-label="Featured event">
            <div className="featured-art"><span>{eventInitial(visibleEvents[0]?.title)}</span></div>
            <div className="featured-body"><p className="eyebrow">FEATURED EVENT</p><h2>{visibleEvents[0]?.title || "Campus events"}</h2><p>{visibleEvents[0] ? `${readableStatus(visibleEvents[0].status)} · Capacity ${visibleEvents[0].capacity ?? "not set"}` : "Events from the connected API will appear here."}</p><button className="primary-button" disabled={!visibleEvents[0]} onClick={() => openEvent(visibleEvents[0].id)}>View details <span>→</span></button></div>
          </section>
          <section className="events-section"><div className="section-title"><h2>Upcoming events</h2><span>{visibleEvents.length} shown</span></div>{loading ? <div className="loading">Loading events…</div> : <div className="event-grid">{visibleEvents.map((event) => <EventCard key={event.id} event={event} onDetails={() => openEvent(event.id)} onRegister={() => setRegistrationEvent(event)} />)}</div>}{!loading && !error && visibleEvents.length === 0 && <div className="empty">No events match your search.</div>}</section>
        </> : <section className="registrations-page"><div className="registration-controls"><div><h2>Registration lookup</h2><p>Enter a database user UUID above, then load their event schedule.</p></div><button className="primary-button" onClick={loadMyRegistrations} disabled={modalLoading}>Load registrations</button></div>{modalLoading ? <div className="loading">Loading registrations…</div> : <div className="registration-list">{myRegistrations.map((registration) => <article className="registration-card" key={registration.id}><span className="event-icon">{eventInitial(registration.events?.title)}</span><div><h3>{registration.events?.title || "Event registration"}</h3><p>Registered {registration.created_at ? new Date(registration.created_at).toLocaleDateString() : "recently"}</p></div><span className="status-pill">{readableStatus(registration.events?.status)}</span></article>)}{myRegistrations.length === 0 && <div className="empty">No registrations have been loaded yet.</div>}</div>}</section>}
        </>}
      </main>

      {selectedEvent && <div className="modal-backdrop" onMouseDown={() => setSelectedEvent(null)}><section className="modal" onMouseDown={(e) => e.stopPropagation()}><button className="close" onClick={() => setSelectedEvent(null)}>×</button><p className="eyebrow">EVENT DETAILS</p><h2>{selectedEvent.title}</h2><div className="detail-metrics"><div><span>Status</span><b>{readableStatus(selectedEvent.status)}</b></div><div><span>Capacity</span><b>{selectedEvent.capacity ?? "Not set"}</b></div><div><span>Attendees</span><b>{attendees.length}</b></div></div><div className="attendee-block"><h3>Attendee list</h3>{attendees.length ? <ul>{attendees.map((entry) => <li key={entry.id}>{entry.users?.email || entry.user_id}<small>{entry.users?.role || "member"}</small></li>)}</ul> : <p>No registrations yet.</p>}</div><button className="primary-button full" onClick={() => { setRegistrationEvent(selectedEvent); setSelectedEvent(null); }}>Register for this event <span>→</span></button></section></div>}

      {registrationEvent && <div className="modal-backdrop" onMouseDown={() => setRegistrationEvent(null)}><section className="modal small-modal" onMouseDown={(e) => e.stopPropagation()}><button className="close" onClick={() => setRegistrationEvent(null)}>×</button><p className="eyebrow">CREATE REGISTRATION</p><h2>{registrationEvent.title}</h2><label className="form-field">User UUID<input value={userId} onChange={(e) => setUserId(e.target.value)} placeholder="00000000-0000-0000-0000-000000000000" /></label><p className="helper">This public API does not use accounts or authorization. The UUID is sent only as the registration’s <code>user_id</code>.</p><button className="primary-button full" disabled={modalLoading} onClick={register}>{modalLoading ? "Creating…" : "Confirm registration"}</button></section></div>}
      <footer>UniLoop · Connected only to <code>campusconnect-6gcm.onrender.com</code></footer>
    </div>
  );
}

function StitchOrganizerMock({ events, loading, onNotice }) {
  const submitEvent = (event) => {
    event.preventDefault();
    onNotice("Your event draft is ready. Add a POST /api/events endpoint to publish it.");
  };

  return <div className="role-page organizer-page">
    <section className="role-heading"><div><p className="eyebrow">CAMPUSCONNECT / ORGANIZER</p><h1>Create Campus Event</h1><p>Publish an event to the UniLoop feed under your active organizer ID.</p></div><span className="role-badge organizer-badge">Organizer mode</span></section>
    <section className="studio-grid">
      <form className="studio-form" onSubmit={submitEvent}><div className="form-title"><h2>Event details</h2><p>Give students the details they need to join.</p></div><label className="form-field">Event title<input required name="title" placeholder="e.g. Campus Design Jam" /></label><div className="form-columns"><label className="form-field">Date<input required type="date" name="date" /></label><label className="form-field">Start time<input required type="time" name="time" /></label></div><div className="form-columns"><label className="form-field">Venue<input required name="venue" placeholder="Innovation Hall" /></label><label className="form-field">Capacity<input required type="number" min="1" name="capacity" placeholder="100" /></label></div><label className="form-field">Description<textarea name="description" placeholder="Tell students what to expect..." rows="4" /></label><div className="form-actions"><button type="reset" className="text-button">Clear</button><button type="submit" className="primary-button">Publish event <span>→</span></button></div></form>
      <aside className="studio-aside"><p className="eyebrow">ORGANIZER WORKSPACE</p><h2>Ready to publish?</h2><p>Your event will be visible in the student event catalogue once published.</p><div className="organizer-stat"><span>Live events</span><strong>{events.filter((item) => item.status === "open").length}</strong></div><div className="organizer-stat"><span>Total events</span><strong>{events.length}</strong></div><small>This screen follows the Stitch Organizer Studio design.</small></aside>
    </section>
    <section className="role-list-section"><div className="section-title"><h2>Event catalogue</h2><span>{loading ? "Loading…" : `${events.length} total`}</span></div>{loading ? <div className="loading">Loading events…</div> : <div className="event-grid">{events.slice(0, 4).map((event) => <article className="event-card" key={event.id}><div className="event-banner"><span>{eventInitial(event.title)}</span><span className="status-pill">{readableStatus(event.status)}</span></div><div className="event-content"><h3>{event.title}</h3><p className="organizer">Capacity <code>{event.capacity ?? "not set"}</code></p></div></article>)}</div>}</section>
  </div>;
}

function OrganizerStudio({ events, loading, onInspect }) {
  return <div className="role-page organizer-page">
    <section className="role-heading"><div><p className="eyebrow">CAMPUSCONNECT / ORGANIZER</p><h1>Event attendee workspace</h1><p>Select an event to load its details and attendee list from the live API.</p></div><span className="role-badge organizer-badge">Organizer mode</span></section>
    <section className="studio-grid">
      <section className="studio-form"><div className="form-title"><h2>Live event feed</h2><p>Data source: <code>GET /api/events</code></p></div><div className="organizer-event-list">{loading ? <div className="loading">Loading events...</div> : events.map((event) => <article key={event.id} className="organizer-event"><div><span className="status-pill">{readableStatus(event.status)}</span><h3>{event.title}</h3><p><code>{event.organizer_id || "No organizer ID"}</code> · Capacity {event.capacity ?? "not set"}</p></div><button className="primary-button compact" onClick={() => onInspect(event.id)}>View attendees</button></article>)}{!loading && !events.length && <div className="empty">No events were returned by the API.</div>}</div></section>
      <aside className="studio-aside"><p className="eyebrow">LIVE ENDPOINTS</p><h2>Attendee access</h2><p>Each action loads the event record and all registrations for that event.</p><div className="organizer-stat"><span>Event details</span><strong>GET</strong></div><code>/api/events/:id</code><div className="organizer-stat"><span>Attendee list</span><strong>GET</strong></div><code>/api/events/:id/registrations</code><small>Event creation is unavailable because the supplied API has no <code>POST /api/events</code> endpoint.</small></aside>
    </section>
  </div>;
}

function AdminDashboard({ events, loading }) {
  const openEvents = events.filter((event) => event.status === "open");
  const organizers = new Set(events.map((event) => event.organizer_id).filter(Boolean));
  const totalCapacity = events.reduce((total, event) => total + (Number(event.capacity) || 0), 0);
  const [registrationCounts, setRegistrationCounts] = useState({});
  const [registrationLoading, setRegistrationLoading] = useState(false);

  useEffect(() => {
    if (!events.length) {
      setRegistrationCounts({});
      return undefined;
    }
    let active = true;
    setRegistrationLoading(true);
    Promise.all(events.map(async (event) => [event.id, (await request(`/api/events/${event.id}/registrations`)).length]))
      .then((entries) => { if (active) setRegistrationCounts(Object.fromEntries(entries)); })
      .catch(() => { if (active) setRegistrationCounts({}); })
      .finally(() => { if (active) setRegistrationLoading(false); });
    return () => { active = false; };
  }, [events]);

  const totalRegistrations = Object.values(registrationCounts).reduce((total, count) => total + count, 0);
  return <div className="role-page admin-page">
    <section className="role-heading"><div><p className="eyebrow">CAMPUSCONNECT / ADMIN</p><h1>Admin Reports &amp; Attendance</h1><p>Campus-wide event activity, organizers, and capacity at a glance.</p></div><span className="role-badge admin-badge">Admin mode</span></section>
    <section className="metric-grid"><Metric label="Total events" value={events.length} detail="Campus catalogue" /><Metric label="Open events" value={openEvents.length} detail="Currently accepting registrations" /><Metric label="Active organizers" value={organizers.size} detail="Across all events" /><Metric label="Total capacity" value={totalCapacity || "—"} detail="Available event places" /></section>
    <section className="admin-columns"><article className="admin-card"><div className="section-title"><h2>Events by status</h2><span>Live summary</span></div>{["open", "closed", "completed"].map((status) => { const count = events.filter((event) => event.status === status).length; const width = events.length ? Math.max((count / events.length) * 100, count ? 8 : 0) : 0; return <div className="status-bar" key={status}><div><span>{readableStatus(status)}</span><b>{count}</b></div><i><em style={{ width: `${width}%` }} /></i></div>; })}</article><article className="admin-card"><div className="section-title"><h2>Top organizers</h2><span>Event count</span></div>{[...organizers].slice(0, 4).map((organizer) => <div className="organizer-row" key={organizer}><code>{organizer}</code><b>{events.filter((event) => event.organizer_id === organizer).length} events</b></div>)}{!organizers.size && <div className="empty">No organizer records available.</div>}</article></section>
    <section className="report-table-wrap"><div className="section-title"><h2>Event attendance ledger</h2><span>{loading ? "Loading…" : "Live data"}</span></div><div className="report-table"><table><thead><tr><th>Event</th><th>Organizer</th><th>Status</th><th>Capacity</th></tr></thead><tbody>{events.map((event) => <tr key={event.id}><td>{event.title}</td><td><code>{event.organizer_id || "Campus team"}</code></td><td><span className="status-pill">{readableStatus(event.status)}</span></td><td>{event.capacity ?? "—"}</td></tr>)}</tbody></table>{!loading && !events.length && <div className="empty">No event data available.</div>}</div></section>
  </div>;
}

function Metric({ label, value, detail }) {
  return <article className="metric-card"><span>{label}</span><strong>{value}</strong><small>{detail}</small></article>;
}

function EventCard({ event, onDetails, onRegister }) {
  return <article className="event-card"><div className="event-banner"><span>{eventInitial(event.title)}</span><span className="status-pill">{readableStatus(event.status)}</span></div><div className="event-content"><h3>{event.title}</h3><p className="organizer">Organized by <code>{event.organizer_id || "Campus team"}</code></p><div className="capacity"><span>◉ {event.capacity ?? "—"} capacity</span><span>Event</span></div><div className="card-actions"><button className="text-button" onClick={onDetails}>Details</button><button className="primary-button compact" onClick={onRegister}>Register</button></div></div></article>;
}

createRoot(document.getElementById("root")).render(<App />);
