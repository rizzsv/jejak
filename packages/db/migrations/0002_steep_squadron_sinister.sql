CREATE TABLE `card_activity` (
	`id` text PRIMARY KEY NOT NULL,
	`card_id` text NOT NULL,
	`type` text NOT NULL,
	`from_value` text,
	`to_value` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`card_id`) REFERENCES `card`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "card_activity_type_values" CHECK("card_activity"."type" IN ('created', 'moved', 'priority', 'due', 'archived'))
);
--> statement-breakpoint
CREATE INDEX `card_activity_card_created_idx` ON `card_activity` (`card_id`,`created_at`);