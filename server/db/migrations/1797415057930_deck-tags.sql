-- Up Migration

CREATE TABLE tags (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id bigint NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    name text NOT NULL,
    colour text NOT NULL,
    -- Must stay in step with TagColours in server/services/DeckTagService.js
    CONSTRAINT tags_colour_check CHECK (
        colour IN ('red', 'orange', 'yellow', 'green', 'teal', 'blue', 'purple', 'pink')
    )
);

CREATE UNIQUE INDEX tags_user_id_name_key ON tags (user_id, lower(name));

CREATE TABLE deck_tags (
    deck_id bigint NOT NULL REFERENCES decks (id) ON DELETE CASCADE,
    tag_id bigint NOT NULL REFERENCES tags (id) ON DELETE CASCADE,
    from_thronesdb boolean DEFAULT false NOT NULL,
    PRIMARY KEY (deck_id, tag_id)
);

CREATE INDEX deck_tags_tag_id_idx ON deck_tags (tag_id);

ALTER TABLE decks ADD COLUMN removed_thronesdb_tags text[] DEFAULT '{}' NOT NULL;

-- Down Migration

ALTER TABLE decks DROP COLUMN removed_thronesdb_tags;

DROP TABLE deck_tags;

DROP TABLE tags;
