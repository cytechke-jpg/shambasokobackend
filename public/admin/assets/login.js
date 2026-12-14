// Administrator sign-in on the Render host. The session cookie is issued by this host, so it works for /admin and /api here.
const form = $('#admin-login'), err = $('#err');
const next = (() => { const n = new URLSearchParams(location.search).get('next') || ''; return /^\/admin(\/[\w./-]*)?$/.test(n) && !n.includes('..') ? n : '/admin'; })();
form.addEventListener('submit', async (e) => {
  e.preventDefault(); err.textContent = '';
  try {
    const d = await busy($('#go'), () => api('POST', '/auth/login', { email: form.elements.email.value, password: form.elements.password.value }));
    if (d.user.role !== 'admin') {
      await api('POST', '/auth/logout').catch(() => {}); // do not leave an ordinary session on the admin host
      err.textContent = 'This account is not an administrator. Sign in to the marketplace instead.';
      return;
    }
    location.href = next;
  } catch (x) { err.textContent = x.message; }
});
