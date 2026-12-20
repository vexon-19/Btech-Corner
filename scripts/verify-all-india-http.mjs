import { spawn } from 'node:child_process';
import http from 'node:http';

const PORT = 3199;

function req(path, opts = {}) {
  return new Promise((resolve) => {
    const r = http.request(
      {
        host: '127.0.0.1',
        port: PORT,
        path,
        method: opts.method || 'GET',
        headers: opts.headers || {},
      },
      (res) => {
        let body = '';
        res.on('data', (c) => {
          body += c;
        });
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
      },
    );
    r.on('error', (err) => resolve({ status: 0, error: err.message, body: '' }));
    if (opts.body) r.write(opts.body);
    r.end();
  });
}

(async () => {
  const srv = spawn(
    process.execPath,
    ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', String(PORT)],
    { stdio: 'ignore' },
  );

  try {
    let ready = false;
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 300));
      const p = await req('/');
      if (p.status > 0) {
        ready = true;
        break;
      }
    }
    if (!ready) {
      console.error('SERVER_NOT_READY');
      process.exit(1);
    }

    const checks = [];
    const check = (name, ok, detail) => {
      checks.push({ name, ok, detail });
      console.log(ok ? 'PASS' : 'FAIL', '|', name, '|', detail);
    };

    // 1. Homepage: Admin ONLY in footer, NOT in header; Colleges excluded from nav; remaining 8 navbar items present
    const home = await req('/');
    const headerMatch = home.body.match(/<header[\s\S]*?<\/header>/i);
    const footerMatch = home.body.match(/<footer[\s\S]*?<\/footer>/i);
    const headerHtml = headerMatch ? headerMatch[0] : '';
    const footerHtml = footerMatch ? footerMatch[0] : '';
    check('GET /', home.status === 200, `status=${home.status}`);
    check(
      'Homepage omits full-page InitialLoader',
      !home.body.includes('Skip Intro') && !home.body.includes('btech-corner-session-loaded'),
      `hasSkipIntro=${home.body.includes('Skip Intro')}`,
    );
    check(
      'Header excludes /admin button',
      !/href="\/admin/.test(headerHtml),
      `headerHasAdmin=${/href="\/admin/.test(headerHtml)}`,
    );
    check(
      'Header excludes /colleges link',
      !/href="\/colleges(?:["/?#])/.test(headerHtml) && !headerHtml.includes('>Colleges<'),
      `headerHasColleges=${/href="\/colleges(?:["/?#])/.test(headerHtml) || headerHtml.includes('>Colleges<')}`,
    );
    check(
      'Footer excludes /colleges nav link',
      !/href="\/colleges(?:["/?#])/.test(footerHtml),
      `footerHasColleges=${/href="\/colleges(?:["/?#])/.test(footerHtml)}`,
    );
    check(
      'Footer includes /admin button',
      /href="\/admin/.test(footerHtml),
      `footerHasAdmin=${/href="\/admin/.test(footerHtml)}`,
    );
    check(
      'Footer uses exact navbar logo asset',
      footerHtml.includes('btech-corner-mark.webp') &&
        headerHtml.includes('btech-corner-mark.webp') &&
        !footerHtml.includes('viewBox="0 0 32 32"'),
      `footerHasMark=${footerHtml.includes('btech-corner-mark.webp')} footerHasOldSvg=${footerHtml.includes('viewBox="0 0 32 32"')}`,
    );
    for (const label of [
      'Home',
      'Study Hub',
      'Teams',
      'Community',
      'Events',
      'Opportunities',
      'AI Assistant',
      'Profile',
    ]) {
      check(`Navbar item: ${label}`, headerHtml.includes(label), `present=${headerHtml.includes(label)}`);
    }

    // 2. Public pages return 200
    for (const route of [
      '/register',
      '/login?reason=auth_required&next=%2Fteams',
      '/colleges',
      '/about',
      '/founder',
      '/contact',
    ]) {
      const r = await req(route);
      check(`GET ${route}`, r.status === 200, `status=${r.status}`);
    }

    // 2b. Contextual guest-access screens return 200 with tailored copy & zero protected data
    const contextualPages = [
      ['/teams', 'Your Next Big Project Starts With a Team.'],
      ['/community', 'Join the BTech Corner Community.'],
      ['/resources', 'Your Study Hub Awaits.'],
      ['/events', "Discover What's Happening Around You."],
      ['/contributors', 'Discover the Student Community Rankings.'],
      ['/opportunities', 'Unlock Student Opportunities Across India.'],
      ['/ai-assistant', 'Meet SHREE AI'],
      ['/profile', 'Your BTech Corner Journey Starts Here.'],
    ];
    for (const [route, expectedHeading] of contextualPages) {
      const r = await req(route);
      const hasHeading =
        r.body.includes(expectedHeading) ||
        r.body.includes(expectedHeading.replaceAll("'", '&#x27;'));
      check(
        `Contextual guest page ${route}`,
        r.status === 200 && hasHeading && !r.body.includes('/api/resources/'),
        `status=${r.status} hasHeading=${hasHeading}`,
      );
    }

    // 2c. /study-hub redirects to /resources; /rep still hard-redirects to login
    const studyHubRedir = await req('/study-hub');
    check(
      'GET /study-hub redirects to /resources',
      (studyHubRedir.status === 307 || studyHubRedir.status === 302 || studyHubRedir.status === 308) &&
        String(studyHubRedir.headers.location || '').includes('/resources'),
      `status=${studyHubRedir.status} loc=${studyHubRedir.headers.location || ''}`,
    );
    const repRedir = await req('/rep');
    check(
      'Protected page guard /rep',
      (repRedir.status === 307 || repRedir.status === 302 || repRedir.status === 303) &&
        String(repRedir.headers.location || '').includes('/login'),
      `status=${repRedir.status} loc=${repRedir.headers.location || ''}`,
    );

    // 3. /login?reason=auth_required shows required sign-in message
    const loginGate = await req('/login?reason=auth_required&next=%2Fteams');
    check(
      'GET /login shows Sign in to access this feature.',
      loginGate.status === 200 && loginGate.body.includes('Sign in to access this feature.'),
      `status=${loginGate.status}`,
    );

    // 4. /@nonexistent_user_qa rewrites via src/proxy.ts to /u/... (404, not 500)
    const at = await req('/@nonexistent_user_qa');
    check('GET /@nonexistent_user_qa rewrite', at.status === 404, `status=${at.status}`);

    // 5. Public APIs
    const colApi = await req('/api/colleges');
    check(
      'GET /api/colleges',
      colApi.status === 200 && colApi.body.includes('"colleges"'),
      `status=${colApi.status}`,
    );
    const unameReserved = await req('/api/auth/check-username?username=admin');
    check(
      'GET /api/auth/check-username (reserved)',
      unameReserved.status === 200 && unameReserved.body.includes('"available":false'),
      `body=${unameReserved.body.slice(0, 120)}`,
    );
    const unameValid = await req('/api/auth/check-username?username=qa_unique_999123');
    check(
      'GET /api/auth/check-username (valid)',
      unameValid.status === 200 && unameValid.body.includes('"available":true'),
      `body=${unameValid.body.slice(0, 120)}`,
    );
    const evApi = await req('/api/events');
    check('Auth guard /api/events', evApi.status === 401, `status=${evApi.status}`);
    const shreePostApi = await req('/api/shree/chat', { method: 'POST', body: '{}' });
    check('Auth guard POST /api/shree/chat', shreePostApi.status === 401, `status=${shreePostApi.status}`);
    const oppApi = await req('/api/opportunities');
    check('Auth guard /api/opportunities', oppApi.status === 401, `status=${oppApi.status}`);
    const indiaApi = await req('/api/community/discussions?feedScope=india');
    check('Auth guard /api/community/discussions?feedScope=india', indiaApi.status === 401, `status=${indiaApi.status}`);
    const teamsApi = await req('/api/teams');
    check('Auth guard /api/teams', teamsApi.status === 401, `status=${teamsApi.status}`);
    const projectsApi = await req('/api/teams/projects');
    check('Auth guard /api/teams/projects', projectsApi.status === 401, `status=${projectsApi.status}`);
    const adminRepApi = await req('/api/admin/representatives');
    check('Auth guard /api/admin/representatives', adminRepApi.status === 401, `status=${adminRepApi.status}`);
    const repOverviewApi = await req('/api/rep/overview');
    check('Auth guard /api/rep/overview', repOverviewApi.status === 401, `status=${repOverviewApi.status}`);
    const repResApi = await req('/api/rep/resources');
    check('Auth guard /api/rep/resources', repResApi.status === 401, `status=${repResApi.status}`);
    const repModApi = await req('/api/rep/moderation');
    check('Auth guard /api/rep/moderation', repModApi.status === 401, `status=${repModApi.status}`);
    for (const [label, body] of [
      ['clear_all', '{"action":"clear_all"}'],
      ['dismiss', '{"action":"dismiss","id":"00000000-0000-4000-8000-000000000001"}'],
      ['restore', '{"action":"restore","ids":["00000000-0000-4000-8000-000000000001"]}'],
      ['markAllRead', '{"markAllRead":true}'],
    ]) {
      const nRes = await req('/api/notifications', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body,
      });
      const cc = String(nRes.headers['cache-control'] || '');
      check(
        `Auth guard PATCH /api/notifications (${label})`,
        nRes.status === 401 && cc.includes('no-store'),
        `status=${nRes.status} cc=${cc}`,
      );
    }
    const healthApi = await req('/api/health/india-network');
    let healthJson = null;
    try {
      healthJson = JSON.parse(healthApi.body);
    } catch {
      healthJson = null;
    }
    const validHealthStatus =
      healthJson &&
      ['ready', 'missing_schema', 'unavailable'].includes(healthJson.status) &&
      Array.isArray(healthJson.missingItems) &&
      typeof healthJson.features === 'object' &&
      healthJson.features !== null;
    const noSecretsInHealth = !/service_role|sb_secret_|password|token/i.test(healthApi.body);
    check(
      'GET /api/health/india-network',
      (healthApi.status === 200 || healthApi.status === 503) &&
        Boolean(validHealthStatus) &&
        noSecretsInHealth,
      `status=${healthApi.status} state=${healthJson?.status ?? 'invalid'}`,
    );

    // 6. Media path traversal guard
    const badMedia = await req('/api/network/media?path=../../etc/passwd');
    check('Media traversal blocked', badMedia.status === 400, `status=${badMedia.status}`);

    // 6b. Protected Study Hub checks (homepage hides /api/resources; direct /resources & /resources/[id] redirect to login)
    check(
      'Homepage excludes /api/resources links for guests',
      !home.body.includes('/api/resources/') && home.body.includes('Your Study Hub Awaits'),
      `hasResourceApi=${home.body.includes('/api/resources/')} hasGate=${home.body.includes('Your Study Hub Awaits')}`,
    );
    const resDetailPage = await req('/resources/00000000-0000-4000-8000-000000000001');
    check(
      'GET /resources/[id] shows guest gate without resource leak',
      resDetailPage.status === 200 &&
        resDetailPage.body.includes('Your Study Hub Awaits.') &&
        !resDetailPage.body.includes('/api/resources/00000000-0000-4000-8000-000000000001/file'),
      `status=${resDetailPage.status}`,
    );
    const contribApi = await req('/api/contributors');
    check(
      'Auth guard /api/contributors',
      contribApi.status === 401 && String(contribApi.headers['cache-control'] || '').includes('no-store'),
      `status=${contribApi.status}`,
    );

    // 7. Auth & Admin route guards (must return 401/403 or redirect, never 200)
    for (const api of [
      '/api/resources',
      '/api/resources/00000000-0000-4000-8000-000000000001',
      '/api/resources/00000000-0000-4000-8000-000000000001/file?mode=download',
      '/api/resources/00000000-0000-4000-8000-000000000001/file?mode=preview',
      '/api/resources/00000000-0000-4000-8000-000000000001/file?mode=cover',
      '/api/resources/00000000-0000-4000-8000-000000000001/preview',
      '/api/notifications',
      '/api/profile/verification',
      '/api/profile/verification/document?id=00000000-0000-4000-8000-000000000001',
      '/api/admin/colleges',
      '/api/admin/verifications',
      '/api/admin/events',
    ]) {
      const r = await req(api);
      check(`Auth guard ${api}`, r.status === 401 || r.status === 403, `status=${r.status}`);
    }
    for (const pg of [
      '/notifications',
      '/dashboard/verification',
      '/admin/colleges',
      '/admin/representatives',
      '/admin/verifications',
      '/admin/events',
    ]) {
      const r = await req(pg);
      check(
        `Page guard ${pg}`,
        r.status === 307 || r.status === 302 || r.status === 303,
        `status=${r.status} loc=${r.headers.location || ''}`,
      );
    }

    const failed = checks.filter((c) => !c.ok);
    console.log(`SUMMARY: ${checks.length - failed.length}/${checks.length} passed`);
    process.exitCode = failed.length > 0 ? 1 : 0;
  } finally {
    srv.kill('SIGTERM');
  }
})();
