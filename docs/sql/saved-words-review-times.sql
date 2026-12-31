-- Every flashcard answer writes when it was reviewed (packages/core/src/review.ts applySrsReview).
-- The live database had no such columns, so every answer was rejected and no word ever changed colour.
-- Safe to run again.
ALTER TABLE public.saved_words ADD COLUMN IF NOT EXISTS last_reviewed_at timestamptz;
ALTER TABLE public.saved_words ADD COLUMN IF NOT EXISTS last_correct_at timestamptz;
NOTIFY pgrst, 'reload schema';
