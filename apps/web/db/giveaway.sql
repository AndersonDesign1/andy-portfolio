-- Giveaway entries, in their own Neon project ("portfolio-giveaway"), apart
-- from the database the AI chat uses. Safe to run more than once.

CREATE TABLE IF NOT EXISTS giveaway_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  edition text NOT NULL,
  -- As typed, for writing back; email_key is what makes an entry unique.
  email text NOT NULL,
  email_key text NOT NULL,
  name text NOT NULL,
  business text NOT NULL,
  business_key text NOT NULL,
  presence text NOT NULL,
  about text NOT NULL,
  goal text NOT NULL,
  -- 'free' is the giveaway; 'discount' asks for a price on a bigger project.
  route text NOT NULL DEFAULT 'free' CHECK (route IN ('free', 'discount')),
  -- Only the free route asks about a domain and about later maintenance.
  domain_plan text CHECK (domain_plan IN ('have', 'buy')),
  domain text,
  maintenance text CHECK (maintenance IN ('yes', 'no', 'unsure')),
  -- The conditions they ticked, word for word, and when.
  agreed_terms text[] NOT NULL,
  agreed_at timestamptz NOT NULL DEFAULT now(),
  offers_opt_in boolean NOT NULL DEFAULT false,
  visitor text NOT NULL,
  confirm_token_hash text UNIQUE,
  confirm_sent_at timestamptz,
  confirm_sends integer NOT NULL DEFAULT 0,
  confirmed_at timestamptz,
  decision text NOT NULL DEFAULT 'undecided'
    CHECK (decision IN ('undecided', 'winner', 'offer', 'declined')),
  discount integer CHECK (discount BETWEEN 1 AND 100),
  personal_line text NOT NULL DEFAULT '',
  result_sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (edition, route, email_key)
);

-- Brings a table made before the discount route up to date.
ALTER TABLE giveaway_entries
  ADD COLUMN IF NOT EXISTS route text NOT NULL DEFAULT 'free'
    CHECK (route IN ('free', 'discount')),
  ADD COLUMN IF NOT EXISTS maintenance text
    CHECK (maintenance IN ('yes', 'no', 'unsure')),
  ALTER COLUMN domain_plan DROP NOT NULL,
  DROP CONSTRAINT IF EXISTS giveaway_entries_edition_email_key_key;

CREATE UNIQUE INDEX IF NOT EXISTS giveaway_entries_edition_route_email_key_key
  ON giveaway_entries (edition, route, email_key);

CREATE INDEX IF NOT EXISTS giveaway_entries_visitor
  ON giveaway_entries (visitor, updated_at);

-- Sign-in links and sessions for the private dashboard. Only hashes are kept.
CREATE TABLE IF NOT EXISTS giveaway_admin_tokens (
  token_hash text PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('link', 'session')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
