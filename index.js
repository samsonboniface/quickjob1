// ─── Demo jobs ────────────────────────────────────────────────────────────────
const demoJobs = [
  { id: 'cafe-assistant',  title: 'Weekend café assistant',  company_name: 'The Corner House',      category: 'Hospitality', location: 'Riverside, 1.2 mi',   schedule: 'Sat & Sun · 8am–2pm',  pay: '£13 / hour', description: 'Help prepare the café for service, welcome customers, and keep tables tidy.',                              posted: '2 hours ago', featured: true,  logo: 'C', tone: '' },
  { id: 'market-team',     title: 'Market day team member',  company_name: 'Greenfield Market',     category: 'Retail',      location: 'Town Centre, 0.8 mi', schedule: 'Saturday · 7am–1pm',   pay: '£12 / hour', description: 'Set up the stall, arrange produce, help customers, and pack down at the end.',                            posted: '5 hours ago', featured: false, logo: 'G', tone: 'gold' },
  { id: 'event-crew',      title: 'Event setup crew',        company_name: 'Gather & Co.',          category: 'Events',      location: 'West Park, 2.4 mi',   schedule: 'Friday · 3pm–10pm',    pay: '£15 / hour', description: 'Move event equipment, arrange seating, and help prepare the venue before guests arrive.',                  posted: 'Yesterday',   featured: true,  logo: 'G', tone: 'blue' },
  { id: 'delivery-rider',  title: 'Local delivery helper',   company_name: 'Good Basket Grocers',   category: 'Delivery',    location: 'Oak Street, 1.8 mi',  schedule: 'Mon–Fri · 11am–3pm',   pay: '£13 / hour', description: 'Help pack grocery orders and deliver them to customers in the neighborhood.',                             posted: 'Yesterday',   featured: false, logo: 'B', tone: 'rose' },
  { id: 'kitchen-prep',    title: 'Kitchen prep assistant',  company_name: 'Sunday Table',          category: 'Hospitality', location: 'Riverside, 1.5 mi',   schedule: 'Tue & Thu · 9am–2pm',  pay: '£12 / hour', description: 'Wash and prepare vegetables, organize ingredients, and keep the kitchen work area clean.',                  posted: '2 days ago',  featured: false, logo: 'S', tone: '' },
  { id: 'shop-helper',     title: 'Seasonal shop helper',    company_name: 'Little Things',         category: 'Retail',      location: 'Town Centre, 0.6 mi', schedule: 'Flexible · 4–6 hours', pay: '£12 / hour', description: 'Restock shelves, wrap purchases, and help customers find seasonal gifts.',                                   posted: '2 days ago',  featured: false, logo: 'L', tone: 'gold' }
];

// ─── DOM ──────────────────────────────────────────────────────────────────────
const homeView       = document.querySelector('#home-view');
const appView        = document.querySelector('#app-view');
const loginBtn       = document.querySelector('#login-btn');
const accountBtn     = document.querySelector('#account-btn');
const postJobBtn     = document.querySelector('#post-job-btn');
const signoutHeaderBtn = document.querySelector('#signout-header-btn');
const jobList        = document.querySelector('#job-list');
const emptyState     = document.querySelector('#empty-state');
const jobStatus      = document.querySelector('#job-status');
const resultCount    = document.querySelector('#result-count');
const searchForm     = document.querySelector('#search-form');
const keywordInput   = document.querySelector('#keyword');
const locationInput  = document.querySelector('#location');
const sortSelect     = document.querySelector('#sort-jobs');
const jobModal       = document.querySelector('#job-modal');
const applyModal     = document.querySelector('#apply-modal');
const authModal      = document.querySelector('#auth-modal');
const accountModal   = document.querySelector('#account-modal');
const authForm       = document.querySelector('#auth-form');
const jobForm        = document.querySelector('#job-form');
const applyForm      = document.querySelector('#apply-form');
const accountDashboard = document.querySelector('#account-dashboard');
const connectionNotice = document.querySelector('#connection-notice');
const toast          = document.querySelector('#toast');

// ─── State ────────────────────────────────────────────────────────────────────
let supabaseClient = null;
let jobs           = [];
let currentUser    = null;
let currentProfile = null;
let selectedCategory = 'All';
let authMode       = 'signin';
let appliedJobIds  = new Set();
let toastTimeout;

// ─── Avatar helpers ───────────────────────────────────────────────────────────
async function uploadAvatar(file, userId) {
  const ext  = file.name.split('.').pop();
  const path = `${userId}/avatar.${ext}`;
  const { error } = await supabaseClient.storage
    .from('avatars')
    .upload(path, file, { upsert: true, contentType: file.type });
  if (error) throw error;
  const { data } = supabaseClient.storage.from('avatars').getPublicUrl(path);
  return data.publicUrl;
}

function setAvatarPreview(el, url, initials) {
  if (url) {
    el.style.backgroundImage = `url(${url})`;
    el.style.backgroundSize  = 'cover';
    el.style.backgroundPosition = 'center';
    el.textContent = '';
  } else {
    el.style.backgroundImage = '';
    el.textContent = initials || '?';
  }
}

// Live preview when user picks a file
document.querySelector('#signup-avatar-input').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => setAvatarPreview(document.querySelector('#signup-avatar-preview'), ev.target.result, '');
  reader.readAsDataURL(file);
});

document.querySelector('#profile-avatar-input').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => setAvatarPreview(document.querySelector('#profile-avatar-preview'), ev.target.result, '');
  reader.readAsDataURL(file);
});
// Logged out → home page only (hero + features).
// Logged in  → app view (jobs, search, post).
function updateView() {
  const in_ = Boolean(currentProfile);

  homeView.hidden = in_;
  appView.hidden  = !in_;

  // Header
  loginBtn.hidden          = in_;
  accountBtn.hidden        = !in_;
  postJobBtn.hidden        = !in_;
  signoutHeaderBtn.hidden  = !in_;

  if (in_) {
    document.querySelector('#account-btn-name').textContent = currentProfile.full_name || 'My account';
    setAvatarPreview(
      document.querySelector('#header-avatar'),
      currentProfile.avatar_url || '',
      (currentProfile.full_name || '?')[0].toUpperCase()
    );
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function esc(v) {
  return String(v).replace(/[&<>"']/g, c =>
    ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' })[c]);
}

function showToast(msg) {
  toast.textContent = msg;
  toast.classList.add('visible');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.remove('visible'), 4500);
}

function showNotice(msg) {
  connectionNotice.textContent = msg;
  connectionNotice.hidden = false;
}

function timeAgo(val) {
  const h = Math.max(0, (Date.now() - new Date(val)) / 3600000);
  if (h < 1) return 'Just now';
  if (h < 24) return `${Math.floor(h)} hours ago`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'Yesterday' : `${d} days ago`;
}

function normalizeJob(row) {
  return {
    ...row,
    posted:   timeAgo(row.created_at),
    featured: Boolean(row.featured),
    logo:     (row.company_name || '?')[0].toUpperCase(),
    tone:     ({ Retail:'gold', Events:'blue', Delivery:'rose' })[row.category] || ''
  };
}

// ─── Render jobs ──────────────────────────────────────────────────────────────
function renderJobs() {
  const kw  = keywordInput.value.trim().toLowerCase();
  const loc = locationInput.value.trim().toLowerCase();

  let list = jobs.filter(j => {
    const kMatch = !kw  || `${j.title} ${j.company_name} ${j.category} ${j.description}`.toLowerCase().includes(kw);
    const lMatch = !loc || j.location.toLowerCase().includes(loc);
    const cMatch = selectedCategory === 'All' || j.category === selectedCategory;
    return kMatch && lMatch && cMatch;
  });

  if (sortSelect.value === 'pay') {
    list = [...list].sort((a,b) => Number(b.pay.match(/\d+/)?.[0]||0) - Number(a.pay.match(/\d+/)?.[0]||0));
  }

  jobList.innerHTML = list.map(j => {
    const applied  = appliedJobIds.has(j.id);
    const own      = currentUser && j.poster_id === currentUser.id;
    return `
      <article class="job-card">
        <div class="company-logo ${esc(j.tone)}">${esc(j.logo)}</div>
        <div class="job-content">
          <div class="job-card-top">
            <span class="job-category">${esc(j.category)}</span>
            ${j.featured ? '<span class="featured-tag">Featured</span>' : ''}
          </div>
          <h3>${esc(j.title)}</h3>
          <p class="job-company">${esc(j.company_name)} · ${esc(j.posted)}</p>
          <div class="job-meta">
            <span>⌖ ${esc(j.location)}</span>
            <span>◷ ${esc(j.schedule)}</span>
          </div>
          <p class="job-description">${esc(j.description || '')}</p>
        </div>
        <div class="job-card-action">
          <span class="job-pay">${esc(j.pay)}</span>
          ${applied
            ? `<span class="apply-badge applied">✓ Applied</span>`
            : own
            ? `<span class="apply-badge own">Your listing</span>`
            : `<button class="apply-btn" type="button" data-apply-id="${esc(j.id)}">Apply now →</button>`
          }
        </div>
      </article>`;
  }).join('');

  emptyState.hidden = list.length > 0;
  resultCount.textContent = String(list.length);
  document.querySelector('[data-category="All"] span').textContent = String(jobs.length).padStart(2,'0');
}

// ─── Load profile ─────────────────────────────────────────────────────────────
async function loadProfile(session) {
  currentUser    = session?.user || null;
  currentProfile = null;
  if (!currentUser) { appliedJobIds = new Set(); updateView(); return; }

  const { data, error } = await supabaseClient
    .from('profiles').select('id, full_name, email, avatar_url').eq('id', currentUser.id).single();

  if (error?.code === 'PGRST116') {
    // No row yet — create from metadata
    const name = (currentUser.user_metadata?.full_name || '').trim().slice(0,100) || 'QuickWork User';
    const { error: e2 } = await supabaseClient.from('profiles')
      .insert({ id: currentUser.id, full_name: name, email: currentUser.email });
    if (e2) throw e2;
    currentProfile = { id: currentUser.id, full_name: name, email: currentUser.email };
  } else {
    if (error) throw error;
    currentProfile = data;
  }
  updateView();
}

// ─── Load jobs ────────────────────────────────────────────────────────────────
async function refreshJobs() {
  if (!supabaseClient) { jobs = demoJobs; renderJobs(); return; }

  jobStatus.textContent = 'Loading jobs…';
  jobStatus.hidden = false;
  jobList.replaceChildren();

  try {
    const { data, error } = await supabaseClient
      .from('jobs')
      .select('id, poster_id, company_name, title, category, location, schedule, pay, description, featured, created_at')
      .eq('status', 'open')
      .order('featured', { ascending: false })
      .order('created_at', { ascending: false });
    if (error) throw error;
    jobs = data.map(normalizeJob);
    jobStatus.hidden = true;

    appliedJobIds = new Set();
    if (currentUser) {
      const { data: apps } = await supabaseClient
        .from('applications').select('job_id').eq('worker_id', currentUser.id);
      if (apps) appliedJobIds = new Set(apps.map(a => a.job_id));
    }
    renderJobs();
  } catch (err) {
    jobs = [];
    renderJobs();
    jobStatus.textContent = `Could not load jobs: ${err.message}`;
    jobStatus.hidden = false;
  }
}

// ─── Auth modal ───────────────────────────────────────────────────────────────
function setAuthMode(mode) {
  authMode = mode;
  const signup = mode === 'signup';
  document.querySelector('#auth-modal-title').textContent = signup ? 'Create your account' : 'Welcome back';
  document.querySelector('#auth-intro').textContent       = signup
    ? 'One account to post jobs and find work — no second account needed.'
    : 'One account to find jobs and post listings.';
  document.querySelector('#auth-submit').textContent      = signup ? 'Create account →' : 'Log in →';
  document.querySelectorAll('[data-auth-mode]').forEach(b =>
    b.classList.toggle('selected', b.dataset.authMode === mode));
  const nf = authForm.querySelector('.auth-signup-field');
  nf.hidden = !signup;
  nf.querySelector('input').disabled = !signup;
  nf.querySelector('input').required  = signup;
  // Also toggle all signup fields (name + avatar)
  authForm.querySelectorAll('.auth-signup-field').forEach(f => {
    f.hidden = !signup;
    const inp = f.querySelector('input');
    if (inp) { inp.disabled = !signup; }
  });
  // Name is required on signup
  const nameInp = authForm.querySelector('[name="fullName"]');
  if (nameInp) nameInp.required = signup;
  authForm.elements.password.autocomplete = signup ? 'new-password' : 'current-password';
}

function openAuth(mode = 'signin') {
  if (!supabaseClient) { showToast('Connect Supabase first. See SUPABASE_SETUP.md.'); return; }
  setAuthMode(mode);
  authModal.showModal();
}

// ─── Dashboard ────────────────────────────────────────────────────────────────
function populateProfileForm() {
  const form = document.querySelector('#profile-edit-form');
  form.elements.fullName.value = currentProfile.full_name || '';
  document.querySelector('#profile-edit-section').removeAttribute('open');
  document.querySelector('#profile-edit-note').hidden = true;
  // Show current avatar in the edit form preview
  setAvatarPreview(
    document.querySelector('#profile-avatar-preview'),
    currentProfile.avatar_url || '',
    (currentProfile.full_name || '?')[0].toUpperCase()
  );
}

async function loadDashboard() {
  if (!currentUser) return;
  document.querySelector('#account-summary').textContent = `${currentProfile.full_name} · ${currentProfile.email}`;
  accountDashboard.innerHTML = '<p class="dashboard-empty">Loading…</p>';
  try {

    // Step 1 — get my posted jobs
    const { data: myJobs, error: jobsErr } = await supabaseClient
      .from('jobs')
      .select('id, title, category, location, pay, schedule, status')
      .eq('poster_id', currentUser.id)
      .order('created_at', { ascending: false });
    if (jobsErr) throw jobsErr;

    // Step 2 — get applications for MY jobs (using job IDs)
    let incomingApps = [];
    if (myJobs.length > 0) {
      const myJobIds = myJobs.map(j => j.id);
      const { data: incoming, error: inErr } = await supabaseClient
        .from('applications')
        .select('id, status, applicant_name, phone, applicant_email, message, created_at, job_id, jobs!inner(title)')
        .in('job_id', myJobIds)
        .order('created_at', { ascending: false });
      if (inErr) throw inErr;
      incomingApps = incoming || [];
    }

    // Step 3 — get jobs I applied to
    const { data: myApps, error: appsErr } = await supabaseClient
      .from('applications')
      .select('id, status, applicant_name, phone, applicant_email, message, created_at, jobs!inner(title, company_name)')
      .eq('worker_id', currentUser.id)
      .order('created_at', { ascending: false });
    if (appsErr) throw appsErr;

    // ── Jobs I've posted ───────────────────────────────────────────────────
    const jobsHtml = myJobs.length
      ? myJobs.map(j => `
          <article class="dashboard-card job-manage-card">
            <div class="job-manage-info">
              <strong>${esc(j.title)}</strong>
              <span>${esc(j.category)} · ${esc(j.location)}</span>
              <span class="job-manage-meta">${esc(j.pay)} · ${esc(j.schedule)}</span>
            </div>
            <div class="job-manage-actions">
              <span class="job-manage-status ${j.status==='open'?'status-open':'status-closed'}">${j.status==='open'?'Open':'Closed'}</span>
              <button class="dash-btn dash-btn-toggle" data-job-toggle="${esc(j.id)}" data-job-status="${esc(j.status)}">${j.status==='open'?'Close':'Reopen'}</button>
              <button class="dash-btn dash-btn-delete" data-job-delete="${esc(j.id)}" data-job-title="${esc(j.title)}">Delete</button>
            </div>
          </article>`).join('')
      : '<p class="dashboard-empty">You haven\'t posted any jobs yet.</p>';

    // ── Applicants for my jobs ─────────────────────────────────────────────
    const incomingHtml = incomingApps.length
      ? incomingApps.map(a => `
          <article class="dashboard-card applicant-card">
            <div class="applicant-info">
              <div class="applicant-name-row">
                <strong>${esc(a.applicant_name)}</strong>
                <span class="application-status status-${esc(a.status)}">${esc(a.status)}</span>
              </div>
              <span class="applicant-job-title">Applied for: <em>${esc(a.jobs?.title || '')}</em></span>
              <div class="applicant-contacts">
                <a class="contact-link contact-phone" href="tel:${esc(a.phone)}">
                  📞 ${esc(a.phone)}
                </a>
                <a class="contact-link contact-email" href="mailto:${esc(a.applicant_email)}">
                  ✉ ${esc(a.applicant_email)}
                </a>
              </div>
              ${a.message ? `<p class="applicant-message">"${esc(a.message)}"</p>` : ''}
            </div>
            <div class="applicant-actions">
              <label class="applicant-status-label">Status
                <select class="applicant-status-select" data-app-id="${esc(a.id)}">
                  <option value="pending"  ${a.status==='pending' ?'selected':''}>Pending</option>
                  <option value="accepted" ${a.status==='accepted'?'selected':''}>Accepted</option>
                  <option value="declined" ${a.status==='declined'?'selected':''}>Declined</option>
                </select>
              </label>
            </div>
          </article>`).join('')
      : '<p class="dashboard-empty">No one has applied to your jobs yet.</p>';

    // ── My own applications ────────────────────────────────────────────────
    const myAppsHtml = myApps.length
      ? myApps.map(a => `
          <article class="dashboard-card">
            <div>
              <strong>${esc(a.jobs.title)}</strong>
              <span>${esc(a.jobs.company_name)}</span>
              ${a.message ? `<p class="applicant-message">"${esc(a.message)}"</p>` : ''}
            </div>
            <span class="application-status status-${esc(a.status)}">${esc(a.status)}</span>
          </article>`).join('')
      : '<p class="dashboard-empty">You haven\'t applied to any jobs yet.</p>';

    accountDashboard.innerHTML = `
      <div class="dashboard-section">
        <h3>Jobs you've posted</h3>
        <div class="dashboard-list">${jobsHtml}</div>
      </div>
      <div class="dashboard-section">
        <h3>People who applied to your jobs</h3>
        <div class="dashboard-list">${incomingHtml}</div>
      </div>
      <div class="dashboard-section">
        <h3>Jobs you've applied to</h3>
        <div class="dashboard-list">${myAppsHtml}</div>
      </div>`;

    // Status change listener
    accountDashboard.querySelectorAll('.applicant-status-select').forEach(sel => {
      sel.addEventListener('change', async () => {
        const appId = sel.dataset.appId;
        const newStatus = sel.value;
        sel.disabled = true;
        try {
          const { error } = await supabaseClient.from('applications')
            .update({ status: newStatus }).eq('id', appId);
          if (error) throw error;
          showToast(`Application marked as ${newStatus}.`);
        } catch (err) {
          showToast(`Could not update status: ${err.message}`);
        } finally {
          sel.disabled = false;
        }
      });
    });

  } catch (err) {
    accountDashboard.innerHTML = `<p class="dashboard-error">Could not load data: ${esc(err.message)}</p>`;
  }
}

// ─── Event listeners ──────────────────────────────────────────────────────────

// Header
loginBtn.addEventListener('click', () => openAuth('signin'));
accountBtn.addEventListener('click', () => {
  populateProfileForm();
  accountModal.showModal();
  loadDashboard();
});

// Auth tabs
document.querySelectorAll('[data-auth-mode]').forEach(b =>
  b.addEventListener('click', () => setAuthMode(b.dataset.authMode)));

// Auth submit
authForm.addEventListener('submit', async e => {
  e.preventDefault();
  const btn = document.querySelector('#auth-submit');
  btn.disabled = true;
  btn.textContent = 'Please wait…';

  if (!supabaseClient) {
    showToast('Not connected to Supabase. Make sure you are on http://localhost:8000 and the schema has been run.');
    btn.disabled = false;
    btn.textContent = authMode === 'signup' ? 'Create account →' : 'Log in →';
    return;
  }

  try {
    const email    = authForm.elements.email.value.trim();
    const password = authForm.elements.password.value;

    if (!email)    throw new Error('Enter your email address.');
    if (!password) throw new Error('Enter your password.');

    if (authMode === 'signup') {
      const fullName = authForm.elements.fullName.value.trim();
      if (!fullName || fullName.length > 100) throw new Error('Enter your name (1–100 characters).');
      if (password.length < 8) throw new Error('Password must be at least 8 characters.');

      const { data, error } = await supabaseClient.auth.signUp({
        email, password, options: { data: { full_name: fullName } }
      });
      if (error) throw error;

      if (!data.session) {
        authModal.close(); authForm.reset(); setAuthMode('signin');
        showToast('Account created! Check your email for a confirmation link, then log in.');
        return;
      }

      // Upload avatar if one was selected
      const avatarFile = authForm.querySelector('#signup-avatar-input').files[0];
      let avatarUrl = null;
      if (avatarFile) {
        try { avatarUrl = await uploadAvatar(avatarFile, data.session.user.id); }
        catch (e) { /* avatar upload failed — not fatal, continue */ }
      }

      // Save avatar_url to profile if we got one
      if (avatarUrl) {
        await supabaseClient.from('profiles')
          .update({ avatar_url: avatarUrl })
          .eq('id', data.session.user.id);
      }

      await loadProfile(data.session);
      authModal.close(); authForm.reset(); setAuthMode('signin');
      await refreshJobs();
      showToast(`Welcome, ${currentProfile.full_name}! You can now find and post jobs.`);
      return;
    }

    // Log in
    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
    if (error) throw error;
    await loadProfile(data.session);
    authModal.close(); authForm.reset(); setAuthMode('signin');
    await refreshJobs();
    showToast(`Welcome back, ${currentProfile.full_name}.`);

  } catch (err) {
    // Always show the error clearly
    showToast(`${authMode === 'signup' ? 'Sign up failed' : 'Login failed'}: ${err.message}`);
    // Also show it inside the modal so it can't be missed
    let errEl = authForm.querySelector('.auth-error');
    if (!errEl) {
      errEl = document.createElement('p');
      errEl.className = 'auth-error';
      authForm.querySelector('#auth-submit').before(errEl);
    }
    errEl.textContent = err.message;
    errEl.hidden = false;
  } finally {
    btn.disabled = false;
    btn.textContent = authMode === 'signup' ? 'Create account →' : 'Log in →';
  }
});

// Sign out (account modal button)
document.querySelector('#sign-out-button').addEventListener('click', async () => {
  try {
    await supabaseClient.auth.signOut();
    currentUser = null; currentProfile = null; appliedJobIds = new Set(); jobs = [];
    updateView();
    accountModal.close();
    showToast('Signed out.');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (err) { showToast(`Sign out failed: ${err.message}`); }
});

// Sign out (header button)
signoutHeaderBtn.addEventListener('click', async () => {
  try {
    await supabaseClient.auth.signOut();
    currentUser = null; currentProfile = null; appliedJobIds = new Set(); jobs = [];
    updateView();
    showToast('Signed out.');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  } catch (err) { showToast(`Sign out failed: ${err.message}`); }
});

// Post job buttons
document.querySelectorAll('[data-open-post]').forEach(b => b.addEventListener('click', () => {
  if (!currentProfile) { openAuth(); return; }
  jobModal.showModal();
}));

// Close modals (× button or backdrop click)
document.querySelectorAll('[data-close-modal]').forEach(b =>
  b.addEventListener('click', () => b.closest('dialog').close()));
document.querySelectorAll('dialog').forEach(d =>
  d.addEventListener('click', e => { if (e.target === d) d.close(); }));

// Payment modal close handler
document.querySelector('#payment-modal').addEventListener('click', e => {
  if (e.target === document.querySelector('#payment-modal')) {
    document.querySelector('#payment-modal').close();
  }
});

// Open job detail / apply modal when card is clicked
function openApplyModal(jobId) {
  const job = jobs.find(j => j.id === jobId);
  if (!job) return;

  const applied = appliedJobIds.has(job.id);
  const own     = currentUser && job.poster_id === currentUser.id;

  // Fill header
  document.querySelector('#apply-logo').textContent     = job.logo;
  document.querySelector('#apply-logo').className       = `apply-job-logo ${job.tone}`;
  document.querySelector('#apply-category').textContent = job.category;
  document.querySelector('#apply-modal-title').textContent = job.title;
  document.querySelector('#apply-company').textContent  = job.company_name;
  document.querySelector('#apply-location').textContent = job.location;
  document.querySelector('#apply-schedule').textContent = job.schedule;
  document.querySelector('#apply-pay').textContent      = job.pay;
  document.querySelector('#apply-job-desc').textContent = job.description || '';

  // Show correct section
  document.querySelector('#apply-form').hidden    = applied || own;
  document.querySelector('#apply-already').hidden = !applied;
  document.querySelector('#apply-own').hidden     = !own;

  if (!applied && !own) {
    document.querySelector('#apply-form [name="jobId"]').value = job.id;
    document.querySelector('#apply-form [name="applicantName"]').value = currentProfile.full_name || '';
    document.querySelector('#apply-form [name="applicantEmail"]').value = currentProfile.email || '';
    document.querySelector('#apply-form [name="phone"]').value = '';
    document.querySelector('#apply-form [name="message"]').value = '';
    document.querySelector('#apply-submit').disabled = false;
    document.querySelector('#apply-submit').textContent = 'Send application →';
  }

  applyModal.showModal();
}

// Click "Apply now" button on job card
jobList.addEventListener('click', e => {
  const btn = e.target.closest('[data-apply-id]');
  if (!btn) return;
  if (!currentProfile) { openAuth(); return; }
  openApplyModal(btn.dataset.applyId);
});

// Apply submit
applyForm.addEventListener('submit', async e => {
  e.preventDefault();
  const btn = document.querySelector('#apply-submit');
  btn.disabled = true;
  btn.textContent = 'Sending…';
  try {
    const jobId          = applyForm.elements.jobId.value;
    const applicantName  = applyForm.elements.applicantName.value.trim();
    const phone          = applyForm.elements.phone.value.trim();
    const applicantEmail = applyForm.elements.applicantEmail.value.trim();
    const message        = applyForm.elements.message.value.trim();

    if (!applicantName) throw new Error('Enter your full name.');
    if (!phone)         throw new Error('Enter your phone number.');
    if (!applicantEmail) throw new Error('Enter your email address.');

    const { error } = await supabaseClient.from('applications').insert({
      job_id:          jobId,
      worker_id:       currentUser.id,
      applicant_name:  applicantName,
      phone:           phone,
      applicant_email: applicantEmail,
      message:         message
    });
    if (error) throw error;

    const job = jobs.find(j => j.id === jobId);

    // Switch to success state inside the modal
    applyForm.hidden = true;
    document.querySelector('#apply-already').hidden = false;

    // Refresh so the card shows ✓ Applied
    await refreshJobs();
    showToast(`Application sent for "${job?.title}". The poster can now contact you.`);
  } catch (err) {
    btn.disabled = false;
    btn.textContent = 'Send application →';
    showToast(`Could not apply: ${err.message}`);
  }
});

// Post job submit
jobForm.addEventListener('submit', async e => {
  e.preventDefault();
  const btn = jobForm.querySelector('[type="submit"]');
  const postFreeBtn = document.querySelector('#post-free-job');
  const processPaymentBtn = document.querySelector('#process-payment');
  
  // Determine if payment is selected
  const paymentType = document.querySelector('input[name="payment-type"]:checked')?.value;
  
  if (paymentType) {
    // Payment path - process payment first
    processPaymentBtn.disabled = true;
    processPaymentBtn.textContent = 'Processing payment...';
    
    try {
      // Validate Stripe is loaded
      if (!window.Stripe) {
        throw new Error('Payment processing failed. Please check your internet connection.');
      }
      
      // Create payment intent
      const amountCents = paymentType === 'featured' ? 2500 : 5000; // £25 or £50
      const clientSecret = await createStripePaymentIntent(amountCents, paymentType);
      
      // Confirm payment with Stripe
      const { error: stripeError } = await stripe.confirmCardPayment(clientSecret, {
        payment_method: {
          card: stripeElement,
          billing_details: {
            name: currentProfile.full_name,
            email: currentProfile.email
          }
        }
      });
      
      if (stripeError) {
        throw new Error(stripeError.message);
      }
      
      // Payment successful - now post the job as featured
      const v = new FormData(jobForm);
      const { error } = await supabaseClient.from('jobs').insert({
        poster_id:    currentUser.id,
        company_name: currentProfile.full_name,
        title:        v.get('title').trim(),
        category:     v.get('category'),
        location:     v.get('location').trim(),
        schedule:     v.get('schedule').trim(),
        pay:          v.get('pay').trim(),
        description:  v.get('description').trim(),
        featured:     true,
        is_paid:      true
      });
      
      if (error) throw error;
      
      jobModal.close(); 
      jobForm.reset();
      selectedCategory = 'All';
      document.querySelectorAll('[data-category]').forEach(c =>
        c.classList.toggle('selected', c.dataset.category === 'All'));
      await refreshJobs();
      showToast('Your job is now live! It appears at the top of search results.');
      
    } catch (err) {
      showPaymentModal(
        paymentType === 'featured' ? 'Featured Job' : 'Promoted Listing',
        err.message,
        true
      );
    } finally {
      processPaymentBtn.disabled = false;
      processPaymentBtn.textContent = 'Pay and Post →';
    }
    
  } else {
    // Free post path
    btn.disabled = true;
    try {
      const v = new FormData(jobForm);
      const { error } = await supabaseClient.from('jobs').insert({
        poster_id:    currentUser.id,
        company_name: currentProfile.full_name,
        title:        v.get('title').trim(),
        category:     v.get('category'),
        location:     v.get('location').trim(),
        schedule:     v.get('schedule').trim(),
        pay:          v.get('pay').trim(),
        description:  v.get('description').trim(),
        featured:     false,
        is_paid:      false
      });
      if (error) throw error;
      jobModal.close(); jobForm.reset();
      selectedCategory = 'All';
      document.querySelectorAll('[data-category]').forEach(c =>
        c.classList.toggle('selected', c.dataset.category === 'All'));
      await refreshJobs();
      showToast('Your job is now live!');
    } catch (err) { showToast(`Could not post job: ${err.message}`); }
    finally { btn.disabled = false; }
  }
});

// Payment card selection
document.querySelectorAll('.payment-card').forEach(card => {
  card.addEventListener('click', () => {
    document.querySelectorAll('.payment-card').forEach(c => c.classList.remove('selected'));
    card.classList.add('selected');
    selectedPaymentType = card.querySelector('input[name="payment-type"]').value;
  });
});

// Payment button (process payment)
document.querySelector('#process-payment').addEventListener('click', async () => {
  const paymentType = document.querySelector('input[name="payment-type"]:checked')?.value;
  if (!paymentType) {
    showToast('Please select a payment option first.');
    return;
  }
  
  // Trigger the actual form submission
  document.querySelector('#job-form').dispatchEvent(new Event('submit', { cancelable: true }));
});

// Dashboard: toggle / delete
accountDashboard.addEventListener('click', async e => {
  const tb = e.target.closest('[data-job-toggle]');
  if (tb) {
    const ns = tb.dataset.jobStatus === 'open' ? 'closed' : 'open';
    tb.disabled = true;
    try {
      const { error } = await supabaseClient.from('jobs')
        .update({ status: ns }).eq('id', tb.dataset.jobToggle).eq('poster_id', currentUser.id);
      if (error) throw error;
      await refreshJobs(); await loadDashboard();
      showToast(`Job ${ns === 'open' ? 'reopened' : 'closed'}.`);
    } catch (err) { showToast(`Failed: ${err.message}`); tb.disabled = false; }
    return;
  }
  const db = e.target.closest('[data-job-delete]');
  if (db) {
    if (!confirm(`Delete "${db.dataset.jobTitle}"? This cannot be undone.`)) return;
    db.disabled = true;
    try {
      const { error } = await supabaseClient.from('jobs')
        .delete().eq('id', db.dataset.jobDelete).eq('poster_id', currentUser.id);
      if (error) throw error;
      await refreshJobs(); await loadDashboard();
      showToast('Job deleted.');
    } catch (err) { showToast(`Failed: ${err.message}`); db.disabled = false; }
  }
});

// Profile edit
document.querySelector('#profile-edit-cancel').addEventListener('click', () => {
  populateProfileForm();
  document.querySelector('#profile-edit-section').removeAttribute('open');
});
document.querySelector('#profile-edit-form').addEventListener('submit', async e => {
  e.preventDefault();
  const form = e.currentTarget;
  const saveBtn = form.querySelector('.profile-save-btn');
  const note    = document.querySelector('#profile-edit-note');
  saveBtn.disabled = true; note.hidden = true;
  try {
    const name = form.elements.fullName.value.trim();
    if (!name || name.length > 100) throw new Error('Enter a name between 1 and 100 characters.');

    const updatePayload = { full_name: name };

    // Upload new avatar if selected
    const avatarFile = form.querySelector('#profile-avatar-input').files[0];
    if (avatarFile) {
      try {
        updatePayload.avatar_url = await uploadAvatar(avatarFile, currentUser.id);
      } catch (e) { /* not fatal */ }
    }

    const { error } = await supabaseClient.from('profiles')
      .update(updatePayload).eq('id', currentUser.id);
    if (error) throw error;

    currentProfile = { ...currentProfile, ...updatePayload };
    updateView();
    document.querySelector('#account-summary').textContent = `${name} · ${currentProfile.email}`;
    document.querySelector('#profile-edit-section').removeAttribute('open');
    showToast('Profile updated.');
  } catch (err) { note.textContent = err.message; note.hidden = false; }
  finally { saveBtn.disabled = false; }
});

// Search & filter
searchForm.addEventListener('submit', e => { e.preventDefault(); renderJobs(); });
keywordInput.addEventListener('input', renderJobs);
locationInput.addEventListener('input', renderJobs);
sortSelect.addEventListener('change', renderJobs);
document.querySelectorAll('[data-category]').forEach(btn =>
  btn.addEventListener('click', () => {
    selectedCategory = btn.dataset.category;
    document.querySelectorAll('[data-category]').forEach(c => c.classList.toggle('selected', c === btn));
    renderJobs();
  }));

// ─── Payment functions ───────────────────────────────────────────────────────
async function initializeStripe() {
  if (!window.Stripe) return false;
  if (!supabaseClient) return false;
  
  // Use test key for development - replace with production key when ready
  stripe = window.Stripe('pk_test_TYooMQauvdEDq54NiTphI7jx');
  return true;
}

async function createStripePaymentIntent(amountCents, paymentType) {
  if (!supabaseClient) throw new Error('Not connected to database');
  if (!currentUser) throw new Error('Not authenticated');
  
  const { data, error } = await supabaseClient.functions.invoke('create-payment-intent', {
    body: {
      amount: amountCents,
      currency: 'gbp',
      paymentType: paymentType,
      userId: currentUser.id
    }
  });
  
  if (error) throw error;
  return data.clientSecret;
}

function setupStripeElement() {
  if (!stripe) return;
  
  const elements = stripe.elements();
  stripeElement = elements.create('card', {
    style: {
      base: {
        color: '#c8dae8',
        fontFamily: '"Inter", system-ui, sans-serif',
        fontSize: '14px',
        '::placeholder': {
          color: '#6a8fa8'
        }
      },
      invalid: {
        color: '#e07060',
        iconColor: '#e07060'
      }
    }
  });
  
  stripeElement.mount('#stripe-element');
}

function teardownStripeElement() {
  if (stripeElement) {
    stripeElement.unmount();
    stripeElement.destroy();
    stripeElement = null;
  }
}

function showPaymentModal(title, message, isError = false) {
  const modal = document.querySelector('#payment-modal');
  const content = document.querySelector('#payment-modal-content');
  
  let html = '';
  if (isError) {
    html = `
      <div class="payment-modal-error">
        <strong>${esc(title)}</strong>
        <p>${esc(message)}</p>
      </div>
    `;
  } else {
    html = `
      <div class="payment-modal-success">
        <div class="payment-modal-success-icon">✓</div>
        <h3>${esc(title)}</h3>
        <p>${esc(message)}</p>
      </div>
    `;
  }
  
  content.innerHTML = html;
  modal.showModal();
}

// ─── Boot ─────────────────────────────────────────────────────────────────────
async function init() {
  updateView(); // show home page immediately

  const cfg = window.QUICKWORK_SUPABASE || {};
  if (!cfg.url || !cfg.anonKey) {
    if (!cfg.url && !cfg.anonKey)
      showNotice('Demo mode — connect Supabase to enable real accounts. See SUPABASE_SETUP.md.');
    else
      showNotice('Supabase config incomplete. Add URL and anon key to supabase-config.js.');
    return;
  }
  if (!window.supabase?.createClient) {
    showNotice('Supabase client failed to load. Check your internet connection.');
    return;
  }

  supabaseClient = window.supabase.createClient(cfg.url, cfg.anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });

  // Restore session silently
  const { data, error } = await supabaseClient.auth.getSession();
  if (error) throw error;
  if (data.session) {
    try { await loadProfile(data.session); } catch (err) {
      showToast(`Could not load profile: ${err.message}`);
      updateView();
    }
  }

  // Load jobs if logged in
  if (currentProfile) await refreshJobs();

  // Initialize Stripe payment
  if (window.Stripe) {
    if (await initializeStripe()) {
      setupStripeElement();
    }
  }

  // Watch for auth changes
  supabaseClient.auth.onAuthStateChange((_evt, session) => {
    setTimeout(async () => {
      try {
        await loadProfile(session);
        if (session) await refreshJobs();
      } catch (err) { showToast(`Session error: ${err.message}`); }
    }, 0);
  });
}

init().catch(err => showNotice(`Startup error: ${err.message}`));
