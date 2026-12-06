#!/usr/bin/env bash
# 로컬 PostgreSQL 로 스키마·RLS 시험: PGURL=postgres://... bash tests/sql/run.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
P="psql ${PGURL:-} -v ON_ERROR_STOP=1 -q -o /dev/null"
$P -c 'drop database if exists ieum_test' -c 'create database ieum_test'
T="psql ${PGURL:-} -d ieum_test -v ON_ERROR_STOP=1 -q"
for f in tests/sql/supabase-stub.sql supabase/migrations/0001_init.sql supabase/migrations/0001_init.sql supabase/migrations/0002_auto_drafts.sql supabase/migrations/0002_auto_drafts.sql supabase/migrations/0003_real_school_types.sql supabase/migrations/0003_real_school_types.sql tests/sql/grants.sql supabase/seed-policies.sql supabase/seed-sample-schools.sql supabase/seed-sample-schools.sql supabase/migrations/0007_news.sql supabase/migrations/0007_news.sql supabase/migrations/0008_visits.sql supabase/migrations/0008_visits.sql; do
  $T -o /dev/null -f "$f" 2>&1 | grep -v NOTICE || true
done
$T -At -f tests/sql/rls-test.sql 2>&1 | grep -v NOTICE | tail -1
