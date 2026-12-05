# Event Registration API

## Deploy to Render

1. Upload this `backend` folder to a Git repository.
2. In Render, create a **Blueprint** from that repository. Render detects `render.yaml` automatically.
3. Enter values for `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` when prompted. Use the same values as your local `.env` file; do not upload that file.
4. Deploy. The health check is `GET /` and the public API is available at your Render service URL.

The production start command is `gunicorn app:app --bind 0.0.0.0:$PORT`.

## Local development

Create a `.env` file from `.env.example`, then run:

```powershell
.\venv\Scripts\python.exe app.py
```
