# You & AI

**An interactive class project about how people relate to AI.**

People can use similar AI tools in very different ways: as a practical tool, a creative partner, a place to think out loud, or even something that feels like a friend. I made **You & AI** to explore those differences through everyday situations and the choices people make.

**[Try the questionnaire](https://youai26.retrobonus3.chatgpt.site/)** · **[Try the Creative Studio](https://youai-studio26.retrobonus3.chatgpt.site/)**

## What visitors experience

1. Answer seven short, scene-based multiple-choice questions.
2. Optionally continue with AI-generated follow-up questions, using choices or voice input.
3. Receive a relationship type and a personal reflection about how they interact with AI.
4. Try the separate Creative Studio to make images or music.

The class-results page shows combined anonymous answer totals. It does not save names or written follow-up answers.

## Why I made it

I noticed that children around me could become genuinely attached to an AI character, while a CS senior I know used AI like a coworker to code, plan his studies, and manage information. I also noticed that my friends and I give AI very different kinds of instructions. Those examples made me wonder whether our ways of interacting with AI have recognizable patterns, a little like personality traits.

The questions use ordinary situations so visitors can react naturally. The AI can ask its own follow-up questions, and its animated character makes the interaction feel more like a conversation. The result is meant to start reflection, **not** to diagnose a personality or make a scientific claim.

## My role and process

I came up with the project idea, the examples behind it, the question and result design, and the visual direction. I iterated on the website with AI coding assistance, tested it, and adapted it for a classroom presentation. The repository includes both the current shared Studio and an earlier experimental Studio so the changes are visible.

## Explore the code

| Path | What it contains |
| --- | --- |
| `model/data.ts` | Questions, choices, scoring dimensions, and relationship types |
| `site/src/app.js` | Questionnaire screens and interaction flow |
| `site/src/record.js` | Submission of completed classroom answers |
| `worker/handler.js` | Server routes for AI requests, saving answers, and class results |
| `drizzle/0000_class_responses.sql` | Database schema |
| `studio-public/` | Studio version shared with classmates |
| `studio-original/` | Earlier, fuller local Studio |
| `source/` and `scripts/build.mjs` | Generated bundles and build process |

The public repository contains code only: no API keys, management password, or classmates' answers. Running the AI and database features yourself requires your own server configuration, database, and API key. The original Studio's instrument samples are not included in this repository.

## Links

- [Questionnaire](https://youai26.retrobonus3.chatgpt.site/)
- [Creative Studio](https://youai-studio26.retrobonus3.chatgpt.site/)
- [Class results](https://youai26.retrobonus3.chatgpt.site/class-results)
