-- Release 2: drivers sign in with light accounts made by their carrier's dispatcher
-- (grilling decision 4). A new enum value cannot be used in the transaction that adds it,
-- so the rest is in the next migration.
alter type app.role add value if not exists 'driver';
