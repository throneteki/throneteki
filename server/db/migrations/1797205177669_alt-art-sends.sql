-- Up Migration

CREATE TABLE alt_art_sends (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    alt_art_id bigint NOT NULL REFERENCES alt_arts (id) ON DELETE RESTRICT,
    usernames text[] NOT NULL,
    processed integer DEFAULT 0 NOT NULL,
    sent integer DEFAULT 0 NOT NULL,
    status text DEFAULT 'running' NOT NULL,
    error text,
    expires_at timestamp with time zone,
    note text,
    message text,
    created_by bigint REFERENCES users (id) ON DELETE SET NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    finished_at timestamp with time zone,
    CONSTRAINT alt_art_sends_status_check CHECK (status IN ('running', 'done', 'failed')),
    CONSTRAINT alt_art_sends_processed_check
        CHECK (processed >= 0 AND processed <= cardinality(usernames)),
    CONSTRAINT alt_art_sends_finished_check CHECK ((status = 'done') = (finished_at IS NOT NULL))
);

CREATE INDEX alt_art_sends_running_idx ON alt_art_sends (id) WHERE status = 'running';
CREATE INDEX alt_art_sends_created_idx ON alt_art_sends (created_at);

ALTER TABLE alt_art_grants
    ADD COLUMN message text,
    ADD COLUMN send_id bigint REFERENCES alt_art_sends (id) ON DELETE SET NULL,
    ADD COLUMN email_failed_at timestamp with time zone;

CREATE INDEX alt_art_grants_send_idx ON alt_art_grants (send_id) WHERE send_id IS NOT NULL;

-- Down Migration

DROP INDEX alt_art_grants_send_idx;

ALTER TABLE alt_art_grants
    DROP COLUMN email_failed_at,
    DROP COLUMN send_id,
    DROP COLUMN message;

DROP TABLE alt_art_sends;
