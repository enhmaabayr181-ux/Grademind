-- Apply before publishing the updated training form. Preserve existing zero values.
ALTER TABLE public.gm_teacher_development
  ALTER COLUMN hours DROP DEFAULT,
  ALTER COLUMN hours DROP NOT NULL;
