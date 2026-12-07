-- Security audit 2026-12-07: ST-02. Run once; safe to re-run. Same values as schema.sql.
-- 10 MB per file; images and PDF only (the admin has no video upload, video blocks use links).
UPDATE storage.buckets
SET file_size_limit = 10485760,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif',
                               'image/svg+xml', 'image/x-icon', 'image/vnd.microsoft.icon', 'application/pdf']
WHERE id = 'media';
