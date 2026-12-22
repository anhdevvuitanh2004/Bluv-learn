export function createPostgresAccountDeletionAdapter(pool) {
  const transactionRunner = {
    async run(operation) {
      const client = await pool.connect();
      let transactionOpen = false;
      let releaseError;

      try {
        await client.query('begin');
        transactionOpen = true;
        const result = await operation(client);
        await client.query('commit');
        transactionOpen = false;
        return result;
      } catch (error) {
        if (transactionOpen) {
          try {
            await client.query('rollback');
            transactionOpen = false;
          } catch (rollbackError) {
            releaseError = new Error('account_deletion_transaction_rollback_failed');
            throw new AggregateError([error, rollbackError], 'account_deletion_transaction_failed');
          }
        }
        throw error;
      } finally {
        client.release(releaseError);
      }
    },
  };

  const repository = {
    async findAccount(userId, transaction) {
      const executor = transaction ?? pool;
      const result = await executor.query(
        `select
           u.id,
           u.email,
           u.email_verified as "emailVerified",
           u.preferred_locale as "preferredLocale",
           u.deleted_at as "deletedAt",
           pending.expires_at as "purgeAt"
         from "user" u
         left join account_deletion_proofs pending
           on pending.user_id = u.id and pending.consumed_at is null
         where u.id = $1
         ${transaction ? 'for update of u' : ''}`,
        [userId],
      );
      const account = result.rows[0];
      if (!account) return null;
      if (account.preferredLocale !== 'en' && account.preferredLocale !== 'vi') {
        throw new Error('account_deletion_locale_invalid_in_storage');
      }
      return {
        id: account.id,
        email: account.email,
        emailVerified: account.emailVerified,
        preferredLocale: account.preferredLocale,
        deletedAt: account.deletedAt,
        purgeAt: account.purgeAt,
      };
    },

    async markPendingDeletion(transaction, input) {
      const updated = await transaction.query(
        `update "user"
         set deleted_at = $2, updated_at = $2
         where id = $1 and deleted_at is null and email_verified = true
         returning id`,
        [input.userId, input.deletedAt],
      );
      if (updated.rowCount !== 1) throw new Error('account_deletion_account_not_active_or_verified');

      await transaction.query(
        `insert into account_deletion_proofs (proof_digest, user_id, expires_at)
         values ($1, $2, $3)`,
        [input.proofDigest, input.userId, input.purgeAt],
      );
    },

    async revokeSessions(transaction, userId) {
      await transaction.query('delete from session where user_id = $1', [userId]);
    },

    async findCancellationProof(digest) {
      const result = await pool.query(
        `select p.user_id as "userId", p.proof_digest as digest,
                p.expires_at as "expiresAt", p.consumed_at as "consumedAt"
         from account_deletion_proofs p
         join "user" u on u.id = p.user_id
         where p.proof_digest = $1 and u.deleted_at is not null`,
        [digest],
      );
      return result.rows[0] ?? null;
    },

    async cancelPendingDeletion(transaction, input) {
      const result = await transaction.query(
        `select p.user_id as "userId", p.expires_at as "expiresAt",
                p.consumed_at as "consumedAt", u.deleted_at as "deletedAt"
         from account_deletion_proofs p
         join "user" u on u.id = p.user_id
         where p.proof_digest = $1
         for update of p`,
        [input.proofDigest],
      );
      const proof = result.rows[0];
      if (!proof || proof.deletedAt === null) return { status: 'invalid' };
      if (proof.consumedAt !== null) return { status: 'consumed' };
      if (new Date(proof.expiresAt).getTime() <= input.now.getTime()) return { status: 'expired' };

      const consumed = await transaction.query(
        `update account_deletion_proofs
         set consumed_at = $2
         where proof_digest = $1 and consumed_at is null and expires_at > $2
         returning user_id`,
        [input.proofDigest, input.now],
      );
      if (consumed.rowCount !== 1) return { status: 'expired' };

      const userId = consumed.rows[0].user_id;
      const restored = await transaction.query(
        `update "user"
         set deleted_at = null, updated_at = $2
         where id = $1 and deleted_at is not null
         returning id`,
        [userId, input.now],
      );
      if (restored.rowCount !== 1) throw new Error('account_deletion_restore_state_changed');
      return { status: 'cancelled' };
    },

    async listExpiredAccounts(now) {
      const result = await pool.query(
        `select u.id as "userId"
         from "user" u
         join account_deletion_proofs p on p.user_id = u.id
         where u.deleted_at is not null
           and p.consumed_at is null
           and p.expires_at <= $1
         order by p.expires_at, u.id`,
        [now],
      );
      return result.rows;
    },

    async purgeExpiredAccount(transaction, input) {
      const accountResult = await transaction.query(
        `select id, email, deleted_at as "deletedAt"
         from "user"
         where id = $1
         for update`,
        [input.userId],
      );
      const account = accountResult.rows[0];
      if (!account || account.deletedAt === null) return false;

      const proofResult = await transaction.query(
        `select proof_digest, expires_at as "expiresAt", consumed_at as "consumedAt"
         from account_deletion_proofs
         where user_id = $1 and consumed_at is null
         for update`,
        [input.userId],
      );
      const proof = proofResult.rows[0];
      if (!proof || new Date(proof.expiresAt).getTime() > input.now.getTime()) return false;

      await transaction.query('delete from verification where identifier = $1', [account.email]);
      const deleted = await transaction.query(
        `delete from "user"
         where id = $1 and deleted_at is not null
         returning id`,
        [input.userId],
      );
      return deleted.rowCount === 1;
    },
  };

  const purgeAdapter = {
    listExpiredAccounts(now) {
      return repository.listExpiredAccounts(now);
    },
    purgeExpiredAccount(userId, now) {
      return transactionRunner.run((transaction) => repository.purgeExpiredAccount(transaction, { userId, now }));
    },
  };

  return { repository, transactionRunner, purgeAdapter };
}
