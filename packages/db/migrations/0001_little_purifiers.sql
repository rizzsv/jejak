CREATE TABLE `user_hint` (
	`user_id` text NOT NULL,
	`hint` text NOT NULL,
	`dismissed_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	PRIMARY KEY(`user_id`, `hint`),
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "user_hint_values" CHECK("user_hint"."hint" IN ('commit-progress'))
);
