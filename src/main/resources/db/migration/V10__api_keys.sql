-- Personal API keys: services and scripts call /api and /mcp as the person who made the key.
-- Only the SHA-256 of a key is kept; the key itself is shown once, when it is made.
create table api_key (
    id           uuid primary key,
    subject      varchar(64) not null,
    name         varchar(80) not null,
    prefix       varchar(16) not null,
    hash         varchar(64) not null unique,
    created_at   timestamptz not null,
    last_used_at timestamptz
);
create index api_key_subject on api_key (subject);
