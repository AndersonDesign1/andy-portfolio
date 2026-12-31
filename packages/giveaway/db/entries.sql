-- What the giveaway needs beside Graft's own tables. Run it after
-- `graft db migrate`; it's safe to run again.

-- Graft can't make a field unique yet, so the database does: one entry per
-- inbox on each route of each giveaway, even when two arrive at once.
CREATE UNIQUE INDEX IF NOT EXISTS giveaway_entries_one_per_inbox
  ON data_records (
    branch_id,
    (data->>'edition'),
    (data->>'route'),
    (data->>'emailKey')
  )
  WHERE collection = 'giveaway-entries';
