# Public Creative Studio

This is the simpler Studio currently shared with the class at https://youai-studio26.retrobonus3.chatgpt.site/.

- `src/index.html` contains the page and browser interactions.
- `src/worker.js` handles AI requests and enforces a total limit of four pictures and ten music creations per device.
- `drizzle/0000_usage.sql` defines the usage counter table.
- `scripts/build.mjs` is the hosting build script. Deployment also needs a private Sites project configuration, a database binding, and a SiliconFlow API key; those are not included here.

The picture feature calls an image model. The music feature asks a text model for a short sequence of notes and plays those notes in the browser. This version does not save generated pictures or songs on the server.

