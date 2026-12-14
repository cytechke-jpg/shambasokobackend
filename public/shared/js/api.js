// Shared helpers used by every page
const SITE_NAME = 'Shamba Soko';
const COUNTIES = ['Baringo','Bomet','Bungoma','Busia','Elgeyo-Marakwet','Embu','Garissa','Homa Bay','Isiolo','Kajiado','Kakamega','Kericho','Kiambu','Kilifi','Kirinyaga','Kisii','Kisumu','Kitui','Kwale','Laikipia','Lamu','Machakos','Makueni','Mandera','Marsabit','Meru','Migori','Mombasa','Murang\'a','Nairobi','Nakuru','Nandi','Narok','Nyamira','Nyandarua','Nyeri','Samburu','Siaya','Taita-Taveta','Tana River','Tharaka-Nithi','Trans Nzoia','Turkana','Uasin Gishu','Vihiga','Wajir','West Pokot'];
const LAND_USES = ['Crops','Dairy / livestock','Mixed farming','Tea or coffee','Horticulture','Bare land','Residential plots'];
const WATER = ['River or stream','Borehole','Piped water','Dam or pan','Rain only','None'];

const App = { user: null };

async function api(method, url, body) {
  const opts = { method, credentials: 'same-origin', headers: { 'X-Requested-With': 'shamba' } };
  if (body instanceof FormData) opts.body = body;
  else if (body) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
  let res;
  try { res = await fetch('/api' + url, opts); }
  catch {
    // fetch rejects for any request that never got an HTTP response. Only claim "offline" when the browser says so.
    throw Object.assign(new Error(navigator.onLine === false
      ? 'No internet connection. Please check your data or Wi-Fi and try again.'
      : 'We could not reach Shamba Soko just now. Please try again in a moment.'), { network: true });
  }
  let data = {};
  try { data = await res.json(); } catch { /* empty body */ }
  if (!res.ok) throw Object.assign(new Error(data.error || 'Something went wrong. Please try again.'), { status: res.status });
  return data;
}

let turnstileConfig;
let turnstileScript;
const Turnstile = {
  async render(container) {
    if (!turnstileConfig) {
      turnstileConfig = api('GET', '/config').catch((error) => {
        turnstileConfig = null;
        throw error;
      });
    }
    const config = await turnstileConfig;
    if (!config.turnstileSiteKey) throw new Error('The security check is not configured. Please contact support.');
    if (!window.turnstile) {
      turnstileScript ||= new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.defer = true;
        script.onload = resolve;
        script.onerror = () => { turnstileScript = null; reject(new Error('The security check could not load. Check your connection and try again.')); };
        document.head.appendChild(script);
      });
      await turnstileScript;
    }
    return window.turnstile.render(container, { sitekey: config.turnstileSiteKey });
  },
  reset(widget) { if (widget !== undefined) window.turnstile?.reset(widget); },
};

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => 'KES ' + Number(n || 0).toLocaleString('en-KE');
const fmtDate = (d) => d ? new Date(d.replace(' ', 'T') + 'Z').toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const fmtDateTime = (d) => d ? new Date(d.replace(' ', 'T') + 'Z').toLocaleString('en-KE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
const phoneShow = (p) => p && p.startsWith('254') ? '0' + p.slice(3) : p || '';
function contactLinks(phone, email, subject = '') {
  const links = [];
  if (phone) links.push(`<a class="btn outline sm" href="tel:+${esc(phone.replace(/^\+/, ''))}">Call: ${esc(phoneShow(phone))}</a>`);
  if (email) links.push(`<a class="btn outline sm" href="mailto:${esc(email)}${subject ? '?subject=' + esc(encodeURIComponent(subject)) : ''}">Email: ${esc(email)}</a>`);
  return links.length ? `<div class="actions contact-links">${links.join('')}</div>` : '';
}
const options = (list, placeholder) => (placeholder ? `<option value="">${placeholder}</option>` : '') + list.map((x) => `<option>${esc(x)}</option>`).join('');

const STATE = {
  unpaid: ['Not paid yet', 'amber'], pending: ['Waiting for review', 'amber'], live: ['Live', 'green'],
  expired: ['Expired', 'grey'], rejected: ['Rejected', 'red'], sold: ['Sold', 'grey'],
  accepted: ['Accepted', 'green'], declined: ['Declined', 'red'], new: ['New', 'amber'], done: ['Done', 'grey'],
  open: ['Open', 'amber'], answered: ['Answered', 'green'], closed: ['Closed', 'grey'], success: ['Paid', 'green'], failed: ['Failed', 'red'],
  active: ['Active', 'green'], suspended: ['Suspended', 'red'],
};
const tag = (s) => { const [t, c] = STATE[s] || [s, '']; return `<span class="tag ${c}">${esc(t)}</span>`; };

function toast(msg, bad) {
  const t = document.createElement('div');
  t.className = 'toast' + (bad ? ' bad' : ''); t.textContent = msg; t.setAttribute('role', 'status');
  document.body.appendChild(t); setTimeout(() => t.remove(), 4200);
}

// Small local SVGs keep the interface crisp without loading an icon library.
function icon(name) {
  const paths = {
    search: '<circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5"/>',
    pin: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
    shield: '<path d="m12 3 8 3v6c0 4-5 7-8 9-3-2-8-5-8-9V6l8-3Z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
    message: '<path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5H4l-2 2V11.5A8.5 8.5 0 0 1 10.5 3h2a8.5 8.5 0 0 1 8.5 8.5Z"/><path d="M7 9h9M7 13h6"/>',
    leaf: '<path d="M20 3c-8 0-16 2-16 9a7 7 0 0 0 7 7c7 0 9-8 9-16Z"/><path d="M3 22 15 10"/>',
    arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    landscape: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="16" cy="8" r="1.5"/><path d="m3 17 6-7 5 6 3-3 4 4"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
    sliders: '<path d="M4 7h8m4 0h4M4 17h3m4 0h9"/><circle cx="14" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    wallet: '<rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 8V5l13-3v3m5 7h-6v4h6"/>',
    size: '<path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6M3 3l6 6m12-6-6 6M3 21l6-6m12 6-6-6"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
  };
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.leaf}</svg>`;
}
function loadingHTML(label = 'Loading…') {
  return `<div class="loading-state" role="status">${esc(label)}</div>`;
}
function emptyHTML(title, message, action = '') {
  return `<div class="empty-state">${icon('landscape')}<h3>${esc(title)}</h3><p>${esc(message)}</p>${action}</div>`;
}
function modal(html) {
  const previousFocus = document.activeElement;
  const o = document.createElement('div');
  o.className = 'overlay';
  o.innerHTML = `<div class="modal" role="dialog" aria-modal="true" tabindex="-1"><button class="modal-close" type="button" aria-label="Close dialog">×</button>${html}</div>`;
  const dialog = $('.modal', o);
  const syncDialog = () => {
    dialog.setAttribute('aria-label', $('h2, h3', dialog)?.textContent || 'Shamba Soko dialog');
    if (!$('.modal-close', dialog)) dialog.insertAdjacentHTML('afterbegin', '<button class="modal-close" type="button" aria-label="Close dialog">×</button>');
    $('.modal-close', dialog).onclick = () => o.remove();
    if (o.isConnected && !dialog.contains(document.activeElement)) dialog.focus();
  };
  const observer = new MutationObserver(syncDialog);
  observer.observe(dialog, { childList: true, subtree: true });
  syncDialog();
  const previousOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';
  const remove = o.remove.bind(o);
  o.remove = () => { observer.disconnect(); remove(); document.body.style.overflow = previousOverflow; if (previousFocus?.isConnected) previousFocus.focus(); };
  $('.modal-close', o).onclick = () => o.remove();
  o.addEventListener('click', (e) => { if (e.target === o) o.remove(); });
  o.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); o.remove(); }
    if (e.key !== 'Tab') return;
    const focusable = $$('a[href], button, input, select, textarea, [tabindex="0"]', dialog).filter((el) => !el.disabled && el.getClientRects().length);
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (!first) { e.preventDefault(); dialog.focus(); return; }
    if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  document.body.appendChild(o);
  ( $('input:not([type="hidden"]), select, textarea', dialog) || dialog ).focus();
  return o;
}
function cardHTML(l) {
  const cover = l.cover ? `<img src="/uploads/${esc(l.cover)}" alt="${esc(l.title)}" loading="lazy" decoding="async">` : '';
  return `<a class="card" href="listing.html?id=${encodeURIComponent(l.id)}"><div class="pic"><span class="photo-placeholder" aria-hidden="true">${icon('landscape')}Photo coming soon</span>${cover}${l.title_checked ? `<span class="tag green">${icon('shield')}Title checked</span>` : ''}</div><div class="body">
    <div class="card-location">${icon('pin')}${esc([l.subcounty, l.county].filter(Boolean).join(', '))}</div><h3>${esc(l.title)}</h3>
    <div class="price">${money(l.price)}<span class="price-caption">Asking price</span></div><div class="tags">${l.land_use ? `<span class="tag">${esc(l.land_use)}</span>` : ''}${l.water ? `<span class="tag">${esc(l.water)}</span>` : ''}</div>
    <div class="card-bottom"><span>${icon('size')} ${esc(l.size_acres)} acres</span><span class="card-cta">View farm ${icon('arrow')}</span></div>
  </div></a>`;
}
// Failed media should leave a meaningful placeholder, rather than a broken image.
document.addEventListener('error', (event) => {
  if (event.target.matches?.('.card .pic img')) event.target.remove();
}, true);

// Disable a button while a request runs, so people do not tap twice
async function busy(btn, fn) {
  const old = btn.textContent; btn.disabled = true; btn.textContent = 'Please wait...';
  try { return await fn(); } finally { btn.disabled = false; btn.textContent = old; }
}

// Capabilities come from the server (user.capabilities). They describe what the account may do;
// the server re-checks every request. The chosen workspace below is only a display preference.
const KINDS = ['seller', 'surveyor'];
const intentFrom = (search = location.search) => {
  const r = new URLSearchParams(search).get('role') || new URLSearchParams(search).get('kind');
  return KINDS.includes(r) ? r : null;
};
const capOf = (u, kind) => (u && u.capabilities && u.capabilities[kind]) || { status: 'none', level: 'none', canOperate: false, canManage: false };
const isApproved = (u, kind) => capOf(u, kind).level === 'approved';
const hasWorkspace = (u, kind) => capOf(u, kind).canManage || capOf(u, kind).canOperate;
const WORKSPACE_KEY = 'ss_workspace';
function getWorkspace(u) {
  let w = 'member';
  try { w = localStorage.getItem(WORKSPACE_KEY) || 'member'; } catch { /* storage unavailable */ }
  return KINDS.includes(w) && hasWorkspace(u, w) ? w : 'member';
}
function setWorkspace(w) { try { localStorage.setItem(WORKSPACE_KEY, w); } catch { /* storage unavailable */ } }
const applyHref = (kind) => `apply.html?kind=${kind}`;
// Where "List your land" / "Become a seller" should lead for this person.
function sellerEntry(u) {
  if (!u) return 'register.html?role=seller';
  return capOf(u, 'seller').canOperate ? 'add-listing.html' : applyHref('seller');
}

// Upload with progress and cancel. fetch() cannot report upload progress.
function upload(url, formData, { onProgress, signal } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api' + url);
    xhr.withCredentials = true;
    xhr.setRequestHeader('X-Requested-With', 'shamba');
    xhr.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(e.loaded / e.total); };
    xhr.onload = () => {
      let data = {};
      try { data = JSON.parse(xhr.responseText); } catch { /* empty body */ }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(Object.assign(new Error(data.error || 'Upload failed. Please try again.'), { status: xhr.status, fields: data.fields }));
    };
    xhr.onerror = () => reject(Object.assign(new Error('The upload was interrupted. Check your connection and try again.'), { network: true }));
    xhr.onabort = () => reject(Object.assign(new Error('Upload cancelled.'), { cancelled: true }));
    if (signal) signal.addEventListener('abort', () => xhr.abort());
    xhr.send(formData);
  });
}

// Require login (and optionally a role or capability). Sends people to the right place if not allowed.
// roles: ['admin'] checks the account role; 'seller:operate' style entries check server-reported capabilities.
async function guard(roles) {
  const u = await App.ready;
  if (!u) { location.href = 'login.html?next=' + encodeURIComponent(location.pathname.split('/').pop() + location.search); return null; }
  if (!roles) return u;
  const ok = roles.some((r) => {
    const [k, level] = r.split(':');
    if (KINDS.includes(k)) return level === 'manage' ? capOf(u, k).canManage : capOf(u, k).canOperate;
    return u.role === r;
  });
  if (!ok) {
    const need = roles.map((r) => r.split(':')[0]).find((k) => KINDS.includes(k));
    location.href = u.role === 'admin' ? 'admin.html' : need ? applyHref(need) : 'dashboard.html';
    return null;
  }
  return u;
}
