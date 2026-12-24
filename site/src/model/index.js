// The questionnaire model (questions, dimensions, types, follow-up topics, prompts, scoring)
// lives in the sibling folder ../../../model/ and is maintained separately.
// The site only re-exports it; build.mjs bundles it into the page and into dist/model.mjs for the server.
export * from '../../../model/index.ts';

