// ─── CONFIG ───────────────────────────────────────────────
const API = 'http://localhost:8000/api';

// ─── STATE ────────────────────────────────────────────────
let currentPage = 'dashboard';
let currentCompanyId = null;
let currentDirectorId = null;

// ─── INIT ─────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  navigateTo('dashboard');
  loadStats();
});

// ─── NAVIGATION ───────────────────────────────────────────
function navigateTo(page, id = null) {
  currentPage = page;
  document.querySelectorAll('.nav-item').forEach(el => {
    el.classList.toggle('active', el.dataset.page === page);
  });

  const main = document.getElementById('main-content');
  const title = document.getElementById('page-title');
  const actions = document.getElementById('topbar-actions');

  actions.innerHTML = '';

  if (page === 'dashboard') {
    title.textContent = 'Dashboard';
    renderDashboard();
  } else if (page === 'companies') {
    title.textContent = 'Companies';
    actions.innerHTML = `<button class="btn btn-primary" onclick="openCompanyModal()">+ Add Company</button>`;
    renderCompanies();
  } else if (page === 'company-detail') {
    currentCompanyId = id;
    title.textContent = 'Company Details';
    renderCompanyDetail(id);
  } else if (page === 'director-detail') {
    currentDirectorId = id;
    title.textContent = 'Director KYC';
    renderDirectorDetail(id);
  }
}

// ─── DASHBOARD ─────────────────────────────────────────────
async function loadStats() {
  try {
    const stats = await apiFetch('/stats');
    document.getElementById('stat-companies').textContent = stats.companies;
    document.getElementById('stat-directors').textContent = stats.directors;
    document.getElementById('stat-pending').textContent   = stats.pending;
    document.getElementById('stat-approved').textContent  = stats.approved;
    document.getElementById('stat-docs').textContent      = stats.documents;
  } catch(e) {}
}

async function renderDashboard() {
  document.getElementById('main-content').innerHTML = `
    <div class="stats-grid">
      <div class="stat-card blue">
        <div class="label">Companies</div>
        <div class="value" id="stat-companies">—</div>
      </div>
      <div class="stat-card">
        <div class="label">Directors</div>
        <div class="value" id="stat-directors">—</div>
      </div>
      <div class="stat-card amber">
        <div class="label">Pending KYC</div>
        <div class="value" id="stat-pending">—</div>
      </div>
      <div class="stat-card green">
        <div class="label">Approved KYC</div>
        <div class="value" id="stat-approved">—</div>
      </div>
      <div class="stat-card">
        <div class="label">Documents</div>
        <div class="value" id="stat-docs">—</div>
      </div>
    </div>
    <div class="card">
      <div class="card-header"><h3>Recent Companies</h3><button class="btn btn-secondary btn-sm" onclick="navigateTo('companies')">View all</button></div>
      <div class="card-body" id="dash-companies-table">Loading...</div>
    </div>`;
  loadStats();
  const companies = await apiFetch('/companies');
  const tbody = companies.slice(0, 5).map(c => `
    <tr>
      <td><a class="link" onclick="navigateTo('company-detail','${c.company_id}')">${c.company_name}</a></td>
      <td class="mono">${c.cin_or_registration_no || '—'}</td>
      <td>${c.contact_email || '—'}</td>
      <td>${fmt(c.created_at)}</td>
    </tr>`).join('') || '<tr><td colspan="4" class="empty-td">No companies yet</td></tr>';
  document.getElementById('dash-companies-table').innerHTML = `
    <div class="table-wrap">
      <table>
        <thead><tr><th>Company</th><th>CIN</th><th>Email</th><th>Created</th></tr></thead>
        <tbody>${tbody}</tbody>
      </table>
    </div>`;
}

// ─── COMPANIES ─────────────────────────────────────────────
async function renderCompanies() {
  document.getElementById('main-content').innerHTML = `
    <div class="card">
      <div class="card-header">
        <h3>All Companies</h3>
        <div class="search-box">
          <span class="search-icon">🔍</span>
          <input type="text" placeholder="Search companies..." id="company-search" oninput="filterCompanies()" style="width:220px">
        </div>
      </div>
      <div class="card-body" id="companies-table">Loading...</div>
    </div>`;
  await reloadCompaniesTable();
}

async function reloadCompaniesTable() {
  const companies = await apiFetch('/companies');
  window._allCompanies = companies;
  renderCompaniesTable(companies);
}

function renderCompaniesTable(companies) {
  const tbody = companies.map(c => `
    <tr>
      <td><strong><a class="link" onclick="navigateTo('company-detail','${c.company_id}')">${c.company_name}</a></strong></td>
      <td class="mono">${c.cin_or_registration_no || '—'}</td>
      <td>${c.contact_email || '—'}</td>
      <td>${c.contact_phone || '—'}</td>
      <td>${fmt(c.created_at)}</td>
      <td>
        <div style="display:flex;gap:6px">
          <button class="btn btn-secondary btn-sm" onclick="openCompanyModal('${c.company_id}')">Edit</button>
          <button class="btn btn-danger btn-sm" onclick="deleteCompany('${c.company_id}','${esc(c.company_name)}')">Delete</button>
        </div>
      </td>
    </tr>`).join('') || '<tr><td colspan="6"><div class="empty-state"><div class="icon">🏢</div><p>No companies yet</p></div></td></tr>';
  document.getElementById('companies-table').innerHTML = `
    <div class="table-wrap">
      <table>
        <thead><tr><th>Name</th><th>CIN</th><th>Email</th><th>Phone</th><th>Created</th><th>Actions</th></tr></thead>
        <tbody>${tbody}</tbody>
      </table>
    </div>`;
}

function filterCompanies() {
  const q = document.getElementById('company-search').value.toLowerCase();
  renderCompaniesTable((window._allCompanies || []).filter(c =>
    c.company_name.toLowerCase().includes(q) ||
    (c.cin_or_registration_no||'').toLowerCase().includes(q) ||
    (c.contact_email||'').toLowerCase().includes(q)
  ));
}

async function openCompanyModal(id = null) {
  let data = {};
  if (id) {
    data = await apiFetch(`/companies/${id}`);
  }
  showModal('companyModal', `
    <div class="modal-header">
      <h3>${id ? 'Edit Company' : 'Add Company'}</h3>
      <button class="close-btn" onclick="closeModal('companyModal')">✕</button>
    </div>
    <div class="modal-body">
      <div class="form-group">
        <label>Company Name <span class="req">*</span></label>
        <input type="text" id="cm-name" value="${data.company_name||''}" placeholder="e.g. Acme Pvt Ltd">
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>CIN / Registration No</label>
          <input type="text" id="cm-cin" value="${data.cin_or_registration_no||''}" placeholder="U12345MH2020PTC123456">
        </div>
        <div class="form-group">
          <label>Incorporation Date</label>
          <input type="date" id="cm-inc" value="${data.incorporation_date||''}">
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Contact Email</label>
          <input type="email" id="cm-email" value="${data.contact_email||''}" placeholder="info@company.com">
        </div>
        <div class="form-group">
          <label>Contact Phone</label>
          <input type="text" id="cm-phone" value="${data.contact_phone||''}" placeholder="+91 98765 43210">
        </div>
      </div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-secondary" onclick="closeModal('companyModal')">Cancel</button>
      <button class="btn btn-primary" onclick="saveCompany('${id||''}')">Save</button>
    </div>`);
}

async function saveCompany(id) {
  const body = {
    company_name: val('cm-name'),
    cin_or_registration_no: val('cm-cin'),
    incorporation_date: val('cm-inc') || null,
    contact_email: val('cm-email'),
    contact_phone: val('cm-phone'),
  };
  if (!body.company_name) return toast('Company name is required', 'error');
  try {
    if (id) await apiFetch(`/companies/${id}`, 'PUT', body);
    else     await apiFetch('/companies', 'POST', body);
    closeModal('companyModal');
    toast(id ? 'Company updated' : 'Company created', 'success');
    await reloadCompaniesTable();
    loadStats();
  } catch(e) { toast(e.message, 'error'); }
}

async function deleteCompany(id, name) {
  if (!confirm(`Delete company "${name}"? This will also delete all directors and documents.`)) return;
  await apiFetch(`/companies/${id}`, 'DELETE');
  toast('Company deleted');
  await reloadCompaniesTable();
  loadStats();
}

// ─── COMPANY DETAIL ────────────────────────────────────────
async function renderCompanyDetail(id) {
  const company = await apiFetch(`/companies/${id}`);
  const directors = await apiFetch(`/companies/${id}/directors`);
  const requirements = await apiFetch(`/companies/${id}/requirements`);

  document.getElementById('topbar-actions').innerHTML = `
    <button class="btn btn-secondary" onclick="openReqModal('${id}')">⚙ KYC Requirements</button>
    <button class="btn btn-primary" onclick="openDirectorModal(null,'${id}')">+ Add Director</button>`;

  const totalDirs = directors.length;
  const approvedDirs = directors.filter(d => d.overall_status === 'approved').length;

  document.getElementById('main-content').innerHTML = `
    <div class="breadcrumb">
      <a onclick="navigateTo('companies')">Companies</a> <span>›</span> <span>${company.company_name}</span>
    </div>

    <div class="card" style="margin-bottom:20px">
      <div class="card-header">
        <h3>${company.company_name}</h3>
        <button class="btn btn-secondary btn-sm" onclick="openCompanyModal('${id}')">Edit</button>
      </div>
      <div class="card-body">
        <div class="detail-grid">
          <div class="detail-item"><div class="key">CIN / Reg No</div><div class="val mono">${company.cin_or_registration_no||'—'}</div></div>
          <div class="detail-item"><div class="key">Incorporation Date</div><div class="val">${company.incorporation_date||'—'}</div></div>
          <div class="detail-item"><div class="key">Email</div><div class="val">${company.contact_email||'—'}</div></div>
          <div class="detail-item"><div class="key">Phone</div><div class="val">${company.contact_phone||'—'}</div></div>
        </div>
        <div style="margin-top:16px">
          <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px">
            <span>KYC Completion (Directors)</span><span>${approvedDirs}/${totalDirs} approved</span>
          </div>
          <div class="progress-bar"><div class="progress-fill green" style="width:${totalDirs?Math.round(approvedDirs/totalDirs*100):0}%"></div></div>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="card-header">
        <h3>Directors (${totalDirs})</h3>
        <div style="display:flex;gap:8px">
          <div class="search-box">
            <span class="search-icon">🔍</span>
            <input type="text" placeholder="Search directors..." id="dir-search" oninput="filterDirectors()" style="width:200px">
          </div>
        </div>
      </div>
      <div id="directors-table" class="card-body">
        ${renderDirectorsTable(directors, requirements)}
      </div>
    </div>`;

  window._allDirectors = directors;
  window._companyRequirements = requirements;
}

function renderDirectorsTable(directors, reqs) {
  if (!directors.length) return `
    <div class="empty-state">
      <div class="icon">👤</div>
      <p>No directors added yet</p>
      <button class="btn btn-primary" onclick="openDirectorModal(null,'${currentCompanyId}')">Add First Director</button>
    </div>`;

  const rows = directors.map(d => {
    const missing = d.required_missing_cnt || 0;
    const status = d.overall_status || 'pending';
    return `<tr>
      <td><a class="link" onclick="navigateTo('director-detail','${d.director_id}')">${d.director_full_name}</a></td>
      <td class="mono">${d.director_din}</td>
      <td>${d.din_status||'—'}</td>
      <td>${d.nationality||'—'}</td>
      <td><span class="badge badge-${status}">${capitalize(status)}</span></td>
      <td>${missing > 0 ? `<span style="color:var(--amber)">${missing} missing</span>` : '<span style="color:var(--green)">Complete</span>'}</td>
      <td>
        <div style="display:flex;gap:6px">
          <button class="btn btn-secondary btn-sm" onclick="navigateTo('director-detail','${d.director_id}')">View KYC</button>
          <button class="btn btn-secondary btn-sm" onclick="openDirectorModal('${d.director_id}','${currentCompanyId}')">Edit</button>
          <button class="btn btn-danger btn-sm" onclick="deleteDirector('${d.director_id}','${esc(d.director_full_name)}')">Del</button>
        </div>
      </td>
    </tr>`;
  }).join('');

  return `<div class="table-wrap">
    <table>
      <thead><tr><th>Name</th><th>DIN</th><th>DIN Status</th><th>Nationality</th><th>KYC Status</th><th>Docs</th><th>Actions</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`;
}

function filterDirectors() {
  const q = document.getElementById('dir-search').value.toLowerCase();
  const filtered = (window._allDirectors || []).filter(d =>
    d.director_full_name.toLowerCase().includes(q) ||
    d.director_din.toLowerCase().includes(q)
  );
  document.getElementById('directors-table').innerHTML = renderDirectorsTable(filtered, window._companyRequirements || []);
}

// ─── DIRECTOR MODAL ────────────────────────────────────────
async function openDirectorModal(id = null, companyId) {
  let data = {};
  if (id) data = await apiFetch(`/directors/${id}`);
  showModal('directorModal', `
    <div class="modal-header">
      <h3>${id ? 'Edit Director' : 'Add Director'}</h3>
      <button class="close-btn" onclick="closeModal('directorModal')">✕</button>
    </div>
    <div class="modal-body">
      <div class="form-row">
        <div class="form-group">
          <label>Full Name <span class="req">*</span></label>
          <input type="text" id="dm-name" value="${data.director_full_name||''}" placeholder="Full legal name">
        </div>
        <div class="form-group">
          <label>Father / Spouse Name</label>
          <input type="text" id="dm-father" value="${data.father_or_spouse_name||''}" placeholder="Father or spouse name">
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>DIN <span class="req">*</span></label>
          <input type="text" id="dm-din" value="${data.director_din||''}" placeholder="e.g. 00123456">
        </div>
        <div class="form-group">
          <label>DIN Status</label>
          <select id="dm-dins">
            <option value="">Select...</option>
            ${['Approved','Deactivated','Surrendered','Disqualified'].map(s=>`<option ${data.din_status===s?'selected':''}>${s}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Date of Birth</label>
          <input type="date" id="dm-dob" value="${data.date_of_birth||''}">
        </div>
        <div class="form-group">
          <label>Gender</label>
          <select id="dm-gender">
            <option value="">Select...</option>
            ${['Male','Female','Other'].map(g=>`<option ${data.gender===g?'selected':''}>${g}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Nationality</label>
          <input type="text" id="dm-nationality" value="${data.nationality||'Indian'}" placeholder="Indian">
        </div>
        <div class="form-group">
          <label>Country</label>
          <input type="text" id="dm-country" value="${data.country||'India'}" placeholder="India">
        </div>
      </div>
      <div class="form-group">
        <label>Address Line 1</label>
        <input type="text" id="dm-addr1" value="${data.address_line1||''}" placeholder="Flat/House No, Street">
      </div>
      <div class="form-group">
        <label>Address Line 2</label>
        <input type="text" id="dm-addr2" value="${data.address_line2||''}" placeholder="Area, Locality">
      </div>
      <div class="form-row-3">
        <div class="form-group">
          <label>City</label>
          <input type="text" id="dm-city" value="${data.city||''}" placeholder="Mumbai">
        </div>
        <div class="form-group">
          <label>State</label>
          <input type="text" id="dm-state" value="${data.state||''}" placeholder="Maharashtra">
        </div>
        <div class="form-group">
          <label>Pincode</label>
          <input type="text" id="dm-pincode" value="${data.pincode||''}" placeholder="400001">
        </div>
      </div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-secondary" onclick="closeModal('directorModal')">Cancel</button>
      <button class="btn btn-primary" onclick="saveDirector('${id||''}','${companyId}')">Save</button>
    </div>`);
}

async function saveDirector(id, companyId) {
  const body = {
    company_id: companyId,
    director_full_name:   val('dm-name'),
    father_or_spouse_name:val('dm-father'),
    director_din:         val('dm-din'),
    din_status:           val('dm-dins'),
    date_of_birth:        val('dm-dob') || null,
    nationality:          val('dm-nationality'),
    gender:               val('dm-gender'),
    address_line1:        val('dm-addr1'),
    address_line2:        val('dm-addr2'),
    city:                 val('dm-city'),
    state:                val('dm-state'),
    pincode:              val('dm-pincode'),
    country:              val('dm-country'),
  };
  if (!body.director_full_name) return toast('Name is required', 'error');
  if (!body.director_din)       return toast('DIN is required', 'error');
  try {
    if (id) await apiFetch(`/directors/${id}`, 'PUT', body);
    else    await apiFetch('/directors', 'POST', body);
    closeModal('directorModal');
    toast(id ? 'Director updated' : 'Director added', 'success');
    renderCompanyDetail(currentCompanyId);
    loadStats();
  } catch(e) { toast(e.message, 'error'); }
}

async function deleteDirector(id, name) {
  if (!confirm(`Delete director "${name}"? All KYC documents will be deleted.`)) return;
  await apiFetch(`/directors/${id}`, 'DELETE');
  toast('Director deleted');
  renderCompanyDetail(currentCompanyId);
  loadStats();
}

// ─── KYC REQUIREMENTS ──────────────────────────────────────
async function openReqModal(companyId) {
  const allTypes = await apiFetch('/document-types');
  const existing = await apiFetch(`/companies/${companyId}/requirements`);
  const existingCodes = existing.map(r => r.document_type_code);

  const items = allTypes.map(t => {
    const isChecked = existingCodes.includes(t.document_type_code);
    return `
      <div class="req-item">
        <input type="checkbox" id="req-${t.document_type_code}" value="${t.document_type_code}" ${isChecked?'checked':''}>
        <label for="req-${t.document_type_code}">${t.document_type_name}</label>
        <span class="req-mandatory">Mandatory</span>
      </div>`;
  }).join('');

  showModal('reqModal', `
    <div class="modal-header">
      <h3>KYC Requirements</h3>
      <button class="close-btn" onclick="closeModal('reqModal')">✕</button>
    </div>
    <div class="modal-body">
      <div class="alert alert-info">Select which document types are required for this company's directors.</div>
      <div class="req-list">${items}</div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-secondary" onclick="closeModal('reqModal')">Cancel</button>
      <button class="btn btn-primary" onclick="saveRequirements('${companyId}')">Save Requirements</button>
    </div>`);
}

async function saveRequirements(companyId) {
  const checkboxes = document.querySelectorAll('#reqModal input[type=checkbox]:checked');
  const requirements = Array.from(checkboxes).map(cb => ({ code: cb.value, is_mandatory: true }));
  await apiFetch(`/companies/${companyId}/requirements`, 'POST', requirements);
  closeModal('reqModal');
  toast('KYC requirements saved', 'success');
}

// ─── DIRECTOR DETAIL / KYC ─────────────────────────────────
async function renderDirectorDetail(directorId) {
  const [director, documents, summary, audit] = await Promise.all([
    apiFetch(`/directors/${directorId}`),
    apiFetch(`/directors/${directorId}/documents`),
    apiFetch(`/directors/${directorId}/summary`),
    apiFetch(`/directors/${directorId}/audit`),
  ]);

  document.getElementById('topbar-actions').innerHTML = `
    <button class="btn btn-primary" onclick="openUploadModal('${directorId}')">+ Upload Document</button>`;

  document.getElementById('main-content').innerHTML = `
    <div class="breadcrumb">
      <a onclick="navigateTo('companies')">Companies</a> <span>›</span>
      <a onclick="navigateTo('company-detail','${director.company_id}')">${director.company_name}</a>
      <span>›</span> <span>${director.director_full_name}</span>
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-bottom:20px">
      <!-- Director Info -->
      <div class="card">
        <div class="card-header">
          <h3>Director Information</h3>
          <button class="btn btn-secondary btn-sm" onclick="openDirectorModal('${directorId}','${director.company_id}')">Edit</button>
        </div>
        <div class="card-body">
          <div class="detail-grid">
            <div class="detail-item"><div class="key">Full Name</div><div class="val">${director.director_full_name}</div></div>
            <div class="detail-item"><div class="key">DIN</div><div class="val mono">${director.director_din}</div></div>
            <div class="detail-item"><div class="key">DIN Status</div><div class="val">${director.din_status||'—'}</div></div>
            <div class="detail-item"><div class="key">DOB</div><div class="val">${director.date_of_birth||'—'}</div></div>
            <div class="detail-item"><div class="key">Gender</div><div class="val">${director.gender||'—'}</div></div>
            <div class="detail-item"><div class="key">Nationality</div><div class="val">${director.nationality||'—'}</div></div>
            <div class="detail-item"><div class="key">Father/Spouse</div><div class="val">${director.father_or_spouse_name||'—'}</div></div>
            <div class="detail-item"><div class="key">City</div><div class="val">${director.city||'—'}, ${director.state||''}</div></div>
          </div>
        </div>
      </div>

      <!-- KYC Summary -->
      <div class="card">
        <div class="card-header"><h3>KYC Summary</h3></div>
        <div class="card-body">
          <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px">
            <div style="font-size:32px">${summary.summary.overall_status==='approved'?'✅':summary.summary.overall_status==='rejected'?'❌':'⏳'}</div>
            <div>
              <div style="font-weight:600;font-size:15px">${capitalize(summary.summary.overall_status)}</div>
              <div style="font-size:12px;color:var(--text3)">${summary.summary.required_missing_cnt} required doc(s) pending</div>
            </div>
          </div>
          <div style="font-size:12px;font-weight:600;color:var(--text3);text-transform:uppercase;letter-spacing:0.05em;margin-bottom:8px">Document Checklist</div>
          ${summary.requirements.map(r => `
            <div class="req-status-row">
              <div>
                <div class="doc-name">${r.document_type_name}</div>
                <div style="font-size:11px;color:var(--text3)">${r.is_mandatory?'Mandatory':'Optional'}</div>
              </div>
              <span class="check">${r.fulfilled?'✅':'❌'}</span>
            </div>`).join('') || '<p style="color:var(--text3);font-size:13px">No requirements configured for this company.</p>'}
        </div>
      </div>
    </div>

    <!-- Documents -->
    <div class="card" style="margin-bottom:20px">
      <div class="card-header">
        <h3>KYC Documents (${documents.length})</h3>
        <button class="btn btn-primary btn-sm" onclick="openUploadModal('${directorId}')">+ Upload</button>
      </div>
      <div class="card-body">
        ${documents.length === 0 ? `
          <div class="empty-state">
            <div class="icon">📄</div>
            <p>No documents uploaded yet</p>
            <button class="btn btn-primary" onclick="openUploadModal('${directorId}')">Upload First Document</button>
          </div>` : `
          <div class="doc-grid">
            ${documents.map(d => docCard(d)).join('')}
          </div>`}
      </div>
    </div>

    <!-- Audit Log -->
    <div class="card">
      <div class="card-header"><h3>Audit Log</h3></div>
      <div class="card-body">
        ${audit.length === 0 ? '<p style="color:var(--text3);font-size:13px">No activity yet</p>' : `
        <div class="table-wrap">
          <table>
            <thead><tr><th>Action</th><th>Remarks</th><th>By</th><th>Time</th></tr></thead>
            <tbody>
              ${audit.map(a => `<tr>
                <td><span class="badge badge-${a.action==='approved'?'approved':a.action==='rejected'?'rejected':'pending'}">${capitalize(a.action)}</span></td>
                <td>${a.remarks||'—'}</td>
                <td>${a.performed_by||'—'}</td>
                <td>${fmt(a.performed_at)}</td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>`}
      </div>
    </div>`;
}

function docCard(d) {
  const isImage = d.mime_type && d.mime_type.startsWith('image/');
  const isPdf   = d.mime_type === 'application/pdf';
  return `
    <div class="doc-card">
      <div class="doc-card-header">
        <div>
          <div class="doc-card-title">${d.document_type_name}</div>
          <div class="doc-card-meta">${d.uploaded_filename||'file'} · ${fmtSize(d.file_size_bytes)}</div>
          ${d.document_number ? `<div class="doc-card-meta mono">No: ${d.document_number}</div>` : ''}
        </div>
        <span class="badge badge-${d.status}">${capitalize(d.status)}</span>
      </div>
      ${isImage ? `<img src="${d.upload_file_url}" style="width:100%;border-radius:6px;max-height:120px;object-fit:cover;margin-bottom:8px" onclick="window.open('${d.upload_file_url}')">` : ''}
      ${isPdf   ? `<div style="background:var(--surface2);border-radius:6px;padding:10px;text-align:center;margin-bottom:8px;cursor:pointer;font-size:12px;color:var(--text3)" onclick="window.open('${d.upload_file_url}')">📄 View PDF</div>` : ''}
      <div class="doc-card-actions">
        ${d.status !== 'approved' ? `<button class="btn btn-success btn-sm" onclick="updateDocStatus('${d.kyc_document_id}','approved')">Approve</button>` : ''}
        ${d.status !== 'rejected' ? `<button class="btn btn-danger btn-sm" onclick="updateDocStatus('${d.kyc_document_id}','rejected')">Reject</button>` : ''}
        ${d.status !== 'pending'  ? `<button class="btn btn-secondary btn-sm" onclick="updateDocStatus('${d.kyc_document_id}','pending')">Reset</button>` : ''}
        <button class="btn btn-secondary btn-sm" onclick="window.open('${d.upload_file_url}')">View</button>
        <button class="btn btn-danger btn-sm" onclick="deleteDoc('${d.kyc_document_id}')">Del</button>
      </div>
      <div style="font-size:11px;color:var(--text3);margin-top:6px">${fmt(d.created_at)}</div>
    </div>`;
}

async function updateDocStatus(docId, status) {
  const remarks = status === 'rejected' ? prompt('Reason for rejection (optional):') : null;
  await apiFetch(`/documents/${docId}/status?status=${status}${remarks?'&remarks='+encodeURIComponent(remarks):''}`, 'PUT');
  toast(`Document ${status}`, status === 'approved' ? 'success' : 'warning');
  renderDirectorDetail(currentDirectorId);
}

async function deleteDoc(docId) {
  if (!confirm('Delete this document?')) return;
  await apiFetch(`/documents/${docId}`, 'DELETE');
  toast('Document deleted');
  renderDirectorDetail(currentDirectorId);
}

// ─── UPLOAD MODAL ──────────────────────────────────────────
async function openUploadModal(directorId) {
  const types = await apiFetch('/document-types');
  showModal('uploadModal', `
    <div class="modal-header">
      <h3>Upload KYC Document</h3>
      <button class="close-btn" onclick="closeModal('uploadModal')">✕</button>
    </div>
    <div class="modal-body">
      <div class="form-group">
        <label>Document Type <span class="req">*</span></label>
        <select id="up-type">
          <option value="">Select document type...</option>
          ${types.map(t => `<option value="${t.document_type_code}">${t.document_type_name}</option>`).join('')}
        </select>
      </div>
      <div class="form-group">
        <label>Document Number (PAN/Aadhaar/Passport etc.)</label>
        <input type="text" id="up-number" placeholder="Enter document number if applicable">
      </div>
      <div class="form-row">
        <div class="form-group">
          <label>Issue Date</label>
          <input type="date" id="up-issue">
        </div>
        <div class="form-group">
          <label>Expiry Date</label>
          <input type="date" id="up-expiry">
        </div>
      </div>
      <div class="form-group">
        <label>File <span class="req">*</span></label>
        <div class="upload-zone" id="upload-zone" onclick="document.getElementById('up-file').click()"
          ondragover="event.preventDefault();this.classList.add('dragover')"
          ondragleave="this.classList.remove('dragover')"
          ondrop="handleDrop(event)">
          <div class="icon">📤</div>
          <p id="upload-zone-text">Click or drag & drop file here<br><small style="color:var(--text3)">PDF, JPG, PNG supported · Max 10MB</small></p>
        </div>
        <input type="file" id="up-file" style="display:none" accept=".pdf,.jpg,.jpeg,.png,.webp" onchange="handleFileSelect(this)">
      </div>
    </div>
    <div class="modal-footer">
      <button class="btn btn-secondary" onclick="closeModal('uploadModal')">Cancel</button>
      <button class="btn btn-primary" id="upload-btn" onclick="uploadDocument('${directorId}')">Upload</button>
    </div>`);
}

function handleFileSelect(input) {
  const file = input.files[0];
  if (file) document.getElementById('upload-zone-text').innerHTML = `<strong>${file.name}</strong><br><small>${fmtSize(file.size)}</small>`;
}

function handleDrop(event) {
  event.preventDefault();
  document.getElementById('upload-zone').classList.remove('dragover');
  const file = event.dataTransfer.files[0];
  if (file) {
    const dt = new DataTransfer();
    dt.items.add(file);
    document.getElementById('up-file').files = dt.files;
    document.getElementById('upload-zone-text').innerHTML = `<strong>${file.name}</strong><br><small>${fmtSize(file.size)}</small>`;
  }
}

async function uploadDocument(directorId) {
  const type   = val('up-type');
  const number = val('up-number');
  const issue  = val('up-issue');
  const expiry = val('up-expiry');
  const file   = document.getElementById('up-file').files[0];
  if (!type) return toast('Select document type', 'error');
  if (!file) return toast('Select a file', 'error');

  const btn = document.getElementById('upload-btn');
  btn.disabled = true; btn.textContent = 'Uploading...';

  const fd = new FormData();
  fd.append('document_type_code', type);
  fd.append('document_number', number);
  fd.append('issue_date', issue);
  fd.append('expiry_date', expiry);
  fd.append('file', file);

  try {
    await fetch(`${API}/directors/${directorId}/documents`, { method: 'POST', body: fd });
    closeModal('uploadModal');
    toast('Document uploaded', 'success');
    renderDirectorDetail(currentDirectorId);
  } catch(e) {
    toast('Upload failed', 'error');
    btn.disabled = false; btn.textContent = 'Upload';
  }
}

// ─── HELPERS ───────────────────────────────────────────────
async function apiFetch(path, method = 'GET', body = null) {
  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(API + path, opts);
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'Request failed' }));
    throw new Error(err.detail || 'Request failed');
  }
  return res.json();
}

function showModal(id, html) {
  let el = document.getElementById(id);
  if (!el) {
    el = document.createElement('div');
    el.id = id;
    el.className = 'modal-overlay';
    document.body.appendChild(el);
    el.addEventListener('click', e => { if (e.target === el) closeModal(id); });
  }
  el.innerHTML = `<div class="modal modal-lg">${html}</div>`;
  el.style.display = 'flex';
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.style.display = 'none';
}

function toast(msg, type = '') {
  const container = document.getElementById('toast-container');
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.textContent = msg;
  container.appendChild(t);
  setTimeout(() => t.remove(), 3000);
}

function val(id) {
  const el = document.getElementById(id);
  return el ? el.value.trim() : '';
}

function fmt(dateStr) {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function fmtSize(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1048576).toFixed(1) + ' MB';
}

function capitalize(str) {
  return str ? str.charAt(0).toUpperCase() + str.slice(1) : '';
}

function esc(str) {
  return (str||'').replace(/'/g, "\\'").replace(/"/g, '&quot;');
}
