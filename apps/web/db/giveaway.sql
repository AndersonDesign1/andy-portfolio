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
  domain_plan text NOT NULL CHECK (domain_plan IN ('have', 'buy')),
  domain text,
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
  UNIQUE (edition, email_key)
);

CREATE INDEX IF NOT EXISTS giveaway_entries_visitor
  ON giveaway_entries (visitor, updated_at);

-- Sign-in links and sessions for the private dashboard. Only hashes are kept.
CREATE TABLE IF NOT EXISTS giveaway_admin_tokens (
  token_hash text PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('link', 'session')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
