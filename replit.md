# Family Tree on Replit

## Run
- Use the **Run** button to start the `Start application` workflow (`npm run dev`).
- Vite serves the existing React + TypeScript app on `0.0.0.0:5000`, with proxy hosts allowed for Replit Preview.
- Build with `npm run build`; the static output is in `dist/`.
- Use Node.js 22 or newer for the existing Supabase dependency.

## Demo and shared data
- Without Supabase configuration, the app uses its existing browser-only demo mode. Enter family code `demo`, or open `/?code=demo`.
- Demo changes are stored only in the current browser; they are not shared with relatives.
- For shared data, configure an existing Supabase project using `supabase/schema.sql` and the instructions in `README.md`. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` through Replit's environment configuration, then restart the workflow.
- Only use the Supabase public anon key in the frontend, never a service-role key. Vite exposes `VITE_` variables to browsers.
- No Supabase connection was provisioned during the Replit setup.

## Setup notes
- Kept the original project structure, React stack, and database provider.
- Updated Vite and its React plugin because the imported Vite release was blocked by the package security policy.
