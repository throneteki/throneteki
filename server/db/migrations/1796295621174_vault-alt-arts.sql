-- Up Migration

CREATE TABLE alt_arts (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    public_id text NOT NULL UNIQUE,
    card_code text NOT NULL,
    description text,
    artist text,
    source_url text NOT NULL,
    occasion_event_id bigint REFERENCES events (id) ON DELETE SET NULL,
    occasion_text text,
    status text DEFAULT 'draft' NOT NULL,
    width integer,
    height integer,
    image_fetched_at timestamp with time zone,
    created_by bigint REFERENCES users (id) ON DELETE SET NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_by bigint REFERENCES users (id) ON DELETE SET NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    retired_at timestamp with time zone,
    CONSTRAINT alt_arts_status_check CHECK (status IN ('draft', 'active', 'retired')),
    CONSTRAINT alt_arts_retired_check CHECK ((status = 'retired') = (retired_at IS NOT NULL)),
    -- The event's name is copied into occasion_text, so the label survives the event being deleted
    CONSTRAINT alt_arts_occasion_check CHECK (occasion_event_id IS NULL OR occasion_text IS NOT NULL),
    CONSTRAINT alt_arts_id_card_code_key UNIQUE (id, card_code)
);

CREATE INDEX alt_arts_card_code_idx ON alt_arts (card_code);

CREATE TABLE alt_art_grants (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    alt_art_id bigint NOT NULL,
    card_code text NOT NULL,
    user_id bigint REFERENCES users (id) ON DELETE CASCADE,
    code_hash text UNIQUE,
    code_hint text,
    status text DEFAULT 'pending' NOT NULL,
    in_use boolean DEFAULT false NOT NULL,
    sent_by bigint REFERENCES users (id) ON DELETE SET NULL,
    sent_at timestamp with time zone DEFAULT now() NOT NULL,
    email_sent_at timestamp with time zone,
    expires_at timestamp with time zone,
    redeemed_at timestamp with time zone,
    revoked_by bigint REFERENCES users (id) ON DELETE SET NULL,
    revoked_at timestamp with time zone,
    revoke_reason text,
    note text,
    updated_by bigint REFERENCES users (id) ON DELETE SET NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT alt_art_grants_art_fkey FOREIGN KEY (alt_art_id, card_code)
        REFERENCES alt_arts (id, card_code) ON DELETE RESTRICT,
    CONSTRAINT alt_art_grants_status_check
        CHECK (status IN ('pending', 'redeemed', 'expired', 'revoked')),
    CONSTRAINT alt_art_grants_target_check CHECK (user_id IS NOT NULL OR code_hash IS NOT NULL),
    CONSTRAINT alt_art_grants_code_hint_check CHECK ((code_hash IS NULL) = (code_hint IS NULL)),
    CONSTRAINT alt_art_grants_redeemed_check
        CHECK ((status = 'redeemed') = (redeemed_at IS NOT NULL AND revoked_at IS NULL)),
    CONSTRAINT alt_art_grants_redeemer_check CHECK (redeemed_at IS NULL OR user_id IS NOT NULL),
    CONSTRAINT alt_art_grants_revoked_check
        CHECK ((status = 'revoked') = (revoked_at IS NOT NULL AND revoke_reason IS NOT NULL)),
    CONSTRAINT alt_art_grants_in_use_check CHECK (NOT in_use OR status = 'redeemed')
);

CREATE UNIQUE INDEX alt_art_grants_live_idx ON alt_art_grants (alt_art_id, user_id)
    WHERE user_id IS NOT NULL AND status IN ('pending', 'redeemed');
CREATE UNIQUE INDEX alt_art_grants_in_use_idx ON alt_art_grants (user_id, card_code) WHERE in_use;
CREATE INDEX alt_art_grants_user_idx ON alt_art_grants (user_id, status);
CREATE INDEX alt_art_grants_art_idx ON alt_art_grants (alt_art_id, status);
CREATE INDEX alt_art_grants_expiry_idx ON alt_art_grants (expires_at) WHERE status = 'pending';

ALTER TABLE user_permissions DROP CONSTRAINT user_permissions_permission_check;

ALTER TABLE user_permissions ADD CONSTRAINT user_permissions_permission_check CHECK (
    permission IN (
        'isAdmin',
        'isContributor',
        'isSupporter',
        'canEditNews',
        'canManageUsers',
        'canManagePermissions',
        'canManageGames',
        'canManageNodes',
        'canModerateChat',
        'canManageMotd',
        'canManageEvents',
        'canManageBanlist',
        'canManageProblemReports',
        'canManageBanners',
        'canManageAltArts',
        'canSendAltArts'
    )
);

-- Down Migration

DELETE FROM user_permissions WHERE permission IN ('canManageAltArts', 'canSendAltArts');

ALTER TABLE user_permissions DROP CONSTRAINT user_permissions_permission_check;

ALTER TABLE user_permissions ADD CONSTRAINT user_permissions_permission_check CHECK (
    permission IN (
        'isAdmin',
        'isContributor',
        'isSupporter',
        'canEditNews',
        'canManageUsers',
        'canManagePermissions',
        'canManageGames',
        'canManageNodes',
        'canModerateChat',
        'canManageMotd',
        'canManageEvents',
        'canManageBanlist',
        'canManageProblemReports',
        'canManageBanners'
    )
);

DROP TABLE alt_art_grants;
DROP TABLE alt_arts;
