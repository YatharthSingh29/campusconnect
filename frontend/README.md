# UniLoop frontend

This React/Vite client only calls `https://campusconnect-6gcm.onrender.com` and does not use the local `backend` folder.

```powershell
npm.cmd install
npm.cmd run dev
```

The UI has no sign-in, token, authorization, or local API dependency. To query registrations or create one, it asks for the relevant database user UUID because the public API requires `user_id` in those requests.
