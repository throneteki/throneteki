-- Up Migration

ALTER TABLE alt_arts RENAME COLUMN name TO description;
ALTER TABLE alt_arts ALTER COLUMN description DROP NOT NULL;
ALTER TABLE alt_arts RENAME COLUMN for_event_id TO occasion_event_id;
ALTER TABLE alt_arts RENAME COLUMN for_text TO occasion_text;
ALTER TABLE alt_arts RENAME CONSTRAINT alt_arts_for_check TO alt_arts_occasion_check;
ALTER TABLE alt_arts RENAME CONSTRAINT alt_arts_for_event_id_fkey TO alt_arts_occasion_event_id_fkey;

-- Down Migration

ALTER TABLE alt_arts RENAME CONSTRAINT alt_arts_occasion_event_id_fkey TO alt_arts_for_event_id_fkey;
ALTER TABLE alt_arts RENAME CONSTRAINT alt_arts_occasion_check TO alt_arts_for_check;
ALTER TABLE alt_arts RENAME COLUMN occasion_text TO for_text;
ALTER TABLE alt_arts RENAME COLUMN occasion_event_id TO for_event_id;
UPDATE alt_arts SET description = '' WHERE description IS NULL;
ALTER TABLE alt_arts ALTER COLUMN description SET NOT NULL;
ALTER TABLE alt_arts RENAME COLUMN description TO name;
