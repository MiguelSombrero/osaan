// The rehearsal's probes through staging's hosts, signed in as seeded users
// (the username is also the password). The gateway's certificate is checked
// against the cluster CA, which the caller reads from the cluster.
import { request } from 'node:https';

const UI = 'osaan.staging.test';
const ADMIN = 'admin.staging.test';
const MAX_REDIRECTS = 12;

// Cookies by host; paths and expiry do not matter within one sign-in.
class Jar {
  #cookies = new Map();

  absorb(host, setCookie = []) {
    const own = this.#cookies.get(host) ?? new Map();
    for (const line of setCookie) {
      const [pair, ...attributes] = line.split(';');
      const eq = pair.indexOf('=');
      const name = pair.slice(0, eq).trim();
      const value = pair.slice(eq + 1).trim();
      const gone = value === '' || attributes.some((a) => /^\s*max-age=0\s*$/i.test(a));
      if (gone) own.delete(name);
      else own.set(name, value);
    }
    this.#cookies.set(host, own);
  }

  header(host) {
    return [...(this.#cookies.get(host) ?? [])].map(([name, value]) => `${name}=${value}`).join('; ');
  }
}

function send(ca, jar, { url, method = 'GET', headers = {}, body }) {
  const target = new URL(url);
  return new Promise((resolve, reject) => {
    const cookie = jar.header(target.hostname);
    const req = request(
      {
        hostname: target.hostname,
        port: target.port || 443,
        path: target.pathname + target.search,
        method,
        ca,
        timeout: 30_000,
        headers: { ...(cookie ? { cookie } : {}), ...headers },
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          jar.absorb(target.hostname, res.headers['set-cookie']);
          resolve({ status: res.statusCode, location: res.headers.location, text: Buffer.concat(chunks).toString('utf8') });
        });
      },
    );
    req.on('timeout', () => req.destroy(new Error(`${method} ${target.hostname}${target.pathname} timed out`)));
    req.on('error', reject);
    req.end(body);
  });
}

// The form of Keycloak's sign-in page, found by its id without a pattern over the page.
export function loginFormAction(html) {
  const at = html.indexOf('kc-form-login');
  const start = at < 0 ? -1 : html.lastIndexOf('<form', at);
  const tag = start < 0 ? '' : html.slice(start, html.indexOf('>', at) + 1);
  const action = tag.match(/\baction="([^"]*)"/)?.[1];
  if (!action) throw new Error('Keycloak answered no sign-in form');
  return action.replaceAll('&amp;', '&');
}

// Follows redirects from `first` and fills in Keycloak's form when it comes up,
// until a page of `landsOn` answers.
async function signIn(ca, jar, first, user, landsOn) {
  let next = first;
  for (let hops = 0; hops < MAX_REDIRECTS; hops++) {
    const response = await send(ca, jar, next);
    const here = new URL(next.url);
    if (response.status >= 300 && response.status < 400 && response.location) {
      next = { url: new URL(response.location, next.url).href };
      continue;
    }
    if (response.status === 200 && here.hostname === landsOn) return response;
    if (response.status === 200 && response.text.includes('kc-form-login')) {
      const form = new URLSearchParams({ username: user, password: user, credentialId: '' }).toString();
      next = {
        url: new URL(loginFormAction(response.text), next.url).href,
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded', 'content-length': Buffer.byteLength(form) },
        body: form,
      };
      continue;
    }
    throw new Error(`signing in as ${user}: ${here.hostname}${here.pathname} answered ${response.status}`);
  }
  throw new Error(`signing in as ${user}: more than ${MAX_REDIRECTS} redirects`);
}

export class Session {
  constructor(ca, host) {
    this.ca = ca;
    this.host = host;
    this.jar = new Jar();
  }

  async json(path, { method = 'GET', body } = {}) {
    const payload = body === undefined ? undefined : JSON.stringify(body);
    const response = await send(this.ca, this.jar, {
      url: `https://${this.host}${path}`,
      method,
      headers: {
        accept: 'application/json',
        origin: `https://${this.host}`,
        ...(payload === undefined ? {} : { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) }),
      },
      body: payload,
    });
    let data = null;
    if (response.text) {
      try {
        data = JSON.parse(response.text);
      } catch {}
    }
    return { status: response.status, data };
  }
}

// Better Auth: the sign-in call answers where to go, Keycloak asks, the callback sets the session.
export async function signInToUi(ca, user) {
  const session = new Session(ca, UI);
  const started = await session.json('/api/auth/sign-in/social', { method: 'POST', body: { provider: 'keycloak', callbackURL: '/competences' } });
  if (started.status !== 200 || !started.data?.url) throw new Error(`osaan-ui did not start a sign-in: ${started.status}`);
  await signIn(ca, session.jar, { url: started.data.url }, user, UI);
  return session;
}

// The admin backend redirects /api/login to Keycloak and its callback sets the session.
export async function signInToAdmin(ca, user) {
  const session = new Session(ca, ADMIN);
  await signIn(ca, session.jar, { url: `https://${ADMIN}/api/login` }, user, ADMIN);
  return session;
}

const UNSAFE = /[^a-z0-9-]/g;

// What the rehearsal writes while the previous release runs: a skill the
// competence of a user keeps, and a skill whose deletion event is sent mid-update.
export async function writeMarkers(ca, runId) {
  const admin = await signInToAdmin(ca, 'anna');
  const ui = await signInToUi(ca, 'petri');
  const skills = {};
  for (const kind of ['keep', 'drop']) {
    const name = `rehearsal-${runId.toLowerCase().replace(UNSAFE, '')}-${kind}`;
    const created = await admin.json('/api/v1/admin/skills', { method: 'POST', body: { name } });
    if (created.status !== 201 || !created.data?.id) throw new Error(`creating the skill ${name} answered ${created.status}`);
    skills[kind] = { id: created.data.id, name };
  }
  const rated = await ui.json('/api/competences/me', {
    method: 'POST',
    body: [{ skillId: skills.keep.id, rating: 3 }, { skillId: skills.drop.id, rating: 4 }],
  });
  if (rated.status !== 201) throw new Error(`rating the marker skills answered ${rated.status}`);
  return { runId, skills, admin, ui };
}

async function competences(markers) {
  const profile = await markers.ui.json('/api/competences/me');
  if (profile.status !== 200) throw new Error(`reading the competence profile answered ${profile.status}`);
  return profile.data.competences ?? [];
}

// The previous release's data read by the release now running.
export async function dataProblems(markers) {
  const problems = [];
  try {
    const keep = (await competences(markers)).find((c) => c.skillName === markers.skills.keep.name);
    if (!keep) problems.push(`the competence in ${markers.skills.keep.name} is gone`);
    else if (keep.rating !== 3) problems.push(`the competence in ${markers.skills.keep.name} has rating ${keep.rating}, not 3`);
  } catch (err) {
    problems.push(err.message);
  }
  const listed = await markers.admin.json(`/api/v1/skills?query=${encodeURIComponent(markers.skills.keep.name)}&size=10`);
  if (listed.status !== 200) problems.push(`listing the marker skill answered ${listed.status}`);
  else if (!listed.data?.skills?.some((s) => s.id === markers.skills.keep.id)) problems.push(`the skill ${markers.skills.keep.name} is gone`);
  return problems;
}

// The user is still signed in with the session started before the update.
export async function sessionProblems(markers) {
  const problems = [];
  const ui = await markers.ui.json('/api/auth/get-session');
  if (ui.status !== 200 || !ui.data?.user) problems.push('osaan-ui no longer knows the session of petri');
  const admin = await markers.admin.json('/api/user');
  if (admin.status !== 200 || !admin.data?.authenticated) problems.push('the admin UI no longer knows the session of anna');
  return problems;
}

// True once the consumer has removed the competence in the skill whose deletion it was sent.
export async function eventArrived(markers, { wait = 180, interval = 3000, sleep }) {
  const deadline = Date.now() + wait * 1000;
  for (;;) {
    const left = (await competences(markers)).some((c) => c.skillName === markers.skills.drop.name);
    if (!left) return true;
    if (Date.now() > deadline) return false;
    await sleep(interval);
  }
}

export async function removeMarkers(ca, markers) {
  // The sessions may be the ones that did not survive.
  const admin = (await markers.admin.json('/api/user')).data?.authenticated ? markers.admin : await signInToAdmin(ca, 'anna');
  const errors = [];
  for (const { id, name } of Object.values(markers.skills)) {
    const deleted = await admin.json(`/api/v1/admin/skills/${id}`, { method: 'DELETE' });
    if (![204, 404].includes(deleted.status)) errors.push(`deleting ${name} answered ${deleted.status}`);
  }
  // The competences go with their skills, through the events.
  await markers.ui.json('/api/auth/sign-out', { method: 'POST', body: {} }).catch(() => {});
  if (errors.length > 0) throw new Error(errors.join('; '));
}
