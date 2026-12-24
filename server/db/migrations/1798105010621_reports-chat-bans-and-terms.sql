-- Up Migration

ALTER TABLE users
    ADD COLUMN chat_banned boolean DEFAULT false NOT NULL,
    ADD COLUMN terms_version integer,
    ADD COLUMN terms_accepted_at timestamp with time zone;

-- The checks must stay in step with ReportSources, ReportReasons and ReportStatuses in server/reports.js
CREATE TABLE reports (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    reporter_id bigint NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    reported_user_id bigint NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    source text NOT NULL,
    reference text NOT NULL,
    game_id text,
    reason text NOT NULL,
    details text,
    snapshot jsonb NOT NULL,
    status text DEFAULT 'open' NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    handled_by bigint REFERENCES users (id) ON DELETE SET NULL,
    handled_at timestamp with time zone,
    moderator_note text,
    CONSTRAINT reports_source_check CHECK (source IN ('lobby', 'pendinggame', 'game', 'user')),
    CONSTRAINT reports_reason_check CHECK (
        reason IN ('harassment', 'hate', 'sexual', 'threats', 'self-harm', 'spam', 'username', 'other')
    ),
    CONSTRAINT reports_status_check CHECK (status IN ('open', 'actioned', 'dismissed'))
);

CREATE UNIQUE INDEX reports_open_reference_idx ON reports (reporter_id, source, reference)
    WHERE status = 'open';
CREATE INDEX reports_reporter_created_idx ON reports (reporter_id, created_at);
CREATE INDEX reports_status_created_idx ON reports (status, created_at);

-- Down Migration

DROP TABLE reports;

ALTER TABLE users
    DROP COLUMN terms_accepted_at,
    DROP COLUMN terms_version,
    DROP COLUMN chat_banned;
