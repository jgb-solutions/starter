-- Keeps counters.items equal to the number of rows in items, so pages never COUNT(*) (the sqlite-d1 skill).
-- The starting value counts the rows already there; the triggers move it in the same transaction as each write.
INSERT INTO `counters` (`name`, `value`) VALUES ('items', (SELECT count(*) FROM `items`))
  ON CONFLICT (`name`) DO UPDATE SET `value` = excluded.`value`;
--> statement-breakpoint
CREATE TRIGGER `items_count_insert` AFTER INSERT ON `items` BEGIN
  UPDATE `counters` SET `value` = `value` + 1 WHERE `name` = 'items';
END;
--> statement-breakpoint
CREATE TRIGGER `items_count_delete` AFTER DELETE ON `items` BEGIN
  UPDATE `counters` SET `value` = `value` - 1 WHERE `name` = 'items';
END;
