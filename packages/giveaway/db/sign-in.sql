-- The private dashboard's sign-in, beside the entries it opens. Better Auth
-- keeps the first five tables; the last one slows down repeated tries. It's
-- safe to run again.

CREATE TABLE IF NOT EXISTS giveaway_auth_user (
  id text PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  email_verified boolean NOT NULL DEFAULT false,
  image text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS giveaway_auth_session (
  id text PRIMARY KEY,
  token text NOT NULL UNIQUE,
  user_id text NOT NULL REFERENCES giveaway_auth_user (id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  ip_address text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS giveaway_auth_session_user
  ON giveaway_auth_session (user_id);

CREATE TABLE IF NOT EXISTS giveaway_auth_account (
  id text PRIMARY KEY,
  account_id text NOT NULL,
  provider_id text NOT NULL,
  user_id text NOT NULL REFERENCES giveaway_auth_user (id) ON DELETE CASCADE,
  access_token text,
  refresh_token text,
  id_token text,
  access_token_expires_at timestamptz,
  refresh_token_expires_at timestamptz,
  scope text,
  password text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS giveaway_auth_account_user
  ON giveaway_auth_account (user_id);

CREATE TABLE IF NOT EXISTS giveaway_auth_verification (
  id text PRIMARY KEY,
  identifier text NOT NULL,
  value text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS giveaway_auth_verification_identifier
  ON giveaway_auth_verification (identifier);

CREATE TABLE IF NOT EXISTS giveaway_auth_jwks (
  id text PRIMARY KEY,
  public_key text NOT NULL,
  private_key text NOT NULL,
  alg text,
  crv text,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz
);

CREATE TABLE IF NOT EXISTS giveaway_sign_in_tries (
  visitor text PRIMARY KEY,
  wrong integer NOT NULL DEFAULT 0,
  wrong_at timestamptz,
  wait_until timestamptz,
  links integer NOT NULL DEFAULT 0,
  link_at timestamptz
);
