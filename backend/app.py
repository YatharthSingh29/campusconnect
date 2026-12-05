import os

from dotenv import load_dotenv
from flask import Flask, jsonify, request
from postgrest import APIError
from supabase import Client, create_client

load_dotenv()

app = Flask(__name__)
supabase: Client = create_client(
    os.environ.get("SUPABASE_URL"),
    os.environ.get("SUPABASE_PUBLISHABLE_KEY"),
)


@app.after_request
def add_cors_headers(response):
    """Allow browser clients hosted at any origin to call this API."""
    response.headers["Access-Control-Allow-Origin"] = "*"
    response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    response.headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization"
    return response


@app.errorhandler(APIError)
def handle_database_error(error):
    app.logger.error("Supabase request failed: %s", error.message)
    return jsonify({"error": error.message}), 500


def event_or_404(event_id):
    response = supabase.table("events").select("*").eq("id", event_id).execute()
    return response.data[0] if response.data else None


@app.get("/")
def index():
    return jsonify({"message": "Event registration API is running."})


@app.get("/api/events")
def list_events():
    """Browse all events."""
    return jsonify(supabase.table("events").select("*").execute().data)


@app.get("/api/events/<event_id>")
def get_event(event_id):
    """Return one event by its UUID."""
    event = event_or_404(event_id)
    if event is None:
        return jsonify({"error": "Event not found."}), 404
    return jsonify(event)


@app.post("/api/registrations")
def create_registration():
    """Create a registration from JSON: {"user_id": "...", "event_id": "..."}."""
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"error": "A JSON request body is required."}), 400

    user_id, event_id = payload.get("user_id"), payload.get("event_id")
    if not user_id or not event_id:
        return jsonify({"error": "user_id and event_id are required."}), 400

    event = event_or_404(event_id)
    if event is None:
        return jsonify({"error": "Event not found."}), 404

    user = supabase.table("users").select("id").eq("id", user_id).execute()
    if not user.data:
        return jsonify({"error": "User not found."}), 404

    existing = (
        supabase.table("registrations").select("id").eq("user_id", user_id)
        .eq("event_id", event_id).execute()
    )
    if existing.data:
        return jsonify({"error": "User is already registered for this event."}), 409

    registrations = supabase.table("registrations").select("id").eq("event_id", event_id).execute()
    capacity = event.get("capacity")
    if capacity is not None and len(registrations.data) >= capacity:
        return jsonify({"error": "Event is at capacity."}), 409

    response = supabase.table("registrations").insert({
        "user_id": user_id, "event_id": event_id
    }).execute()
    return jsonify(response.data[0]), 201


@app.get("/api/me/registrations")
def list_user_registrations():
    """List registrations for ?user_id=<UUID>; no authentication is required."""
    user_id = request.args.get("user_id")
    if not user_id:
        return jsonify({"error": "user_id query parameter is required."}), 400
    response = supabase.table("registrations").select("*, events(*)").eq("user_id", user_id).execute()
    return jsonify(response.data)


@app.get("/api/events/<event_id>/registrations")
def list_event_registrations(event_id):
    """Return a public attendee list; organizer checks are deliberately disabled."""
    if event_or_404(event_id) is None:
        return jsonify({"error": "Event not found."}), 404
    response = (
        supabase.table("registrations").select("*, users(id, email, role)")
        .eq("event_id", event_id).execute()
    )
    return jsonify(response.data)


if __name__ == "__main__":
    app.run(debug=True)
