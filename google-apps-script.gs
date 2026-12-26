/**
 * MUSIC CLASS registration backend (Google Apps Script).
 * 1. Put your Sheet ID below.
 * 2. Run setup() once from the editor.
 * 3. Deploy > New deployment > Web app (Execute as: Me, Access: Anyone).
 */
const SHEET_ID = 'PASTE_YOUR_GOOGLE_SHEET_ID_HERE';
const SHEET_NAME = 'Registrations';

const HEADERS = [
  'Submission Date & Time', 'Student Name', 'Gender', 'Age', 'Parent / Guardian Name',
  'Phone Number', 'Email Address', 'Previous Music Experience', 'Previous Instrument',
  'Experience Duration', 'Duration Unit', 'Selected Instruments', 'Registration Status'
];
const GENDERS = ['', 'Male', 'Female', 'Prefer not to say'];
const INSTRUMENTS = ['Piano / Keyboard', 'Box / Lead Guitar', 'Bass Guitar'];

/** Run once: creates the tab and headings, and asks you to grant permission. */
function setup() {
  getSheet_();
}

/** Receives the form data as a JSON string and appends one row. */
function doPost(e) {
  const lock = LockService.getScriptLock();
  let locked = false;
  try {
    if (!e || !e.postData || !e.postData.contents) throw userError_('No data received.');

    let data;
    try {
      data = JSON.parse(e.postData.contents);
    } catch (err) {
      throw userError_('The data sent could not be read.');
    }
    if (!data || data.website) throw userError_('Submission rejected.'); // spam trap

    const row = buildRow_(data);
    const id = clean_(data.submissionId, 80);

    lock.waitLock(15000); // one write at a time
    locked = true;

    const cache = CacheService.getScriptCache();
    if (id && cache.get(id)) return json_({ result: 'success', duplicate: true });

    const sheet = getSheet_();
    sheet.appendRow(row);
    sheet.getRange(sheet.getLastRow(), 1).setNumberFormat('dd/mm/yyyy hh:mm:ss');
    SpreadsheetApp.flush(); // make sure it is written before reporting success
    if (id) cache.put(id, 'saved', 21600); // remembered for 6 hours

    return json_({ result: 'success' });
  } catch (err) {
    console.error(err);
    return json_({
      result: 'error',
      message: err.isUserError ? err.message : 'The registration could not be saved.'
    });
  } finally {
    if (locked) lock.releaseLock();
  }
}

/** Lets the website ask "was submission X saved?" (JSONP, so CORS is no issue). */
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.action !== 'status') {
    return json_({ result: 'success', message: 'Registration service is running.' });
  }
  const payload = { saved: Boolean(p.id && CacheService.getScriptCache().get(String(p.id).slice(0, 80))) };
  if (/^mcCallback_\d+_\d+$/.test(p.callback || '')) {
    return ContentService.createTextOutput(p.callback + '(' + JSON.stringify(payload) + ')')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return json_(payload);
}

/** Validates on the server (never trust the browser) and builds columns A to M. */
function buildRow_(d) {
  const name = clean_(d.studentName, 100);
  const gender = clean_(d.gender, 30);
  const age = Number(d.age);
  const parent = clean_(d.parentName, 100);
  const phone = clean_(d.phone, 20);
  const email = clean_(d.email, 150);
  const experience = clean_(d.experience, 3);
  const picked = Array.isArray(d.instruments)
    ? INSTRUMENTS.filter(function (i) { return d.instruments.indexOf(i) !== -1; })
    : [];

  if (name.length < 2) throw userError_('Student name is required.');
  if (GENDERS.indexOf(gender) === -1) throw userError_('Please choose a valid gender option.');
  if (!(age >= 3 && age <= 99 && Math.floor(age) === age)) throw userError_('Age must be between 3 and 99.');
  if (parent.length < 2) throw userError_('Parent / guardian name is required.');
  if (phone.replace(/\D/g, '').length < 10) throw userError_('A valid phone number is required.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw userError_('A valid email address is required.');
  if (experience !== 'Yes' && experience !== 'No') throw userError_('Please answer the experience question.');
  if (!picked.length) throw userError_('Select at least one instrument.');
  if (d.consent !== true) throw userError_('Consent is required.');

  let previous = '';
  let duration = '';
  let unit = '';
  if (experience === 'Yes') {
    previous = clean_(d.previousInstrument, 200);
    duration = Number(d.duration);
    unit = clean_(d.durationUnit, 10);
    if (!previous || !(duration > 0 && duration <= 99) || (unit !== 'Months' && unit !== 'Years')) {
      throw userError_('Please complete the previous experience details.');
    }
  }

  return [
    new Date(), text_(name), gender, age, text_(parent), text_(phone), text_(email),
    experience, text_(previous), duration, unit, picked.join(', '), 'New'
  ];
}

/** Opens the sheet, creating the tab and header row if needed. */
function getSheet_() {
  const book = SpreadsheetApp.openById(SHEET_ID);
  const sheet = book.getSheetByName(SHEET_NAME) || book.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length)
      .setFontWeight('bold').setBackground('#ff7a00').setFontColor('#000000');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function clean_(value, max) {
  return String(value === undefined || value === null ? '' : value).trim().slice(0, max);
}

/** A leading apostrophe stores input as plain text: keeps the 0 in phone numbers and blocks formulas. */
function text_(value) {
  return value ? "'" + value : '';
}

function userError_(message) {
  const err = new Error(message);
  err.isUserError = true;
  return err;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
