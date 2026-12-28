-- Brand identities: who a label prints as (name, return address, logo). An
-- account has any number of them, such as a person, their company and their
-- band; each record is assigned one. What was the account's only sender
-- becomes its first brand, assigned to everything it has.
create table brand (
    user_id         varchar(64) not null,
    id              varchar(64) not null,
    created_at      timestamptz not null,
    name            varchar(300) not null default '',
    company         varchar(300),
    street          varchar(300),
    house_number    varchar(40),
    postal_code     varchar(40),
    city            varchar(200),
    region          varchar(100),
    country         char(2) not null default 'DE',
    logo            bytea,
    logo_type       varchar(100),
    logo_updated_at timestamptz,
    primary key (user_id, id)
);

insert into brand (user_id, id, created_at, name, company, street, house_number, postal_code, city, region, country, logo, logo_type, logo_updated_at)
select user_id, 'main', now(), name, company, street, house_number, postal_code, city, region, country, logo, logo_type, logo_updated_at
from profile;

-- The brand new records get.
alter table profile add column default_brand_id varchar(64) not null default 'main';
alter table profile alter column default_brand_id drop default;

alter table profile
    drop column name,
    drop column company,
    drop column street,
    drop column house_number,
    drop column postal_code,
    drop column city,
    drop column region,
    drop column country,
    drop column logo,
    drop column logo_type,
    drop column logo_updated_at;

-- Checked at commit, so an account's rows can be written and removed in any order.
do $$
declare t text;
begin
  foreach t in array array['contact', 'inventory_item', 'storage_location', 'recipe', 'sign', 'box'] loop
    execute format('alter table %I add column brand_id varchar(64) not null default ''main''', t);
    execute format('alter table %I alter column brand_id drop default', t);
    execute format('alter table %I add constraint %I foreign key (user_id, brand_id) references brand (user_id, id) deferrable initially deferred', t, t || '_brand');
    execute format('create index %I on %I (user_id, brand_id)', t || '_brand_idx', t);
  end loop;
end $$;
