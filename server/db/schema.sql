--
-- PostgreSQL database dump
--

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: abuse_blocks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.abuse_blocks (
    id bigint NOT NULL,
    mongo_id text,
    scope text NOT NULL,
    value text NOT NULL,
    reason text,
    source_user_id bigint,
    created_by text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone,
    active boolean DEFAULT true NOT NULL,
    deactivated_at timestamp with time zone,
    CONSTRAINT abuse_blocks_scope_check CHECK ((scope = ANY (ARRAY['ip'::text, 'subnet'::text, 'fingerprint'::text, 'email_domain'::text])))
);

--
-- Name: abuse_blocks_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.abuse_blocks ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.abuse_blocks_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: abuse_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.abuse_events (
    id bigint NOT NULL,
    mongo_id text,
    type text NOT NULL,
    username text,
    user_id bigint,
    ip inet,
    subnet cidr,
    fingerprint_hash text,
    email_domain text,
    outcome text DEFAULT 'allowed'::text NOT NULL,
    signals text[] DEFAULT '{}'::text[] NOT NULL,
    score_delta integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    created_by text
);

--
-- Name: abuse_events_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.abuse_events ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.abuse_events_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: alt_art_grants; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.alt_art_grants (
    id bigint NOT NULL,
    alt_art_id bigint NOT NULL,
    card_code text NOT NULL,
    user_id bigint,
    code_hash text,
    code_hint text,
    status text DEFAULT 'pending'::text NOT NULL,
    in_use boolean DEFAULT false NOT NULL,
    sent_by bigint,
    sent_at timestamp with time zone DEFAULT now() NOT NULL,
    email_sent_at timestamp with time zone,
    expires_at timestamp with time zone,
    redeemed_at timestamp with time zone,
    revoked_by bigint,
    revoked_at timestamp with time zone,
    revoke_reason text,
    note text,
    updated_by bigint,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    message text,
    email_failed_at timestamp with time zone,
    email_claimed_at timestamp with time zone,
    CONSTRAINT alt_art_grants_code_hint_check CHECK (((code_hash IS NULL) = (code_hint IS NULL))),
    CONSTRAINT alt_art_grants_in_use_check CHECK (((NOT in_use) OR (status = 'redeemed'::text))),
    CONSTRAINT alt_art_grants_redeemed_check CHECK (((status = 'redeemed'::text) = ((redeemed_at IS NOT NULL) AND (revoked_at IS NULL)))),
    CONSTRAINT alt_art_grants_redeemer_check CHECK (((redeemed_at IS NULL) OR (user_id IS NOT NULL))),
    CONSTRAINT alt_art_grants_revoked_check CHECK (((status = 'revoked'::text) = ((revoked_at IS NOT NULL) AND (revoke_reason IS NOT NULL)))),
    CONSTRAINT alt_art_grants_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'redeemed'::text, 'expired'::text, 'revoked'::text]))),
    CONSTRAINT alt_art_grants_target_check CHECK (((user_id IS NOT NULL) OR (code_hash IS NOT NULL)))
);

--
-- Name: alt_art_grants_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.alt_art_grants ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.alt_art_grants_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: alt_arts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.alt_arts (
    id bigint NOT NULL,
    public_id text NOT NULL,
    card_code text NOT NULL,
    description text,
    artist text,
    occasion_event_id bigint,
    occasion_text text,
    status text DEFAULT 'draft'::text NOT NULL,
    width integer NOT NULL,
    height integer NOT NULL,
    image_uploaded_at timestamp with time zone NOT NULL,
    created_by bigint,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_by bigint,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    retired_at timestamp with time zone,
    CONSTRAINT alt_arts_occasion_check CHECK (((occasion_event_id IS NULL) OR (occasion_text IS NOT NULL))),
    CONSTRAINT alt_arts_retired_check CHECK (((status = 'retired'::text) = (retired_at IS NOT NULL))),
    CONSTRAINT alt_arts_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'active'::text, 'retired'::text])))
);

--
-- Name: alt_arts_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.alt_arts ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.alt_arts_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: banlist; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.banlist (
    id bigint NOT NULL,
    mongo_id text,
    ip text NOT NULL,
    created_by text,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: banlist_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.banlist ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.banlist_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: banners; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.banners (
    id bigint NOT NULL,
    title text NOT NULL,
    link_url text,
    event_id bigint,
    event_date date,
    show_from timestamp with time zone NOT NULL,
    show_until timestamp with time zone NOT NULL,
    image_token text,
    image_content_type text,
    image bytea,
    created_by text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT banners_image_check CHECK ((((image IS NULL) AND (image_token IS NULL) AND (image_content_type IS NULL)) OR ((image IS NOT NULL) AND (image_token IS NOT NULL) AND (image_content_type IS NOT NULL)))),
    CONSTRAINT banners_window_check CHECK ((show_until > show_from))
);

--
-- Name: banners_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.banners ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.banners_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: cards; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.cards (
    code text NOT NULL,
    data jsonb NOT NULL
);

--
-- Name: deck_cards; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.deck_cards (
    deck_id bigint NOT NULL,
    section text NOT NULL,
    "position" integer NOT NULL,
    card_code text NOT NULL,
    count integer DEFAULT 1 NOT NULL,
    CONSTRAINT deck_cards_count_check CHECK ((count > 0)),
    CONSTRAINT deck_cards_section_check CHECK ((section = ANY (ARRAY['plot'::text, 'draw'::text, 'banner'::text, 'pool'::text])))
);

--
-- Name: deck_tags; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.deck_tags (
    deck_id bigint NOT NULL,
    tag_id bigint NOT NULL,
    from_thronesdb boolean DEFAULT false NOT NULL
);

--
-- Name: decks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.decks (
    id bigint NOT NULL,
    mongo_id text,
    user_id bigint,
    standalone_deck_id text,
    name text NOT NULL,
    format text,
    variant text,
    faction_code text NOT NULL,
    agenda_code text,
    event_id bigint,
    is_favourite boolean DEFAULT false NOT NULL,
    last_updated timestamp with time zone DEFAULT now() NOT NULL,
    thronesdb_uuid text,
    removed_thronesdb_tags text[] DEFAULT '{}'::text[] NOT NULL,
    CONSTRAINT decks_check CHECK (((user_id IS NULL) <> (standalone_deck_id IS NULL)))
);

--
-- Name: decks_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.decks ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.decks_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: draft_cubes; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.draft_cubes (
    id bigint NOT NULL,
    mongo_id text,
    name text NOT NULL,
    pack_definitions jsonb DEFAULT '[]'::jsonb NOT NULL,
    starter_deck jsonb,
    last_updated timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: draft_cubes_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.draft_cubes ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.draft_cubes_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.events (
    id bigint NOT NULL,
    mongo_id text,
    name text NOT NULL,
    format text,
    variant text,
    legality jsonb,
    custom_legality jsonb,
    game_type text,
    lock_decks boolean DEFAULT false NOT NULL,
    use_event_game_options boolean DEFAULT false NOT NULL,
    event_game_options jsonb,
    valid_table_creators text[],
    valid_spectators text[],
    legacy jsonb
);

--
-- Name: events_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.events ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.events_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: game_players; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.game_players (
    game_id bigint NOT NULL,
    "position" integer NOT NULL,
    name text NOT NULL,
    user_id bigint,
    faction text,
    agendas text[] DEFAULT '{}'::text[] NOT NULL,
    power integer,
    eliminated boolean DEFAULT false NOT NULL,
    details jsonb DEFAULT '{}'::jsonb NOT NULL,
    stats jsonb,
    deck_id bigint
);

--
-- Name: games; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.games (
    id bigint NOT NULL,
    mongo_id text,
    game_id text,
    event_name text,
    started_at timestamp with time zone,
    finished_at timestamp with time zone,
    winners text[] DEFAULT '{}'::text[] NOT NULL,
    win_reason text,
    game_type text,
    legacy jsonb
);

--
-- Name: games_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.games ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.games_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: messages; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.messages (
    id bigint NOT NULL,
    mongo_id text,
    user_id bigint,
    poster jsonb NOT NULL,
    message text,
    posted_at timestamp with time zone DEFAULT now() NOT NULL,
    deleted boolean DEFAULT false NOT NULL,
    deleted_by text
);

--
-- Name: messages_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.messages ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.messages_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: motd; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.motd (
    id boolean DEFAULT true NOT NULL,
    poster jsonb,
    message text,
    motd_type text,
    posted_at timestamp with time zone,
    CONSTRAINT motd_id_check CHECK (id)
);

--
-- Name: news; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.news (
    id bigint NOT NULL,
    mongo_id text,
    poster text,
    text text NOT NULL,
    published_at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: news_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.news ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.news_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: packs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.packs (
    code text NOT NULL,
    data jsonb NOT NULL
);

--
-- Name: pgmigrations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.pgmigrations (
    id integer NOT NULL,
    name character varying(255) NOT NULL,
    run_on timestamp without time zone NOT NULL
);

--
-- Name: pgmigrations_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.pgmigrations_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;

--
-- Name: pgmigrations_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.pgmigrations_id_seq OWNED BY public.pgmigrations.id;

--
-- Name: problem_reports; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.problem_reports (
    id uuid NOT NULL,
    report jsonb NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    expires_at timestamp with time zone DEFAULT (now() + '30 days'::interval) NOT NULL,
    reporter text,
    source text,
    game_name text,
    round integer,
    phase text,
    players text[] DEFAULT '{}'::text[] NOT NULL,
    description text
);

--
-- Name: refresh_tokens; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.refresh_tokens (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    token_id text NOT NULL,
    token text NOT NULL,
    expires_at timestamp with time zone NOT NULL,
    ip inet,
    last_used_at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: COLUMN refresh_tokens.token_id; Type: COMMENT; Schema: public; Owner: -
--

COMMENT ON COLUMN public.refresh_tokens.token_id IS 'Part of the HMAC input for token, and the id clients hold. Tokens from MongoDB keep their ObjectId here so existing sessions stay valid';

--
-- Name: refresh_tokens_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.refresh_tokens ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.refresh_tokens_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: reports; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.reports (
    id bigint NOT NULL,
    reporter_id bigint NOT NULL,
    reported_user_id bigint NOT NULL,
    source text NOT NULL,
    reference text NOT NULL,
    game_id text,
    reason text NOT NULL,
    details text,
    snapshot jsonb NOT NULL,
    status text DEFAULT 'open'::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    handled_by bigint,
    handled_at timestamp with time zone,
    moderator_note text,
    CONSTRAINT reports_reason_check CHECK ((reason = ANY (ARRAY['harassment'::text, 'hate'::text, 'sexual'::text, 'threats'::text, 'self-harm'::text, 'spam'::text, 'username'::text, 'other'::text]))),
    CONSTRAINT reports_source_check CHECK ((source = ANY (ARRAY['lobby'::text, 'pendinggame'::text, 'game'::text, 'user'::text]))),
    CONSTRAINT reports_status_check CHECK ((status = ANY (ARRAY['open'::text, 'actioned'::text, 'dismissed'::text])))
);

--
-- Name: reports_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.reports ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.reports_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: tags; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.tags (
    id bigint NOT NULL,
    user_id bigint NOT NULL,
    name text NOT NULL,
    colour text NOT NULL,
    CONSTRAINT tags_colour_check CHECK ((colour = ANY (ARRAY['red'::text, 'orange'::text, 'yellow'::text, 'green'::text, 'teal'::text, 'blue'::text, 'purple'::text, 'pink'::text])))
);

--
-- Name: tags_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.tags ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.tags_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: user_backgrounds; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_backgrounds (
    user_id bigint NOT NULL,
    token text NOT NULL,
    content_type text NOT NULL,
    image bytea NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: user_blocks; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_blocks (
    user_id bigint NOT NULL,
    blocked_username text NOT NULL,
    CONSTRAINT user_blocks_blocked_username_check CHECK ((blocked_username = lower(blocked_username)))
);

--
-- Name: user_monthly_stats; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_monthly_stats (
    user_id bigint NOT NULL,
    month date NOT NULL,
    version integer NOT NULL,
    data jsonb NOT NULL,
    computed_at timestamp with time zone DEFAULT now() NOT NULL
);

--
-- Name: user_permissions; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_permissions (
    user_id bigint NOT NULL,
    permission text NOT NULL,
    CONSTRAINT user_permissions_permission_check CHECK ((permission = ANY (ARRAY['isAdmin'::text, 'isContributor'::text, 'isSupporter'::text, 'canEditNews'::text, 'canManageUsers'::text, 'canManagePermissions'::text, 'canManageGames'::text, 'canManageNodes'::text, 'canModerateChat'::text, 'canManageMotd'::text, 'canManageEvents'::text, 'canManageBanlist'::text, 'canManageProblemReports'::text, 'canManageBanners'::text, 'canManageAltArts'::text])))
);

--
-- Name: user_wrapped; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.user_wrapped (
    user_id bigint NOT NULL,
    year integer NOT NULL,
    version integer NOT NULL,
    data jsonb NOT NULL,
    generated_at timestamp with time zone DEFAULT now() NOT NULL,
    emailed_at timestamp with time zone
);

--
-- Name: users; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.users (
    id bigint NOT NULL,
    mongo_id text,
    username text NOT NULL,
    email text,
    email_domain text,
    password text,
    registered_at timestamp with time zone DEFAULT now() NOT NULL,
    verified boolean DEFAULT false NOT NULL,
    disabled boolean DEFAULT false NOT NULL,
    enable_gravatar boolean DEFAULT false NOT NULL,
    settings jsonb DEFAULT '{}'::jsonb NOT NULL,
    prompted_action_windows jsonb DEFAULT '{}'::jsonb NOT NULL,
    patreon jsonb,
    activation_token_hash text,
    activation_token_expires_at timestamp with time zone,
    activation_token_issued_at timestamp with time zone,
    reset_token_hash text,
    reset_token_expires_at timestamp with time zone,
    reset_token_issued_at timestamp with time zone,
    register_ip inet,
    register_ip_normalized inet,
    register_subnet cidr,
    last_login_ip inet,
    last_login_subnet cidr,
    signup_fingerprint_hash text,
    risk_score integer DEFAULT 0 NOT NULL,
    risk_flags text[] DEFAULT '{}'::text[] NOT NULL,
    trust_state text DEFAULT 'trusted'::text NOT NULL,
    restricted_until timestamp with time zone,
    evasion_review_required boolean DEFAULT false NOT NULL,
    ban_reason text,
    mod_notes text,
    legacy jsonb,
    email_updates boolean DEFAULT true NOT NULL,
    thronesdb jsonb,
    chat_banned boolean DEFAULT false NOT NULL,
    terms_version integer,
    terms_accepted_at timestamp with time zone,
    CONSTRAINT users_email_check CHECK ((email <> ''::text)),
    CONSTRAINT users_trust_state_check CHECK ((trust_state = ANY (ARRAY['trusted'::text, 'new'::text, 'restricted'::text, 'banned_evasion_review'::text]))),
    CONSTRAINT users_username_check CHECK ((username <> ''::text))
);

--
-- Name: users_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

ALTER TABLE public.users ALTER COLUMN id ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME public.users_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);

--
-- Name: pgmigrations id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pgmigrations ALTER COLUMN id SET DEFAULT nextval('public.pgmigrations_id_seq'::regclass);

--
-- Name: abuse_blocks abuse_blocks_mongo_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.abuse_blocks
    ADD CONSTRAINT abuse_blocks_mongo_id_key UNIQUE (mongo_id);

--
-- Name: abuse_blocks abuse_blocks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.abuse_blocks
    ADD CONSTRAINT abuse_blocks_pkey PRIMARY KEY (id);

--
-- Name: abuse_events abuse_events_mongo_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.abuse_events
    ADD CONSTRAINT abuse_events_mongo_id_key UNIQUE (mongo_id);

--
-- Name: abuse_events abuse_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.abuse_events
    ADD CONSTRAINT abuse_events_pkey PRIMARY KEY (id);

--
-- Name: alt_art_grants alt_art_grants_code_hash_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.alt_art_grants
    ADD CONSTRAINT alt_art_grants_code_hash_key UNIQUE (code_hash);

--
-- Name: alt_art_grants alt_art_grants_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.alt_art_grants
    ADD CONSTRAINT alt_art_grants_pkey PRIMARY KEY (id);

--
-- Name: alt_arts alt_arts_id_card_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.alt_arts
    ADD CONSTRAINT alt_arts_id_card_code_key UNIQUE (id, card_code);

--
-- Name: alt_arts alt_arts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.alt_arts
    ADD CONSTRAINT alt_arts_pkey PRIMARY KEY (id);

--
-- Name: alt_arts alt_arts_public_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.alt_arts
    ADD CONSTRAINT alt_arts_public_id_key UNIQUE (public_id);

--
-- Name: banlist banlist_ip_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.banlist
    ADD CONSTRAINT banlist_ip_key UNIQUE (ip);

--
-- Name: banlist banlist_mongo_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.banlist
    ADD CONSTRAINT banlist_mongo_id_key UNIQUE (mongo_id);

--
-- Name: banlist banlist_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.banlist
    ADD CONSTRAINT banlist_pkey PRIMARY KEY (id);

--
-- Name: banners banners_image_token_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.banners
    ADD CONSTRAINT banners_image_token_key UNIQUE (image_token);

--
-- Name: banners banners_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.banners
    ADD CONSTRAINT banners_pkey PRIMARY KEY (id);

--
-- Name: cards cards_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.cards
    ADD CONSTRAINT cards_pkey PRIMARY KEY (code);

--
-- Name: deck_cards deck_cards_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.deck_cards
    ADD CONSTRAINT deck_cards_pkey PRIMARY KEY (deck_id, section, "position");

--
-- Name: deck_tags deck_tags_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.deck_tags
    ADD CONSTRAINT deck_tags_pkey PRIMARY KEY (deck_id, tag_id);

--
-- Name: decks decks_mongo_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.decks
    ADD CONSTRAINT decks_mongo_id_key UNIQUE (mongo_id);

--
-- Name: decks decks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.decks
    ADD CONSTRAINT decks_pkey PRIMARY KEY (id);

--
-- Name: decks decks_standalone_deck_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.decks
    ADD CONSTRAINT decks_standalone_deck_id_key UNIQUE (standalone_deck_id);

--
-- Name: draft_cubes draft_cubes_mongo_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.draft_cubes
    ADD CONSTRAINT draft_cubes_mongo_id_key UNIQUE (mongo_id);

--
-- Name: draft_cubes draft_cubes_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.draft_cubes
    ADD CONSTRAINT draft_cubes_pkey PRIMARY KEY (id);

--
-- Name: events events_mongo_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.events
    ADD CONSTRAINT events_mongo_id_key UNIQUE (mongo_id);

--
-- Name: events events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.events
    ADD CONSTRAINT events_pkey PRIMARY KEY (id);

--
-- Name: game_players game_players_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.game_players
    ADD CONSTRAINT game_players_pkey PRIMARY KEY (game_id, "position");

--
-- Name: games games_game_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.games
    ADD CONSTRAINT games_game_id_key UNIQUE (game_id);

--
-- Name: games games_mongo_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.games
    ADD CONSTRAINT games_mongo_id_key UNIQUE (mongo_id);

--
-- Name: games games_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.games
    ADD CONSTRAINT games_pkey PRIMARY KEY (id);

--
-- Name: messages messages_mongo_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.messages
    ADD CONSTRAINT messages_mongo_id_key UNIQUE (mongo_id);

--
-- Name: messages messages_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.messages
    ADD CONSTRAINT messages_pkey PRIMARY KEY (id);

--
-- Name: motd motd_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.motd
    ADD CONSTRAINT motd_pkey PRIMARY KEY (id);

--
-- Name: news news_mongo_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.news
    ADD CONSTRAINT news_mongo_id_key UNIQUE (mongo_id);

--
-- Name: news news_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.news
    ADD CONSTRAINT news_pkey PRIMARY KEY (id);

--
-- Name: packs packs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.packs
    ADD CONSTRAINT packs_pkey PRIMARY KEY (code);

--
-- Name: pgmigrations pgmigrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.pgmigrations
    ADD CONSTRAINT pgmigrations_pkey PRIMARY KEY (id);

--
-- Name: problem_reports problem_reports_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.problem_reports
    ADD CONSTRAINT problem_reports_pkey PRIMARY KEY (id);

--
-- Name: refresh_tokens refresh_tokens_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.refresh_tokens
    ADD CONSTRAINT refresh_tokens_pkey PRIMARY KEY (id);

--
-- Name: refresh_tokens refresh_tokens_token_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.refresh_tokens
    ADD CONSTRAINT refresh_tokens_token_id_key UNIQUE (token_id);

--
-- Name: reports reports_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reports
    ADD CONSTRAINT reports_pkey PRIMARY KEY (id);

--
-- Name: tags tags_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tags
    ADD CONSTRAINT tags_pkey PRIMARY KEY (id);

--
-- Name: user_backgrounds user_backgrounds_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_backgrounds
    ADD CONSTRAINT user_backgrounds_pkey PRIMARY KEY (user_id);

--
-- Name: user_backgrounds user_backgrounds_token_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_backgrounds
    ADD CONSTRAINT user_backgrounds_token_key UNIQUE (token);

--
-- Name: user_blocks user_blocks_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_blocks
    ADD CONSTRAINT user_blocks_pkey PRIMARY KEY (user_id, blocked_username);

--
-- Name: user_monthly_stats user_monthly_stats_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_monthly_stats
    ADD CONSTRAINT user_monthly_stats_pkey PRIMARY KEY (user_id, month);

--
-- Name: user_permissions user_permissions_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_permissions
    ADD CONSTRAINT user_permissions_pkey PRIMARY KEY (user_id, permission);

--
-- Name: user_wrapped user_wrapped_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_wrapped
    ADD CONSTRAINT user_wrapped_pkey PRIMARY KEY (user_id, year);

--
-- Name: users users_mongo_id_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_mongo_id_key UNIQUE (mongo_id);

--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);

--
-- Name: abuse_blocks_scope_value_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX abuse_blocks_scope_value_idx ON public.abuse_blocks USING btree (scope, value) WHERE active;

--
-- Name: abuse_events_type_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX abuse_events_type_created_at_idx ON public.abuse_events USING btree (type, created_at);

--
-- Name: abuse_events_user_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX abuse_events_user_id_idx ON public.abuse_events USING btree (user_id);

--
-- Name: abuse_events_username_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX abuse_events_username_idx ON public.abuse_events USING btree (username);

--
-- Name: alt_art_grants_art_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX alt_art_grants_art_idx ON public.alt_art_grants USING btree (alt_art_id, status);

--
-- Name: alt_art_grants_expiry_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX alt_art_grants_expiry_idx ON public.alt_art_grants USING btree (expires_at) WHERE (status = 'pending'::text);

--
-- Name: alt_art_grants_in_use_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX alt_art_grants_in_use_idx ON public.alt_art_grants USING btree (user_id, card_code) WHERE in_use;

--
-- Name: alt_art_grants_live_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX alt_art_grants_live_idx ON public.alt_art_grants USING btree (alt_art_id, user_id) WHERE ((user_id IS NOT NULL) AND (status = ANY (ARRAY['pending'::text, 'redeemed'::text])));

--
-- Name: alt_art_grants_user_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX alt_art_grants_user_idx ON public.alt_art_grants USING btree (user_id, status);

--
-- Name: alt_arts_card_code_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX alt_arts_card_code_idx ON public.alt_arts USING btree (card_code);

--
-- Name: banners_show_until_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX banners_show_until_idx ON public.banners USING btree (show_until);

--
-- Name: deck_tags_tag_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX deck_tags_tag_id_idx ON public.deck_tags USING btree (tag_id);

--
-- Name: decks_event_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX decks_event_id_idx ON public.decks USING btree (event_id);

--
-- Name: decks_user_id_event_id_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX decks_user_id_event_id_key ON public.decks USING btree (user_id, event_id) WHERE (event_id IS NOT NULL);

--
-- Name: decks_user_id_last_updated_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX decks_user_id_last_updated_idx ON public.decks USING btree (user_id, last_updated DESC);

--
-- Name: decks_user_id_thronesdb_uuid_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX decks_user_id_thronesdb_uuid_key ON public.decks USING btree (user_id, thronesdb_uuid) WHERE (thronesdb_uuid IS NOT NULL);

--
-- Name: game_players_deck_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX game_players_deck_id_idx ON public.game_players USING btree (deck_id) WHERE (deck_id IS NOT NULL);

--
-- Name: game_players_user_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX game_players_user_id_idx ON public.game_players USING btree (user_id);

--
-- Name: games_started_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX games_started_at_idx ON public.games USING btree (started_at);

--
-- Name: messages_posted_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX messages_posted_at_idx ON public.messages USING btree (posted_at DESC);

--
-- Name: news_published_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX news_published_at_idx ON public.news USING btree (published_at DESC);

--
-- Name: problem_reports_created_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX problem_reports_created_at_idx ON public.problem_reports USING btree (created_at DESC);

--
-- Name: problem_reports_expires_at_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX problem_reports_expires_at_idx ON public.problem_reports USING btree (expires_at);

--
-- Name: refresh_tokens_ip_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX refresh_tokens_ip_idx ON public.refresh_tokens USING btree (ip);

--
-- Name: refresh_tokens_user_id_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX refresh_tokens_user_id_idx ON public.refresh_tokens USING btree (user_id);

--
-- Name: reports_open_reference_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX reports_open_reference_idx ON public.reports USING btree (reporter_id, source, reference) WHERE (status = 'open'::text);

--
-- Name: reports_reporter_created_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX reports_reporter_created_idx ON public.reports USING btree (reporter_id, created_at);

--
-- Name: reports_status_created_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX reports_status_created_idx ON public.reports USING btree (status, created_at);

--
-- Name: tags_user_id_name_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX tags_user_id_name_key ON public.tags USING btree (user_id, lower(name));

--
-- Name: user_permissions_permission_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX user_permissions_permission_idx ON public.user_permissions USING btree (permission);

--
-- Name: users_email_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX users_email_key ON public.users USING btree (lower(email));

--
-- Name: users_last_login_ip_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX users_last_login_ip_idx ON public.users USING btree (last_login_ip);

--
-- Name: users_last_login_subnet_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX users_last_login_subnet_idx ON public.users USING btree (last_login_subnet);

--
-- Name: users_register_ip_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX users_register_ip_idx ON public.users USING btree (register_ip);

--
-- Name: users_register_ip_normalized_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX users_register_ip_normalized_idx ON public.users USING btree (register_ip_normalized);

--
-- Name: users_register_subnet_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX users_register_subnet_idx ON public.users USING btree (register_subnet);

--
-- Name: users_signup_fingerprint_hash_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX users_signup_fingerprint_hash_idx ON public.users USING btree (signup_fingerprint_hash);

--
-- Name: users_unverified_activation_idx; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX users_unverified_activation_idx ON public.users USING btree (activation_token_expires_at) WHERE (NOT verified);

--
-- Name: users_username_key; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX users_username_key ON public.users USING btree (lower(username));

--
-- Name: abuse_blocks abuse_blocks_source_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.abuse_blocks
    ADD CONSTRAINT abuse_blocks_source_user_id_fkey FOREIGN KEY (source_user_id) REFERENCES public.users(id) ON DELETE SET NULL;

--
-- Name: abuse_events abuse_events_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.abuse_events
    ADD CONSTRAINT abuse_events_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;

--
-- Name: alt_art_grants alt_art_grants_art_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.alt_art_grants
    ADD CONSTRAINT alt_art_grants_art_fkey FOREIGN KEY (alt_art_id, card_code) REFERENCES public.alt_arts(id, card_code) ON DELETE RESTRICT;

--
-- Name: alt_art_grants alt_art_grants_revoked_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.alt_art_grants
    ADD CONSTRAINT alt_art_grants_revoked_by_fkey FOREIGN KEY (revoked_by) REFERENCES public.users(id) ON DELETE SET NULL;

--
-- Name: alt_art_grants alt_art_grants_sent_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.alt_art_grants
    ADD CONSTRAINT alt_art_grants_sent_by_fkey FOREIGN KEY (sent_by) REFERENCES public.users(id) ON DELETE SET NULL;

--
-- Name: alt_art_grants alt_art_grants_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.alt_art_grants
    ADD CONSTRAINT alt_art_grants_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.users(id) ON DELETE SET NULL;

--
-- Name: alt_art_grants alt_art_grants_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.alt_art_grants
    ADD CONSTRAINT alt_art_grants_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

--
-- Name: alt_arts alt_arts_created_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.alt_arts
    ADD CONSTRAINT alt_arts_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id) ON DELETE SET NULL;

--
-- Name: alt_arts alt_arts_occasion_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.alt_arts
    ADD CONSTRAINT alt_arts_occasion_event_id_fkey FOREIGN KEY (occasion_event_id) REFERENCES public.events(id) ON DELETE SET NULL;

--
-- Name: alt_arts alt_arts_updated_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.alt_arts
    ADD CONSTRAINT alt_arts_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES public.users(id) ON DELETE SET NULL;

--
-- Name: banners banners_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.banners
    ADD CONSTRAINT banners_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE SET NULL;

--
-- Name: deck_cards deck_cards_deck_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.deck_cards
    ADD CONSTRAINT deck_cards_deck_id_fkey FOREIGN KEY (deck_id) REFERENCES public.decks(id) ON DELETE CASCADE;

--
-- Name: deck_tags deck_tags_deck_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.deck_tags
    ADD CONSTRAINT deck_tags_deck_id_fkey FOREIGN KEY (deck_id) REFERENCES public.decks(id) ON DELETE CASCADE;

--
-- Name: deck_tags deck_tags_tag_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.deck_tags
    ADD CONSTRAINT deck_tags_tag_id_fkey FOREIGN KEY (tag_id) REFERENCES public.tags(id) ON DELETE CASCADE;

--
-- Name: decks decks_event_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.decks
    ADD CONSTRAINT decks_event_id_fkey FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE SET NULL;

--
-- Name: decks decks_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.decks
    ADD CONSTRAINT decks_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

--
-- Name: game_players game_players_deck_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.game_players
    ADD CONSTRAINT game_players_deck_id_fkey FOREIGN KEY (deck_id) REFERENCES public.decks(id) ON DELETE SET NULL;

--
-- Name: game_players game_players_game_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.game_players
    ADD CONSTRAINT game_players_game_id_fkey FOREIGN KEY (game_id) REFERENCES public.games(id) ON DELETE CASCADE;

--
-- Name: game_players game_players_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.game_players
    ADD CONSTRAINT game_players_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;

--
-- Name: messages messages_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.messages
    ADD CONSTRAINT messages_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE SET NULL;

--
-- Name: refresh_tokens refresh_tokens_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.refresh_tokens
    ADD CONSTRAINT refresh_tokens_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

--
-- Name: reports reports_handled_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reports
    ADD CONSTRAINT reports_handled_by_fkey FOREIGN KEY (handled_by) REFERENCES public.users(id) ON DELETE SET NULL;

--
-- Name: reports reports_reported_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reports
    ADD CONSTRAINT reports_reported_user_id_fkey FOREIGN KEY (reported_user_id) REFERENCES public.users(id) ON DELETE CASCADE;

--
-- Name: reports reports_reporter_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.reports
    ADD CONSTRAINT reports_reporter_id_fkey FOREIGN KEY (reporter_id) REFERENCES public.users(id) ON DELETE CASCADE;

--
-- Name: tags tags_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.tags
    ADD CONSTRAINT tags_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

--
-- Name: user_backgrounds user_backgrounds_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_backgrounds
    ADD CONSTRAINT user_backgrounds_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

--
-- Name: user_blocks user_blocks_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_blocks
    ADD CONSTRAINT user_blocks_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

--
-- Name: user_monthly_stats user_monthly_stats_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_monthly_stats
    ADD CONSTRAINT user_monthly_stats_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

--
-- Name: user_permissions user_permissions_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_permissions
    ADD CONSTRAINT user_permissions_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

--
-- Name: user_wrapped user_wrapped_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.user_wrapped
    ADD CONSTRAINT user_wrapped_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE CASCADE;

--
-- PostgreSQL database dump complete
--
