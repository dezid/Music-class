/* ==========================================================================
   MUSIC CLASS - site behaviour (used by index.html and register.html)
   ========================================================================== */
'use strict';

/* >>> PASTE YOUR APPS SCRIPT WEB APP URL BELOW (it ends in /exec) <<< */
const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbw8yJ2IOtchxDq-nKf7vh4OBLyafo_8Z-QESUYO4iPowk_T-g0FDizk4h9R-KI5KxHR/exec';

const REQUEST_TIMEOUT_MS = 20000;

/* ---------- Shared: navigation, scroll animations, footer year ---------- */
function initNavigation() {
  const toggle = document.querySelector('.nav-toggle');
  const menu = document.querySelector('.nav-menu');
  if (!toggle || !menu) return;

  const setOpen = (open) => {
    menu.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  };
  toggle.addEventListener('click', () => setOpen(!menu.classList.contains('open')));
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menu.classList.contains('open')) { setOpen(false); toggle.focus(); }
  });
}

function initReveal() {
  const items = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) {
    items.forEach((el) => el.classList.add('visible'));
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1 });
  items.forEach((el) => observer.observe(el));
}

/* If a remote photo fails to load, remove it so the icon behind it shows. */
function initImageFallback() {
  document.querySelectorAll('.card-media img').forEach((img) => {
    if (img.complete && img.naturalWidth === 0 && img.loading !== 'lazy') img.remove();
    else img.addEventListener('error', () => img.remove());
  });
}

/* ---------- Registration form ---------- */
function initRegistrationForm() {
  const form = document.getElementById('registration-form');
  if (!form) return;

  const statusBox = document.getElementById('form-status');
  const button = document.getElementById('submit-btn');
  const buttonLabel = button.querySelector('.btn-label');
  const conditional = document.getElementById('experience-fields');
  const experienceInputs = conditional.querySelectorAll('input, select');
  const instrumentBoxes = [...form.querySelectorAll('input[name="instruments"]')];

  let isSubmitting = false;
  let lastAttempt = null; // { fingerprint, id }: lets a retry reuse its ID, so no duplicate rows

  form.noValidate = true; // we show our own, friendlier messages

  /* Show or hide the experience fields. Disabled fields are never validated. */
  function updateExperienceFields() {
    const show = form.elements.experience.value === 'Yes';
    conditional.classList.toggle('open', show);
    experienceInputs.forEach((field) => {
      field.disabled = !show;
      if (!show) { field.value = ''; setError(field.id, ''); }
    });
  }

  function setError(key, message) {
    const box = document.getElementById(`${key}-error`);
    if (box) box.textContent = message;
    const fields = key === 'instruments' ? instrumentBoxes
      : key === 'experience' ? [...form.querySelectorAll('input[name="experience"]')]
      : [document.getElementById(key)];
    fields.forEach((f) => f && f.setAttribute('aria-invalid', String(Boolean(message))));
  }

  function getMessage(key) {
    const value = (id) => form.elements[id].value.trim();
    const experienced = form.elements.experience.value === 'Yes';
    switch (key) {
      case 'studentName': return value(key).length < 2 ? 'Please enter the student\u2019s name.' : '';
      case 'age': {
        const n = Number(value(key));
        return Number.isInteger(n) && n >= 3 && n <= 99 ? '' : 'Please enter an age between 3 and 99.';
      }
      case 'parentName': return value(key).length < 2 ? 'Please enter the parent or guardian\u2019s name.' : '';
      case 'phone': {
        const v = value(key);
        const digits = v.replace(/\D/g, '').length;
        return /^\+?[\d\s()-]+$/.test(v) && digits >= 10 && digits <= 15 ? '' : 'Please enter a valid phone number.';
      }
      case 'email': return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value(key)) ? '' : 'Please enter a valid email address.';
      case 'experience': return form.elements.experience.value ? '' : 'Please choose Yes or No.';
      case 'previousInstrument': return experienced && !value(key) ? 'Please tell us what you have played.' : '';
      case 'duration': {
        const n = Number(value(key));
        return experienced && !(n > 0 && n <= 99) ? 'Please enter a number from 1 to 99.' : '';
      }
      case 'durationUnit': return experienced && !value(key) ? 'Please choose months or years.' : '';
      case 'instruments': return instrumentBoxes.some((b) => b.checked) ? '' : 'Please select at least one instrument.';
      case 'consent': return form.elements.consent.checked ? '' : 'Please tick this box to continue.';
      default: return '';
    }
  }

  const FIELDS = ['studentName', 'age', 'parentName', 'phone', 'email', 'experience',
    'previousInstrument', 'duration', 'durationUnit', 'instruments', 'consent'];

  function validateForm() {
    let firstInvalid = null;
    FIELDS.forEach((key) => {
      const message = getMessage(key);
      setError(key, message);
      if (message && !firstInvalid) firstInvalid = key;
    });
    if (firstInvalid) {
      const target = firstInvalid === 'instruments' ? instrumentBoxes[0]
        : firstInvalid === 'experience' ? form.querySelector('input[name="experience"]')
        : document.getElementById(firstInvalid);
      target.focus();
    }
    return !firstInvalid;
  }

  function collectData() {
    const data = new FormData(form);
    const text = (name) => (data.get(name) || '').toString().trim();
    return {
      studentName: text('studentName'),
      gender: text('gender'),
      age: Number(text('age')),
      parentName: text('parentName'),
      phone: text('phone'),
      email: text('email'),
      experience: text('experience'),
      previousInstrument: text('previousInstrument'),
      duration: text('duration'),
      durationUnit: text('durationUnit'),
      instruments: data.getAll('instruments'),
      consent: form.elements.consent.checked,
      website: text('website')
    };
  }

  function showStatus(type, message) {
    statusBox.className = `status ${type ? `status-${type}` : ''}`;
    statusBox.textContent = message;
  }

  function setLoading(loading) {
    isSubmitting = loading;
    button.disabled = loading;
    button.classList.toggle('loading', loading);
    buttonLabel.textContent = loading ? 'SUBMITTING\u2026' : 'SUBMIT REGISTRATION';
    form.setAttribute('aria-busy', String(loading));
  }

  form.addEventListener('change', (e) => {
    if (e.target.name === 'experience') updateExperienceFields();
  });

  // Clear an error as soon as the person fixes it
  ['input', 'change'].forEach((type) => form.addEventListener(type, (e) => {
    const key = ['instruments', 'experience'].includes(e.target.name) ? e.target.name : e.target.id;
    const box = document.getElementById(`${key}-error`);
    if (box && box.textContent) setError(key, getMessage(key));
  }));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    showStatus('', '');
    if (!validateForm()) {
      showStatus('error', 'Please check the highlighted fields and try again.');
      return;
    }
    if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(APPS_SCRIPT_URL)) {
      showStatus('error', 'Online registration is not connected yet. Please call 07856075454 to register.');
      console.warn('Set APPS_SCRIPT_URL at the top of script.js.');
      return;
    }

    const data = collectData();
    const fingerprint = JSON.stringify(data);
    if (!lastAttempt || lastAttempt.fingerprint !== fingerprint) {
      lastAttempt = { fingerprint, id: makeId() };
    }
    data.submissionId = lastAttempt.id;

    setLoading(true);
    showStatus('info', 'Sending your registration\u2026');
    try {
      await sendRegistration(data);
      form.reset();                 // only cleared after confirmed success
      updateExperienceFields();
      lastAttempt = null;
      showStatus('success', `Thank you! The registration for ${data.studentName} has been received. We will be in touch soon.`);
    } catch (error) {
      console.error(error);
      showStatus('error', `${error.userMessage || 'We could not confirm your registration.'} Your details are still on the form. Please try again, or call 07856075454.`);
    } finally {
      setLoading(false);
      statusBox.focus();
    }
  });

  updateExperienceFields();
}

/* ---------- Talking to Google Apps Script ----------
   1. POST as text/plain. This is a "simple" request, so the browser sends no
      CORS preflight (Apps Script cannot answer one).
   2. Usually the JSON reply is readable and we are done.
   3. If the browser blocks or garbles the reply, the row may still have been
      saved, so we ASK the script (JSONP, which CORS does not affect).
   Success is shown only when the script itself says the row was saved.        */
async function sendRegistration(data) {
  let reply = null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(APPS_SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(data),
      redirect: 'follow',
      signal: controller.signal
    });
    reply = await response.json();
  } catch (error) {
    console.warn('Could not read the direct reply; checking with the server.', error);
  } finally {
    clearTimeout(timer);
  }

  if (reply && reply.result === 'success') return;
  if (reply && reply.result === 'error') {
    throw Object.assign(new Error(reply.message), { userMessage: reply.message });
  }

  for (let attempt = 0; attempt < 3; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    try {
      const check = await jsonp(`${APPS_SCRIPT_URL}?action=status&id=${encodeURIComponent(data.submissionId)}`);
      if (check.saved) return;
    } catch (error) {
      console.warn(error);
    }
  }
  throw new Error('Submission could not be confirmed.');
}

function jsonp(url) {
  return new Promise((resolve, reject) => {
    const name = `mcCallback_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
    const script = document.createElement('script');
    const finish = (settle, value) => {
      clearTimeout(timer);
      script.remove();
      window[name] = () => {}; // harmless if a late reply arrives
      settle(value);
    };
    const timer = setTimeout(() => finish(reject, new Error('Status check timed out')), 10000);
    window[name] = (value) => finish(resolve, value);
    script.onerror = () => finish(reject, new Error('Status check failed'));
    script.src = `${url}&callback=${name}`;
    document.body.appendChild(script);
  });
}

function makeId() {
  if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/* ---------- Start ---------- */
initNavigation();
initReveal();
initImageFallback();
initRegistrationForm();
document.querySelectorAll('[data-year]').forEach((el) => { el.textContent = new Date().getFullYear(); });
