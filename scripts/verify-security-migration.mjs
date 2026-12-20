import fs from 'node:fs';
import path from 'node:path';

const checks = [];
const assertCheck = (name, ok, detail) => {
  checks.push({ name, ok, detail });
  console.log(ok ? 'PASS' : 'FAIL', '|', name, '|', detail);
};

// 1. Verify migration 0015 structural & security invariants
const sql = fs.readFileSync('supabase/migrations/0015_complete_security_hardening.sql', 'utf8');
assertCheck('0015 wraps changes in BEGIN/COMMIT', /\bbegin;\s/i.test(sql) && /\bcommit;\s/i.test(sql), 'transactional');
assertCheck(
  '0015 balances dollar quotes',
  (sql.match(/\$\$/g) || []).length % 2 === 0 &&
    (sql.match(/\$fn\$/g) || []).length % 2 === 0 &&
    (sql.match(/\$body\$/g) || []).length % 2 === 0,
  'balanced',
);
assertCheck(
  '0015 pins search_path = \'\' on SECURITY DEFINER helpers',
  sql.includes("set search_path = ''"),
  'pinned empty search_path',
);
assertCheck(
  '0015 protects email_verified, id, created_at, academic scope',
  sql.includes('new.email_verified is distinct from old.email_verified') &&
    sql.includes('new.college_id is distinct from old.college_id') &&
    sql.includes('new.branch_id is distinct from old.branch_id') &&
    sql.includes('new.semester_id is distinct from old.semester_id') &&
    sql.includes('new.academic_year is distinct from old.academic_year') &&
    sql.includes('new.id is distinct from old.id'),
  'all privileged columns locked',
);
assertCheck(
  '0015 removes pg_trigger_depth() bypass in profile & project triggers',
  !/if\s+[^;]*pg_trigger_depth\(\)\s*>\s*1/i.test(sql),
  'no trigger-depth bypass in active SQL',
);
assertCheck(
  '0015 restricts profiles SELECT to self/admin & adds get_same_branch_peers RPC',
  sql.includes('create policy "Profiles readable by self or admin"') &&
    sql.includes('create or replace function public.get_same_branch_peers'),
  'peer isolation enforced',
);
assertCheck(
  '0015 uses column-level UPDATE grants on public.profiles',
  sql.includes("grant update (%I) on public.profiles to authenticated") &&
    sql.includes('revoke all on public.profiles from public, anon, authenticated;'),
  'least-privilege UPDATE columns',
);
assertCheck(
  '0015 revokes sync_contributor_badges from PUBLIC/anon/authenticated',
  sql.includes('revoke all on function public.sync_contributor_badges(uuid) from public, anon, authenticated;'),
  'internal RPC locked',
);
assertCheck(
  '0015 blocks anon invite_code, uploader_id, alert settings',
  sql.includes("revoke all on public.teams from anon;") &&
    sql.includes("revoke all on public.resources from anon;") &&
    sql.includes("revoke all on public.platform_settings from anon;"),
  'column-level anon SELECT applied',
);
assertCheck(
  '0015 fixes team_join_requests self-approval & team_members owner escalation',
  sql.includes("with check (user_id = auth.uid() and status = 'withdrawn')") &&
    sql.includes('protect_team_member_role'),
  'team escalation fixed',
);
assertCheck(
  '0015 splits anon vs authenticated policies for catalog tables',
  sql.includes('"Active colleges readable by anon"') &&
    sql.includes('"Active branches readable by anon"') &&
    sql.includes('"Approved resources readable by anon"') &&
    sql.includes('"College departments readable by anon"') &&
    sql.includes('"College reps readable by anon"'),
  'anon never evaluates is_admin_role()',
);

// 2. Verify app code invariants
const sessionCode = fs.readFileSync('src/lib/supabase/session.ts', 'utf8');
assertCheck(
  'session.ts peer query uses get_same_branch_peers RPC (no direct peer accessToken query)',
  sessionCode.includes('/rpc/get_same_branch_peers') &&
    !/\/profiles\?college_id=eq\.\$\{collegeId\}[\s\S]{0,220}accessToken:\s*token/.test(sessionCode),
  'direct peer query replaced',
);

const verifyTokenCode = fs.readFileSync('src/app/api/auth/verify-token/route.ts', 'utf8');
assertCheck(
  'verify-token requires email_confirmed_at before setting email_verified=true',
  verifyTokenCode.includes('session.user.email_confirmed_at && isSupabaseAdminConfigured()'),
  'email verification forged-token guard present',
);

const publicProfileCode = fs.readFileSync('src/lib/student-profiles.ts', 'utf8');
assertCheck(
  'student-profiles masks verifiedMethod and role for non-owners',
  publicProfileCode.includes("role: isOwner ? row.role : 'student'") &&
    publicProfileCode.includes('verifiedMethod: isOwner ? (row.verified_method ?? null) : null'),
  'public profile leakage closed',
);

// 3. Scan 'use client' components for any service_role/secret key usage
let clientLeaks = [];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(ts|tsx)$/.test(entry.name)) {
      const content = fs.readFileSync(full, 'utf8');
      if (/^['"]use client['"]/.test(content.trimStart())) {
        if (/SUPABASE_SERVICE_ROLE_KEY|sb_secret_|useServiceRole\s*:\s*true/.test(content)) {
          clientLeaks.push(full);
        }
      }
    }
  }
}
walk('src');
assertCheck(
  'Zero service_role or secret keys in client components',
  clientLeaks.length === 0,
  clientLeaks.length === 0 ? 'clean' : clientLeaks.join(', '),
);

const failed = checks.filter((c) => !c.ok);
console.log(`SECURITY_SUMMARY: ${checks.length - failed.length}/${checks.length} passed`);
process.exitCode = failed.length > 0 ? 1 : 0;
