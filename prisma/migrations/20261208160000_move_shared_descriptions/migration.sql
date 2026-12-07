-- Descriptions: store a description once per design when every variant of the group has exactly the same text.
-- Variants then keep "" in Product.description (read through fillDescriptions). updatedAt is not touched.

BEGIN;
SET LOCAL lock_timeout = '30s';
SET LOCAL statement_timeout = 0;

CREATE TEMP TABLE _before ON COMMIT DROP AS
  SELECT md5(string_agg(id || '|' || description, '^' ORDER BY id)) AS h, count(*) AS n FROM "Product";

INSERT INTO "ProductText"("groupKey", "description")
  SELECT "groupKey", min(description)
  FROM "Product"
  WHERE "groupKey" IS NOT NULL
  GROUP BY "groupKey"
  HAVING count(*) > 1 AND count(DISTINCT description) = 1 AND min(description) <> ''  -- every variant has the same non-empty text
ON CONFLICT ("groupKey") DO NOTHING;

UPDATE "Product" p SET description = ''
  FROM "ProductText" t
  WHERE p."groupKey" = t."groupKey" AND p.description = t.description AND p.description <> '';

-- every product must read exactly the same text as before (own text, or the shared one when its own is empty)
DO $$
DECLARE b record; a_h text; a_n bigint;
BEGIN
  SELECT * INTO b FROM _before;
  SELECT md5(string_agg(p.id || '|' || CASE WHEN p.description = '' THEN coalesce(t.description, '') ELSE p.description END, '^' ORDER BY p.id)), count(*)
    INTO a_h, a_n
    FROM "Product" p LEFT JOIN "ProductText" t ON t."groupKey" = p."groupKey";
  IF a_n <> b.n OR a_h <> b.h THEN
    RAISE EXCEPTION 'Descriptions changed by the move (% rows before, % after)', b.n, a_n;
  END IF;
END $$;

COMMIT;
