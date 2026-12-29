// Can players' feedback still get through? Run every day by .github/workflows/feedback-check.yml; it files nothing.
// It asks GitHub whether the feedback key still opens the private repository, may still file issues and files there, and
// when it runs out; and the live relay whether feedback is on. If anything is wrong (or the key has under 14 days left), it
// opens an issue here, assigned to the owner, so GitHub emails them; once all is well it closes it again.
// This repository is public: the issue says what to do, never the key or the private repository's name.
// Env: FEEDBACK_TOKEN, FEEDBACK_REPO; RELAY (https address); GITHUB_TOKEN, GITHUB_REPOSITORY; API (tests only).
const E = process.env, API = E.API || 'https://api.github.com', TITLE = 'Player feedback needs attention', WARN_DAYS = 14;
const wait = (ms) => new Promise((ok) => setTimeout(ok, E.API ? 1 : ms));
async function ask(url, o = {}, token = '') {
  for (let k = 0; ; k++) {
    let r = null;
    try { r = await fetch(url, { ...o, signal: AbortSignal.timeout(20000), headers: { accept: 'application/vnd.github+json', 'user-agent': 'terrafall-feedback-check', 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) } }); } catch (e) { /* no answer */ }
    if (r && r.status < 500 && r.status !== 429) return r;
    if (k === 3) return r || { status: 0, headers: new Headers() };
    await wait(20000 * (k + 1));
  }
}

const wrong = [], repo = `${API}/repos/${E.FEEDBACK_REPO}`;
if (!E.FEEDBACK_TOKEN || !E.FEEDBACK_REPO) wrong.push('The secrets FEEDBACK_TOKEN and FEEDBACK_REPO are not both set.');
else {
  const see = await ask(`${repo}/issues?per_page=1`, {}, E.FEEDBACK_TOKEN);
  if (see.status === 401) wrong.push('GitHub refuses the feedback key: it has expired or was deleted.');
  else if (see.status !== 200) wrong.push(`The feedback key can't open the private repository (GitHub said ${see.status || 'nothing'}).`);
  else {
    // (Asked to write nothing at all: GitHub answers 422, "what?", to a key that may write, and 403 or 404 to one that may not.)
    for (const [what, path, method] of [['Issues', 'issues', 'POST'], ['Contents', 'contents/shots/check.jpg', 'PUT']]) {
      const r = await ask(`${repo}/${path}`, { method, body: '{}' }, E.FEEDBACK_TOKEN);
      if (r.status !== 422) wrong.push(`The feedback key may not write ${what} in the private repository (GitHub said ${r.status || 'nothing'}).`);
    }
    const ends = Date.parse((see.headers.get('github-authentication-token-expiration') || '').replace(/^(\S+) (\S+) (UTC|[+-]\d{4})$/, (m, d, t, z) => `${d}T${t}${z === 'UTC' ? 'Z' : z}`));
    if (ends) {
      const days = Math.floor((ends - Date.now()) / 864e5);
      console.log(`The key runs out in ${days} days.`);
      if (days < WARN_DAYS) wrong.push(`The feedback key runs out in ${days} days, on ${new Date(ends).toISOString().slice(0, 10)}.`);
    } else console.log('The key has no end date that GitHub tells.');
  }
}
// (a report of no words: the relay turns it down as too short, which it only says when feedback is on)
const live = await ask(`${E.RELAY}/feedback`, { method: 'POST', body: '{"text":""}' }), said = live.status === 400 ? await live.json().catch(() => ({})) : {};
if (live.status === 503) wrong.push('The game\'s server says feedback is not switched on.');
else if (said.why !== 'short') wrong.push(`The game's server doesn't answer feedback as it should (${live.status || 'no answer'}).`);
const held = await ask(`${E.RELAY}/feedback`), kept = held.status === 200 ? await held.json().catch(() => ({})) : {};
if (kept.hours >= 3) wrong.push(`${kept.waiting} report${kept.waiting === 1 ? ' is' : 's are'} waiting on the game's server because GitHub doesn't take them (the oldest for ${kept.hours} hours). They are deleted after 60 days.`);

const here = `${API}/repos/${E.GITHUB_REPOSITORY}`, list = await ask(`${here}/issues?state=open&labels=feedback-check&per_page=20`, {}, E.GITHUB_TOKEN);
const open = list.status === 200 ? (await list.json()).find((i) => i.title === TITLE) : null, body = `${wrong.map((w) => '- ' + w).join('\n')}

Until this is put right, reports players send may be late, and are lost if this lasts 60 days. A new key, step by step:

1. GitHub, your picture, Settings, Developer settings, Personal access tokens, Fine-grained tokens. Open the feedback key and press **Regenerate token** (choose a late end date), or make a new one for the private feedback repository only, with **Issues** and **Contents** set to **Read and write**.
2. In this repository: Settings, Secrets and variables, Actions: put it in **FEEDBACK_TOKEN**.
3. Actions, **Deploy multiplayer relay**, Run workflow (when nobody is in a multiplayer game).
4. Actions, **Check player feedback**, Run workflow. This issue closes by itself once all is well.`;
if (wrong.length) {
  console.log(wrong.join('\n'));
  let r;
  if (!open) r = await ask(`${here}/issues`, { method: 'POST', body: JSON.stringify({ title: TITLE, body, labels: ['feedback-check'], assignees: [E.GITHUB_REPOSITORY.split('/')[0]] }) }, E.GITHUB_TOKEN);
  else if (open.body !== body) r = await ask(`${here}/issues/${open.number}`, { method: 'PATCH', body: JSON.stringify({ body }) }, E.GITHUB_TOKEN);
  if (r && r.status >= 300) console.log(`The issue couldn't be written (${r.status}).`);
  process.exitCode = 1; // (a red run too: GitHub may email about that as well)
} else {
  console.log('Player feedback works.');
  if (open) await ask(`${here}/issues/${open.number}`, { method: 'PATCH', body: '{"state":"closed"}' }, E.GITHUB_TOKEN);
}
