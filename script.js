/**
 * SETUP INSTRUCTIONS:
 * 1. Publish your Google Sheets as CSV (File → Share → Publish to web → CSV)
 * 2. Replace the URLs below with your published CSV links
 * 3. Create a Google Form for referrals and paste the URL
 * 
 * Your bot creates these columns: Date Added, Company, Position, Salary, 
 * Clearance Required, Location, Posted Date, Deadline, Status, 
 * Sponsor Clearance, Link, Posted By
 */

// 1) Put your published CSV links here
const JOBS_CSV_URL = "PASTE_JOBS_CSV_URL";
const REFERRALS_CSV_URL = "PASTE_REFERRALS_CSV_URL";

// 2) Put your Google Form link for referrals here
const REFERRAL_FORM_URL = "PASTE_GOOGLE_FORM_URL";

document.getElementById("submitReferral").href = REFERRAL_FORM_URL;

function csvToData(url) {
  return fetch(url)
    .then(res => res.text())
    .then(text => new Promise(resolve => {
      Papa.parse(text, { header: true, skipEmptyLines: true, complete: r => resolve(r.data) });
    }));
}

function el(html) {
  const d = document.createElement("div");
  d.innerHTML = html.trim();
  return d.firstChild;
}

function daysUntil(dateStr) {
  if (!dateStr) return null;
  const today = new Date();
  const d = new Date(dateStr);
  if (isNaN(d)) return null;
  const ms = d - today;
  return Math.ceil(ms / 86400000);
}

function buildLocationOptions(data) {
  const locSet = new Set();
  data.forEach(j => { 
    if (j.Location) locSet.add(j.Location.trim()); 
  });
  const select = document.getElementById("location");
  [...locSet].sort().forEach(loc => {
    const opt = document.createElement("option");
    opt.value = loc;
    opt.textContent = loc;
    select.appendChild(opt);
  });
}

function renderJobs(data) {
  const q = document.getElementById("q").value.toLowerCase().trim();
  const clearance = document.getElementById("clearance").value;
  const location = document.getElementById("location").value;
  const status = document.getElementById("status").value;

  const list = document.getElementById("job-container");
  list.innerHTML = "";

  let filtered = data;

  if (q) {
    filtered = filtered.filter(j =>
      (j.Company || "").toLowerCase().includes(q) ||
      (j.Position || "").toLowerCase().includes(q)
    );
  }
  if (clearance) {
    if (clearance === "none") {
      filtered = filtered.filter(j => !(j["Clearance Required"] || j.Clearance));
    } else {
      filtered = filtered.filter(j => (j["Clearance Required"] || j.Clearance || "").toLowerCase() === clearance.toLowerCase());
    }
  }
  if (location) {
    filtered = filtered.filter(j => (j.Location || "").trim() === location);
  }
  if (status) {
    if (status === "active") {
      filtered = filtered.filter(j => !j.Status || j.Status.toLowerCase() === 'active');
    } else if (status === "closed") {
      filtered = filtered.filter(j => j.Status && j.Status.toLowerCase() === 'closed');
    }
  }

  // Sort: soonest deadline first, then most recent posting
  filtered.sort((a, b) => {
    const da = new Date(a.Deadline || "2100-01-01");
    const db = new Date(b.Deadline || "2100-01-01");
    if (da - db !== 0) return da - db;
    const pa = new Date(a["Posted Date"] || a.Date_Posted || a.Posted || "1970-01-01");
    const pb = new Date(b["Posted Date"] || b.Date_Posted || b.Posted || "1970-01-01");
    return pb - pa;
  });

  filtered.forEach(job => {
    const dleft = daysUntil(job.Deadline);
    const soon = dleft !== null && dleft <= 7;
    const newPost = (() => {
      const p = new Date(job["Posted Date"] || job.Date_Posted || job.Posted);
      if (isNaN(p)) return false;
      const days = Math.ceil((new Date() - p) / 86400000);
      return days <= 7;
    })();

    // Check if job is closed/expired
    const isClosed = job.Status && job.Status.toLowerCase() === 'closed';

    const badges = [];
    if (isClosed) badges.push(`<span class="badge" style="background-color: #ef4444; color: white;">Closed</span>`);
    else if (soon) badges.push(`<span class="badge">Closing soon</span>`);
    if (newPost && !isClosed) badges.push(`<span class="badge">New</span>`);
    
    const clearance = job["Clearance Required"] || job.Clearance;
    if (clearance) badges.push(`<span class="badge">${clearance}</span>`);
    if (job.Salary) badges.push(`<span class="badge">${job.Salary}</span>`);
    
    // Show sponsor clearance info
    if (job["Sponsor Clearance"] === 'Yes') {
      badges.push(`<span class="badge" style="background-color: #22c55e; color: white;">Sponsor Available</span>`);
    }

    const card = el(`
      <div class="card${isClosed ? ' closed' : ''}">
        <h3>${job.Company || "Unknown Company"}</h3>
        <div class="meta"><strong>${job.Position || "Role TBA"}</strong></div>
        <div class="meta">${job.Location || ""}</div>
        <div class="meta">
          Posted: ${job["Posted Date"] || job.Posted || "N/A"}  •  Deadline: ${job.Deadline || "N/A"}
        </div>
        <div class="badges">${badges.join(" ")}</div>
        ${job.Link ? `<p><a href="${job.Link}" target="_blank" rel="noopener">Apply Here</a></p>` : ""}
        ${job["Posted By"] ? `<div class="meta">Posted by: ${job["Posted By"]}</div>` : ""}
      </div>
    `);
    list.appendChild(card);
  });
}

function renderReferrals(data) {
  const list = document.getElementById("referral-container");
  list.innerHTML = "";

  data.forEach(p => {
    const card = el(`
      <div class="card">
        <h3>${p.Company || "Company TBA"}</h3>
        <div class="meta"><strong>${p.Discord_Name || "Anonymous"}</strong> ${p.Role ? " • " + p.Role : ""}</div>
        <p>${p.Notes || ""}</p>
        ${p.Contact_Link ? `<p><a href="${p.Contact_Link}" target="_blank" rel="noopener">Contact</a></p>` : ""}
      </div>
    `);
    list.appendChild(card);
  });
}

async function loadAll() {
  const [jobs, refs] = await Promise.all([
    csvToData(JOBS_CSV_URL),
    csvToData(REFERRALS_CSV_URL),
  ]);

  // Precompute location options once
  buildLocationOptions(jobs);

  // Initial render
  renderJobs(jobs);
  renderReferrals(refs);

  // Wire up filters
  document.getElementById("q").addEventListener("input", () => renderJobs(jobs));
  document.getElementById("clearance").addEventListener("change", () => renderJobs(jobs));
  document.getElementById("location").addEventListener("change", () => renderJobs(jobs));
  document.getElementById("status").addEventListener("change", () => renderJobs(jobs));
}

loadAll();