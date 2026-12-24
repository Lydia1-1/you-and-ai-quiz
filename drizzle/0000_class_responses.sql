CREATE TABLE `class_responses` (
  `id` text PRIMARY KEY NOT NULL,
  `fixed_json` text NOT NULL,
  `type_id` text NOT NULL,
  `created_at` text NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE `class_analysis` (
  `id` integer PRIMARY KEY NOT NULL,
  `response_count` integer NOT NULL,
  `analysis` text NOT NULL
);

