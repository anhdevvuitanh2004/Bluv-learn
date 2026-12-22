import type { Pool } from 'pg';

export async function backfillLessonProgressVersions(pool: Pool): Promise<number> {
  const result = await pool.query(
    `with exact_matches as (
       select
         progress.user_id,
         progress.lesson_id,
         progress.content_revision_hash,
         (array_agg(lesson.content_version_id))[1] as content_version_id
       from lesson_progress as progress
       join lesson_versions as lesson
         on lesson.lesson_id = progress.lesson_id
        and lesson.content_revision_hash = progress.content_revision_hash
       where progress.content_version_id is null
       group by progress.user_id, progress.lesson_id, progress.content_revision_hash
       having count(*) = 1
     )
     update lesson_progress as progress
        set content_version_id = exact_matches.content_version_id
       from exact_matches
      where progress.user_id = exact_matches.user_id
        and progress.lesson_id = exact_matches.lesson_id
        and progress.content_revision_hash = exact_matches.content_revision_hash
        and progress.content_version_id is null
     returning progress.user_id`,
  );
  return result.rowCount ?? 0;
}
