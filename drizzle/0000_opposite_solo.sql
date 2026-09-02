CREATE TABLE `activity` (
	`id` text PRIMARY KEY NOT NULL,
	`case_id` text,
	`actor_email` text NOT NULL,
	`actor_name` text NOT NULL,
	`action` text NOT NULL,
	`detail` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`case_id`) REFERENCES `cases`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `activity_created_at_idx` ON `activity` (`created_at`);--> statement-breakpoint
CREATE TABLE `cases` (
	`id` text PRIMARY KEY NOT NULL,
	`case_number` text NOT NULL,
	`procedure` text NOT NULL,
	`room` text NOT NULL,
	`facility` text NOT NULL,
	`scheduled_at` text NOT NULL,
	`status` text DEFAULT 'preparation' NOT NULL,
	`surgeon` text NOT NULL,
	`robotic_system` text NOT NULL,
	`estimated_minutes` integer NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cases_case_number_unique` ON `cases` (`case_number`);--> statement-breakpoint
CREATE INDEX `cases_scheduled_at_idx` ON `cases` (`scheduled_at`);--> statement-breakpoint
CREATE TABLE `equipment` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`category` text NOT NULL,
	`model` text NOT NULL,
	`serial_number` text NOT NULL,
	`status` text NOT NULL,
	`location` text NOT NULL,
	`last_service_at` text NOT NULL,
	`next_service_at` text NOT NULL,
	`assigned_case_id` text,
	`recall_status` text DEFAULT 'clear' NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`assigned_case_id`) REFERENCES `cases`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `equipment_serial_number_unique` ON `equipment` (`serial_number`);--> statement-breakpoint
CREATE INDEX `equipment_status_idx` ON `equipment` (`status`);--> statement-breakpoint
CREATE TABLE `case_requirements` (
	`id` text PRIMARY KEY NOT NULL,
	`case_id` text NOT NULL,
	`label` text NOT NULL,
	`detail` text NOT NULL,
	`owner_role` text NOT NULL,
	`complete` integer DEFAULT false NOT NULL,
	`sort_order` integer NOT NULL,
	`verified_by` text,
	`verified_at` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`case_id`) REFERENCES `cases`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `requirements_case_id_idx` ON `case_requirements` (`case_id`);--> statement-breakpoint
CREATE TABLE `case_team_members` (
	`id` text PRIMARY KEY NOT NULL,
	`case_id` text NOT NULL,
	`initials` text NOT NULL,
	`name` text NOT NULL,
	`role` text NOT NULL,
	`color` text DEFAULT 'green' NOT NULL,
	`online` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`case_id`) REFERENCES `cases`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `team_case_id_idx` ON `case_team_members` (`case_id`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`full_name` text NOT NULL,
	`role` text DEFAULT 'charge_rn' NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);