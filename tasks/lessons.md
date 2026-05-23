# Lessons Learned

- Always separate parser logic from inference logic. They are different concerns.
- React Flow node positions must be calculated server-side or in a layout utility, never inline.
- Groq API calls must always have a fallback if the model is rate-limited.
- SQL DDL parsing is fragile. Always sanitize input before parsing.
- Foreign key inference from naming conventions must be opt-in, not default.
- In Docker Compose, never set `NEXT_PUBLIC_API_URL=http://backend:8000` — browsers can't resolve Docker service names. Use `BACKEND_URL` (server-only) for Next.js rewrites and `NEXT_PUBLIC_API_URL=http://localhost:8000` for browser-side calls.
- `React.ReactNode` requires the `React` namespace to be in scope. In strict TypeScript with `"jsx": "react-jsx"`, React is not auto-imported into scope. Always use `import { type ReactNode } from "react"` and reference `ReactNode` directly.
- Lineage dimming (opacity: 0.15) and filter hiding (hidden: true) are distinct mechanisms. Lineage should dim to show context; filters should hide to declutter. Mixing them causes confusing UX.
- `createPortal` to `document.body` is the correct pattern for any tooltip/popover inside React Flow — the canvas has `overflow: hidden` and SVG elements have their own stacking context; portals escape both.
- Next.js `output: "standalone"` copies only the minimal server runtime. The static assets (`.next/static`) and `public/` must be copied separately in the Dockerfile — they are not included in the standalone bundle automatically.
- Do not add Docker to projects that deploy to Render + Vercel + Supabase. Use render.yaml, vercel.json, and shell scripts for local dev instead.
- Never name a Pydantic field `schema` — it shadows `BaseModel.schema` and produces a UserWarning. Use a domain-specific name like `graph` instead.
- Capture conversation history BEFORE calling `addMessage("user", ...)` in React/Zustand. The store state updates synchronously but the React closure still holds the old reference, so capturing explicitly before the mutation is clearer and safe.
