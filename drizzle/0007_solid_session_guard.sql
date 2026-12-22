CREATE FUNCTION public.identity_require_active_account_session() RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
	account_deleted_at timestamp with time zone;
BEGIN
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
--> statement-breakpoint
CREATE TRIGGER session_active_account_guard
BEFORE INSERT OR UPDATE OF user_id ON public.session
FOR EACH ROW
EXECUTE FUNCTION public.identity_require_active_account_session();
