CREATE TABLE `research_responses` (
	`id` text PRIMARY KEY NOT NULL,
	`role` text NOT NULL,
	`experience_range` text NOT NULL,
	`work_setting` text NOT NULL,
	`readiness_confidence` integer NOT NULL,
	`blockers` text NOT NULL,
	`current_tools` text NOT NULL,
	`valuable_features` text NOT NULL,
	`workflow_friction` text,
	`tester_interest` text NOT NULL,
	`contact_email` text,
	`consent` integer DEFAULT false NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE INDEX `research_responses_interest_idx` ON `research_responses` (`tester_interest`);--> statement-breakpoint
CREATE INDEX `research_responses_created_at_idx` ON `research_responses` (`created_at`);