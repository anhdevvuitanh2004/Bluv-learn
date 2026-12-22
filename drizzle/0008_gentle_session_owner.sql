CREATE OR REPLACE FUNCTION public.identity_require_active_account_session() RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
	account_deleted_at timestamp with time zone;
BEGIN
	IF TG_OP = 'UPDATE' AND OLD.user_id IS DISTINCT FROM NEW.user_id THEN
		RAISE EXCEPTION 'session_owner_change_forbidden'
			USING ERRCODE = '23514', CONSTRAINT = 'session_user_immutable';
	END IF;

	SELECT deleted_at
	INTO account_deleted_at
	FROM public."user"
	WHERE id = NEW.user_id
	FOR UPDATE;

	IF NOT FOUND OR account_deleted_at IS NOT NULL THEN
		RAISE EXCEPTION 'account_pending_deletion'
			USING ERRCODE = '23514', CONSTRAINT = 'session_requires_active_account';
	END IF;

	RETURN NEW;
END;
$$;
