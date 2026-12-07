// Ophel Ministry: sends WhatsApp wishes and reminders using the WhatsApp Cloud API.
// Runs once a day (see daily-reminders.yml). Needs Node 18 or newer.
const fs = require('fs');
const data = JSON.parse(fs.readFileSync('data.json', 'utf8'));
const s = data.settings || {};
const TOKEN = process.env.WA_TOKEN, PHONE_ID = process.env.WA_PHONE_ID;
const cc = s.cc || '91';

const norm = p => { const d = String(p || '').replace(/\D/g, ''); return d ? (d.length <= 10 ? cc + d : d) : ''; };
const famName = id => ((data.families || []).find(f => f.id == id) || {}).name || '';

// "today" in India time
const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
now.setHours(0, 0, 0, 0);
function days(ds) {
  const [, m, d] = ds.split('-').map(Number);
  let n = new Date(now.getFullYear(), m - 1, d);
  if (n < now) n = new Date(now.getFullYear() + 1, m - 1, d);
  return Math.round((n - now) / 864e5);
}

const jobs = [];
const wish = (to, template, name) => jobs.push({ to, template, params: [name] });
const remind = (what, who) => [s.pastor, s.second].forEach(p => jobs.push({ to: p, template: 'event_reminder', params: [what, who] }));

for (const m of data.members || []) {
  if (m.dob) {
    const d = days(m.dob);
    if (d === 0) wish(m.phone, 'birthday_wish', m.name);
    if (d === 1) remind(m.name + "'s birthday", famName(m.fid) + ' family');
  }
  if (m.marital === 'Married' && m.anniv) {
    const a = days(m.anniv);
    if (a === 0) wish(m.phone, 'anniversary_wish', m.name);
    if (a === 1) remind(m.name + "'s wedding anniversary", famName(m.fid) + ' family');
  }
}
for (const e of data.events || []) if (days(e.date) === 1) remind(e.title, e.note || 'Ophel Ministry');

async function send(j) {
  const to = norm(j.to);
  if (!to) return console.log('Skipped (no number):', j.template, j.params[0]);
  const r = await fetch(`https://graph.facebook.com/v21.0/${PHONE_ID}/messages`, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      messaging_product: 'whatsapp', to, type: 'template',
      template: { name: j.template, language: { code: 'en' },
        components: [{ type: 'body', parameters: j.params.map(t => ({ type: 'text', text: t })) }] }
    })
  });
  console.log(to, j.template, r.status, await r.text());
}

(async () => { console.log(jobs.length, 'message(s) today'); for (const j of jobs) await send(j); })();
