-- The working roles may use the schema but never create anything in it.
-- scripts/db.sh creates the roles themselves, because they belong to the whole server.
revoke all on schema public from public;
grant usage on schema public to taskapp_accounts, taskapp_product;

-- Undo
grant usage on schema public to public;
revoke usage on schema public from taskapp_accounts, taskapp_product;
