# You & AI

An interactive questionnaire about how people relate to AI. Visitors answer seven shared scene-based questions, can continue with AI-generated follow-up questions, and receive a personal reflection. The classroom dashboard shows anonymous answer totals.

Live questionnaire: https://youai26.retrobonus3.chatgpt.site/

## Where to start reading

- `model/data.ts`: the questions, choices, scoring dimensions, and relationship types.
- `site/src/app.js`: what appears on screen and how answers move through the questionnaire.
- `site/src/record.js`: sends completed answers to the site.
- `worker/handler.js`: server routes for saving answers, class totals, management, and AI requests.
- `drizzle/0000_class_responses.sql`: database tables.
- `source/`: generated browser and model bundles used by `scripts/build.mjs` for the hosted version. For learning, start with `model/` and `site/src/` instead.

The public repository contains code only. It does not include API keys, the management password, or classmates' answers. To run the AI and database features yourself, you need your own server configuration, database, and API key. Opening `source/index.html` as a local file will not connect to the hosted server.

This is a class project, not a scientific personality assessment.

