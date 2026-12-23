// Service layer. Pages call only these functions; every one is a REST call to the
// FastAPI backend, which stores all data in MongoDB.
import { request, tokenStore } from './http';

export { API_BASE_URL } from './http';

/* ----------------------------------------------------------------- Auth */

export async function login(userId, password) {
  const data = await request('/auth/login', { method: 'POST', body: { userId, password } });
  tokenStore.set(data.accessToken);
  return data.user;
}

export async function logout() {
  await request('/auth/logout', { method: 'POST' }).catch(() => {});
  tokenStore.clear();
}

export async function getCurrentUser() {
  if (!tokenStore.get()) return null;
  return request('/auth/me');
}

/** PUT /api/auth/me/preferences */
export async function savePreferences(prefs) {
  return request('/auth/me/preferences', { method: 'PUT', body: prefs });
}

/** PUT /api/auth/me/profile (CEO & MD): edit own profile; asks the current password. */
export async function saveMyProfile(body) {
  return request('/auth/me/profile', { method: 'PUT', body });
}

export async function changePassword(currentPassword, newPassword) {
  return request('/auth/change-password', { method: 'POST', body: { currentPassword, newPassword } });
}

/* ---------------------------------------------- CEO & MD account (email OTP) */

/** GET /api/auth/setup-status -> { managerExists } */
export async function getSetupStatus() {
  return request('/auth/setup-status');
}

/** POST /api/auth/manager/request-otp: emails a 6-digit code. Only while no CEO & MD exists. */
export async function requestManagerOtp(name, email) {
  return request('/auth/manager/request-otp', { method: 'POST', body: { name, email } });
}

/** POST /api/auth/manager/verify: checks the code and creates the CEO & MD account. */
export async function verifyManagerOtp({ email, otp, name, userId, password }) {
  return request('/auth/manager/verify', { method: 'POST', body: { email, otp, name, userId, password } });
}

/** POST /api/auth/forgot-password/request-otp: emails a reset code to the CEO & MD's email on record. -> { email (masked) } */
export async function requestPasswordResetOtp(userId) {
  return request('/auth/forgot-password/request-otp', { method: 'POST', body: { userId } });
}

/** POST /api/auth/forgot-password/reset: checks the code and sets the CEO & MD's new password. */
export async function resetPasswordWithOtp({ userId, otp, newPassword }) {
  return request('/auth/forgot-password/reset', { method: 'POST', body: { userId, otp, newPassword } });
}

/* --------------------------------------------------- Employees (Master › Employees: CEO & MD and Admin) */

export async function getUsers() {
  return request('/users');
}

export async function createUser(user) {
  return request('/users', { method: 'POST', body: user });
}

export async function updateUser(userId, patch) {
  return request(`/users/${encodeURIComponent(userId)}`, { method: 'PUT', body: patch });
}

export async function deleteUser(userId) {
  return request(`/users/${encodeURIComponent(userId)}`, { method: 'DELETE' });
}

/** Roles for the Employee form, from the roles table: [{ key, label }]. */
export async function getRoles() {
  return request('/access/roles');
}

export async function addRole(name, description = '') {
  return request('/access/roles', { method: 'POST', body: { name, description } });
}

export async function deleteRole(role) {
  return request(`/access/roles/${encodeURIComponent(role)}`, { method: 'DELETE' });
}

/** One deleted employee with their saved entries, leave, work and halfyearly records. */
export async function getDeletedUser(userId) {
  return request(`/users/deleted/${encodeURIComponent(userId)}`);
}

/** Deleted employees (moved here by Delete), newest first. */
export async function getDeletedUsers() {
  return request('/users/deleted/list');
}

/** Bring a deleted employee back (active again). */
export async function restoreUser(userId) {
  return request(`/users/deleted/${encodeURIComponent(userId)}/restore`, { method: 'POST' });
}

/** Master › Role Access (CEO & MD): which menus each role may open. */
export async function getRoleAccess() {
  return request('/access');
}

/** PUT /api/access/passwords (CEO & MD): which roles may set passwords. */
export async function saveRolePasswordRights(roles) {
  return request('/access/passwords', { method: 'PUT', body: { roles } });
}

export async function saveRoleAccess(roles) {
  return request('/access', { method: 'PUT', body: { roles } });
}

/** Missing-entry check: who would be made inactive now, its settings and last run. */
export async function getAutoInactive() {
  return request('/users/auto-inactive');
}

/** Run the missing-entry check now (it also runs by itself every day). */
export async function runAutoInactive() {
  return request('/users/auto-inactive/run', { method: 'POST' });
}

export async function getNotifications() {
  return request('/notifications');
}

/* -------------------------------------------------------------- Lookups */


export async function getLookups() {
  return request('/lookups');
}

/** Master › Dropdown Values (CEO & MD / Admin): every list with its values, and the issue contacts. */
export async function getLookupLists() {
  return request('/lookups/lists');
}

/** Save a whole list (added, renamed and removed values). Returns the sorted values. */
export async function saveLookupList(kind, values, renamed = []) {
  return request(`/lookups/lists/${encodeURIComponent(kind)}`, { method: 'PUT', body: { values, renamed } });
}

/** Managing person of Center or a college for issue alerts. Empty fields remove it. Returns all contacts. */
export async function saveIssueContact(contact) {
  return request('/lookups/contacts', { method: 'PUT', body: contact });
}

/** Ctrl + A on College Name / Dept and the other lists: CEO & MD / Admin only. */
export async function addLookupValue(kind, value) {
  return request(`/lookups/${kind}`, { method: 'POST', body: { value } });
}

/** "Add course" on the entry form: CEO & MD / Admin only (faculty use Request new course). Returns { id, name }. */
export async function addCourse(course) {
  return request('/lookups/courses', { method: 'POST', body: course });
}

/** Class tab "Request Batch No": saved, emailed and sent on WhatsApp to CEO & MD / Admin. Returns { id, emailedTo, whatsappTo }. */
export async function requestBatch(body) {
  return request('/batch-requests', { method: 'POST', body });
}

/** Master › Course: pending Batch No requests. */
export async function getBatchRequests(status = 'Pending') {
  return request('/batch-requests', { params: { status } });
}

export async function setBatchRequestStatus(id, status) {
  return request(`/batch-requests/${encodeURIComponent(id)}`, { method: 'PATCH', body: { status } });
}

/** Class tab "Request new course": saved and emailed to every CEO & MD and Admin. Returns { id, emailedTo }. */
export async function requestCourse(body) {
  return request('/course-requests', { method: 'POST', body });
}

/** Master › Courses: requests waiting to be added (status Pending by default). */
export async function getCourseRequests(status = 'Pending') {
  return request('/course-requests', { params: { status } });
}

export async function setCourseRequestStatus(id, status) {
  return request(`/course-requests/${encodeURIComponent(id)}`, { method: 'PATCH', body: { status } });
}

/* ------------------------------------------- Master: courses and chapters */
// CEO & MD and Admin maintain these; the Class tab reads them through getLookups().


/** POST /api/master/courses (new) or PUT /api/master/courses/{id} */
export async function saveCourse(course, isNew, oldId) {
  return isNew ? request('/master/courses', { method: 'POST', body: course }) : request(`/master/courses/${encodeURIComponent(oldId || course.id)}`, { method: 'PUT', body: course });
}

/** DELETE /api/master/courses/{id}: also removes its chapters. */
export async function deleteCourse(id) {
  return request(`/master/courses/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

/** POST /api/master/chapters (new) or PUT /api/master/chapters/{courseId}/{no} */
export async function saveChapter(chapter, originalNo) {
  const isNew = originalNo == null;
  return isNew
    ? request('/master/chapters', { method: 'POST', body: chapter })
    : request(`/master/chapters/${encodeURIComponent(chapter.courseId)}/${originalNo}`, { method: 'PUT', body: chapter });
}

/** Several chapters at once (Add chapter → How many chapters?). Returns { added, skipped: [numbers already used] }. */
export async function addChapters(courseId, chapters) {
  return request('/master/chapters/bulk', { method: 'POST', body: { courseId, chapters } });
}

export async function deleteChapter(courseId, no) {
  return request(`/master/chapters/${encodeURIComponent(courseId)}/${no}`, { method: 'DELETE' });
}

/* --------------------------------------------------------------- Masters */
// Master › Registration, Batch, Attendence, Product, Old Registrations, Vendor, Assest.
// Each is its own collection (master_<key>) described in src/config/masters.json.
// Admin and CEO & MD maintain them.



/** GET /api/masters/{key} */
export async function getMasterRecords(key) {
  return request(`/masters/${key}`);
}

/** POST /api/masters/{key} (new) or PUT /api/masters/{key}/{id} */
export async function saveMasterRecord(key, record) {
  return record.id ? request(`/masters/${key}/${record.id}`, { method: 'PUT', body: record }) : request(`/masters/${key}`, { method: 'POST', body: record });
}

/** DELETE /api/masters/{key}/{id} */
export async function deleteMasterRecord(key, id) {
  return request(`/masters/${key}/${id}`, { method: 'DELETE' });
}

/** POST /api/masters/{key}/delete-many: deletes the ticked records, returns { deleted } */
export async function deleteMasterRecords(key, ids) {
  return request(`/masters/${key}/delete-many`, { method: 'POST', body: { ids } });
}

/* ------------------------------------------------------------ HR_Report */
// HR Policy.

export const HR_ROLES = ['HR', 'MIS', 'MANAGER', 'ADMIN']; // v60: MIS has the HR pages (except Halfyearly Program Report)
export const HALFYEARLY_ROLES = ['HR', 'MANAGER', 'ADMIN'];

/** GET /api/hr/policy */
export async function getHrPolicy() {
  return request('/hr/policy');
}

/** PUT /api/hr/policy (HR, CEO & MD, Admin) */
export async function saveHrPolicy(content) {
  return request('/hr/policy', { method: 'PUT', body: { content } });
}


/* ------------------------------------------------------- Daily activity */



/**
 * GET /api/daily-entries
 * filters: q, facultyCode, activityType, facultyIn, dateFrom, dateTo,
 *          sortBy, sortDir, page, pageSize
 */
export async function getDailyEntries(filters = {}) {
  return request('/daily-entries', { params: filters });
}

export async function getDailyEntry(id) {
  return request(`/daily-entries/${id}`);
}



/** POST /api/daily-entries */
export async function createDailyEntry(payload) {
  return request('/daily-entries', { method: 'POST', body: payload });
}

/** PUT /api/daily-entries/{id} */
export async function updateDailyEntry(id, payload) {
  return request(`/daily-entries/${id}`, { method: 'PUT', body: payload });
}

/** DELETE /api/daily-entries/{id} */
export async function deleteDailyEntry(id) {
  return request(`/daily-entries/${id}`, { method: 'DELETE' });
}

/* ------------------------------------------------------------ Dashboard */



export async function getDashboardSummary(facultyCode, month) {
  return request('/dashboard', { params: { facultyCode, month } });
}

export const getPendingEntries = (date) => request('/reports/pending-entries', { params: { date } });
export const sendPendingReminder = (code, date) => request('/reports/pending-entries/send', { method: 'POST', body: { code, date } });
export const getChampion = () => request('/reports/champion');
export const getChampionTemplate = () => request('/reports/champion/template');
export const saveChampionTemplate = (text) => request('/reports/champion/template', { method: 'PUT', body: { text } });

/* -------------------------------------------------------------- Reports */


/* ------------------------------------------------------------ Biometric */
// Master › Biometric / Admin › Data Upload: device file upload (with its month), and links for unmatched device users.

export async function getBiometricSettings() {
  return request('/biometric/settings');
}

/** Saves the device export file chosen in the browser (.xlsx, .xls or .csv) for `month` ('YYYY-MM', chosen by the Admin). */
export async function uploadBiometric(file, month) {
  return request('/biometric/upload', { method: 'POST', body: file, params: { name: file.name, month } });
}

/** Months uploaded, newest first, with the No of records and No of holidays from the file. */
export async function getBiometricMonths() {
  return request('/biometric/months');
}

/** Removes a device user from "not matched" (not an employee); not listed again on later uploads. */
export async function dismissBiometricUser(deviceKey) {
  return request('/biometric/dismiss', { method: 'POST', body: { deviceKey } });
}

/** Links a device user id / name to an employee code (empty code removes the link) and moves their days. */
export async function saveBiometricMap(deviceKey, code) {
  return request('/biometric/map', { method: 'PUT', body: { deviceKey, code: code || null } });
}

export async function getBiometricRecords(month, code) {
  return request('/biometric/records', { params: { month, code } });
}

/* --------------------------------------------------------- Batch import */
// Master › Batch Import / Admin › Data Upload: the BatchMaster Excel file.

export async function getBatchImportSettings() {
  return request('/batch-import/settings');
}

/** Saves the BatchMaster file chosen in the browser (.xlsx, .xls or .csv): read and stored in the database. */
/** Course import (Master › Course): read the Excel / CSV file and list its courses; nothing is saved. */
export async function previewCourseImport(file) {
  return request('/course-import/preview', { method: 'POST', body: file, params: { name: file.name } });
}

/** Add the courses picked from the import (new courses and their missing chapters). */
export async function addImportedCourses(courses) {
  return request('/course-import/add', { method: 'POST', body: { courses } });
}

export async function uploadBatches(file) {
  return request('/batch-import/upload', { method: 'POST', body: file, params: { name: file.name } });
}

/** Links a faculty short name from the file to an employee code (empty code removes the link) and assigns its batches. */
export async function saveBatchFacultyMap(shortName, code) {
  return request('/batch-import/map', { method: 'PUT', body: { shortName, code: code || null } });
}

/** Removes a faculty short name from "not matched"; not listed again on later uploads. */
export async function dismissBatchShortName(shortName) {
  return request('/batch-import/dismiss', { method: 'POST', body: { shortName } });
}

/** GET /api/reports/monthly?month=YYYY-MM&facultyCode= */
export async function getMonthlyReport({ month, facultyCode, activityType, facultyIn }) {
  return request('/reports/monthly', { params: { month, facultyCode, activityType, facultyIn } });
}

/** GET /api/reports/working-hours?month=YYYY-MM */
export async function getWorkingHoursReport({ month, facultyCode }) {
  return request('/reports/working-hours', { params: { month, facultyCode } });
}

/* -------------------------------------------------- Students mark entry */


/** v78: Students Mark Entry: records by batch or by student name (marks gained out of total marks). */
export async function getStudentMarks(params) {
  return request('/student-marks', { params });
}

export async function saveStudentMarks(body) {
  return request('/student-marks', { method: 'POST', body });
}

export async function deleteStudentMark(id) {
  return request(`/student-marks/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

/** v63: HR Policy PDF, sent and read in 2 MB parts (Vercel takes about 4.5 MB per request). */
export async function uploadPolicyPdf(file, onPart) {
  const { fileId, chunkSize, parts } = await request('/hr/policy/pdf', { method: 'POST', body: { name: file.name, size: file.size } });
  for (let n = 0; n < parts; n += 1) {
    await request(`/hr/policy/pdf/${fileId}/${n}`, { method: 'PUT', body: file.slice(n * chunkSize, (n + 1) * chunkSize) });
    onPart?.(n + 1, parts);
  }
  return request(`/hr/policy/pdf/${fileId}/finish`, { method: 'POST' });
}
export async function downloadPolicyPdf(pdf, onPart) {
  const out = new Uint8Array(pdf.size);
  let at = 0;
  for (let n = 0; n < pdf.parts; n += 1) {
    const { data } = await request(`/hr/policy/pdf/${pdf.fileId}/${n}`);
    const bin = atob(data);
    for (let i = 0; i < bin.length; i += 1) out[at + i] = bin.charCodeAt(i);
    at += bin.length;
    onPart?.(n + 1);
  }
  return out.buffer;
}
export async function removePolicyPdf() {
  return request('/hr/policy/pdf', { method: 'DELETE' });
}

/** v87: Incentive Info files (any format), in 2 MB parts like the policy PDF. */
export const listIncentiveInfo = () => request('/incentives/info');
export async function uploadIncentiveInfo(file, onPart) {
  const { fileId, chunkSize, parts } = await request('/incentives/info', { method: 'POST', body: { name: file.name, size: file.size } });
  for (let n = 0; n < parts; n += 1) {
    await request(`/incentives/info/${fileId}/${n}`, { method: 'PUT', body: file.slice(n * chunkSize, (n + 1) * chunkSize) });
    onPart?.(n + 1, parts);
  }
  return request(`/incentives/info/${fileId}/finish`, { method: 'POST' });
}
export async function downloadIncentiveInfo(f) {
  const out = new Uint8Array(f.size);
  let at = 0;
  for (let n = 0; n < f.parts; n += 1) {
    const { data } = await request(`/incentives/info/${f.fileId}/${n}`);
    const bin = atob(data);
    for (let i = 0; i < bin.length; i += 1) out[at + i] = bin.charCodeAt(i);
    at += bin.length;
  }
  return new Blob([out], { type: f.mime || 'application/octet-stream' });
}
export const deleteIncentiveInfo = (fileId) => request(`/incentives/info/${fileId}`, { method: 'DELETE' });

/** v62: MIS › Incentive › Incentive Amount. */
export async function getIncentives(month) {
  return request('/incentives', { params: { month } });
}
export async function saveIncentive(id, body) {
  return id ? request(`/incentives/${encodeURIComponent(id)}`, { method: 'PUT', body }) : request('/incentives', { method: 'POST', body });
}
export async function deleteIncentive(id) {
  return request(`/incentives/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
export async function getIncentiveSettings() {
  return request('/incentives/settings');
}
export async function saveIncentiveSettings(body) {
  return request('/incentives/settings', { method: 'PUT', body });
}

/** v66: incentive claims, referred students and counter resets. */
export async function getMyBatches(facultyCode) {
  return request('/dashboard/batches', { params: { facultyCode } });
}
export async function setBatchStudents(id, students) {
  return request(`/dashboard/batches/${encodeURIComponent(id)}/students`, { method: 'PUT', body: { students } });
}
export async function getIncentiveLedger(code) {
  return request('/incentives/ledger', { params: { code } });
}
export async function claimIncentive(amount) {
  return request('/incentives/claims', { method: 'POST', body: { amount } });
}
export async function getClaims(status) {
  return request('/incentives/claims', { params: { status } });
}
export async function decideClaim(id, action) {
  return request(`/incentives/claims/${encodeURIComponent(id)}/${action}`, { method: 'POST' });
}
export async function getReferrals(params = {}) {
  return request('/incentives/referrals', { params });
}
export async function addReferral(body) {
  return request('/incentives/referrals', { method: 'POST', body });
}
export async function verifyReferral(id, verified = true) {
  return request(`/incentives/referrals/${encodeURIComponent(id)}/verify`, { method: 'PUT', params: { verified } });
}
export async function deleteReferral(id) {
  return request(`/incentives/referrals/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
export async function resetCounters(code, keys) {
  return request('/incentives/reset', { method: 'POST', body: { code, keys } });
}

/** v60: Declare dropdown of the daily entry (Leave / Week off; '' removes it). */
export async function getDeclarations(month, facultyCode) {
  return request('/daily-entries/declarations', { params: { month, facultyCode } });
}
export async function declareDay(body) {
  return request('/daily-entries/declarations', { method: 'PUT', body });
}

/** GET /api/hr/halfyearly?employeeCode= : Halfyearly Program Report rows (employees see only their own). */
export async function getHalfyearly({ employeeCode } = {}) {
  return request('/hr/halfyearly', { params: { employeeCode } });
}

/** POST /api/hr/halfyearly (HR, CEO & MD, Admin): assign a target certification and its months. */
export async function assignHalfyearly(body) {
  return request('/hr/halfyearly', { method: 'POST', body });
}

/** PUT /api/hr/halfyearly/{id} (HR, CEO & MD, Admin): change the assignment. */
export async function updateHalfyearly(id, body) {
  return request(`/hr/halfyearly/${encodeURIComponent(id)}`, { method: 'PUT', body });
}

/** PUT /api/hr/halfyearly/{id}/status: achieved, completion date, certification code, delivery ready. */
export async function updateHalfyearlyStatus(id, body) {
  return request(`/hr/halfyearly/${encodeURIComponent(id)}/status`, { method: 'PUT', body });
}

/** GET /api/hr/halfyearly/followup: HR mail id, both email templates, and who is waiting for each email. */
export async function getCertFollowup() {
  return request('/hr/halfyearly/followup');
}

/** PUT /api/hr/halfyearly/followup/templates/{kind} (HR): edit the 'deferred' or 'completed' email. */
export async function saveCertTemplate(kind, subject, body) {
  return request(`/hr/halfyearly/followup/templates/${kind}`, { method: 'PUT', body: { subject, body } });
}

/** POST /api/hr/halfyearly/followup/send/{kind} (HR): send the email to everyone waiting for it (only when clicked). */
export async function sendCertMails(kind, ids = []) {
  return request(`/hr/halfyearly/followup/send/${kind}`, { method: 'POST', body: { ids } });
}

/** DELETE /api/hr/halfyearly/{id} (HR, Admin, CEO & MD) */
/** v60: HR's own Performance mail template and send (HR and CEO & MD). */
export async function getPerformanceTemplate() {
  return request('/hr/halfyearly/performance/template');
}
export async function savePerformanceTemplate(subject, body) {
  return request('/hr/halfyearly/performance/template', { method: 'PUT', body: { subject, body } });
}
export async function getPerformanceRecipients(rowId) {
  return request(`/hr/halfyearly/performance/recipients/${encodeURIComponent(rowId)}`);
}
export async function sendPerformanceMail(body) {
  return request('/hr/halfyearly/performance/send', { method: 'POST', body });
}

/** v112: the signed-in HR's own mail sign-in; HR mails to faculty go out only from this mailbox. */
export async function getHrMailAccount() {
  return request('/hr/halfyearly/hr-mail/sign-in');
}
export async function saveHrMailAccount(body) {
  return request('/hr/halfyearly/hr-mail/sign-in', { method: 'PUT', body });
}
export async function testHrMailAccount() {
  return request('/hr/halfyearly/hr-mail/test', { method: 'POST' });
}
export async function removeHrMailAccount() {
  return request('/hr/halfyearly/hr-mail/sign-in', { method: 'DELETE' });
}

export async function deleteHalfyearly(id) {
  return request(`/hr/halfyearly/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

/** PUT /api/users/{userId}/admin-access (CEO & MD only): give (true) or remove (false) an Admin's access. */
export async function setAdminAccess(userId, enabled) {
  return request(`/users/${encodeURIComponent(userId)}/admin-access`, { method: 'PUT', body: { enabled } });
}

/* ----------------------------------------------------------- Attendance */
// Attendance › Staff (HR, Admin, CEO & MD): the monthly attendance sheet and the time sheet from the entries.

/** GET /api/attendance/staff?month=YYYY-MM: employees, the codes and the saved marks {code: {day: mark}}. */
export async function getStaffAttendance(month) {
  return request('/attendance/staff', { params: { month } });
}

/** PUT /api/attendance/staff/{month}: [{code, day, mark}] (empty mark clears the day). */
export async function saveStaffAttendance(month, marks) {
  return request(`/attendance/staff/${month}`, { method: 'PUT', body: { marks } });
}

/** GET /api/attendance/timesheet?month=YYYY-MM: first start / last end of the daily entries per employee per day. */
export async function getTimeSheet(month) {
  return request('/attendance/timesheet', { params: { month } });
}

/** POST /api/attendance/holidays: the date becomes H for every employee. 409 (with names) when some
 * employees have daily entries that day, unless `force`. */
export async function addHoliday(date, name, force = false) {
  return request('/attendance/holidays', { method: 'POST', body: { date, name, force } });
}

/** DELETE /api/attendance/holidays/{date} (HR, Admin, CEO & MD): revoke the holiday. */
export async function removeHoliday(date) {
  return request(`/attendance/holidays/${date}`, { method: 'DELETE' });
}

/** v60 External Faculty: bank details (HR / Admin / CEO & MD), external certifications and the quarter report. */
export async function getExternalBank(id) {
  return request(`/external/bank/${encodeURIComponent(id)}`);
}
export async function saveExternalBank(id, body) {
  return request(`/external/bank/${encodeURIComponent(id)}`, { method: 'PUT', body });
}
export async function getExternalCerts(facultyId) {
  return request('/external/certifications', { params: { facultyId: facultyId || undefined } });
}
export async function saveExternalCert(body) {
  const { id, ...rest } = body;
  return id ? request(`/external/certifications/${encodeURIComponent(id)}`, { method: 'PUT', body: rest }) : request('/external/certifications', { method: 'POST', body: rest });
}
export async function deleteExternalCert(id) {
  return request(`/external/certifications/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
export async function getExternalQuarterReport({ year, quarters = [], facultyId, scope = 'batches' }) {
  return request('/external/report', { params: { year, quarters: quarters.join(',') || undefined, facultyId: facultyId || undefined, scope } });
}

/** GET /api/masters/externalFaculty/report?month=YYYY-MM&status=: external faculty batches running in the month. */
export async function getExternalFacultyReport(month, status) {
  return request('/masters/externalFaculty/report', { params: { month, status: status || undefined } });
}

/* ---------- v59: external faculty birthdays / anniversaries ---------- */

/** GET /api/celebrations/reminders (HR, Admin, CEO & MD): pop-up list, not dismissed or snoozed. */
export async function getCelebrationReminders() {
  return request('/celebrations/reminders');
}

/** POST /api/celebrations/reminders/{snooze|dismiss} */
export async function actOnCelebration(action, key) {
  return request(`/celebrations/reminders/${action}`, { method: 'POST', body: { key } });
}

/** GET /api/celebrations/today: birthdays and anniversaries that are today. */
export async function getCelebrationsToday() {
  return request('/celebrations/today');
}

/** POST /api/celebrations/send: the birthday / anniversary WhatsApp wishes (only on the day). */
export async function sendCelebrationWishes(kind, facultyId) {
  return request('/celebrations/send', { method: 'POST', body: { kind, facultyId } });
}

/** GET /api/attendance/holidays/year?year=: Admin › Yearly Holidays list. */
export async function getYearHolidays(year) {
  return request('/attendance/holidays/year', { params: { year } });
}

/** POST /api/attendance/holidays/import: Excel / CSV with Date (DD/MM/YYYY) and Festival name. */
export async function importHolidays(file) {
  return request('/attendance/holidays/import', { method: 'POST', body: file, params: { name: file.name } });
}

/** PUT /api/users/{userId}/login (CEO & MD): the employee's User ID and password. */
export async function setUserLogin(userId, body) {
  return request(`/users/${encodeURIComponent(userId)}/login`, { method: 'PUT', body });
}

/** GET /api/users/inactive/list: employees who cannot sign in now. */
export async function getInactiveUsers() {
  return request('/users/inactive/list');
}

/** GET /api/users/relieved/list (v95): relieved employees. */
export async function getRelievedUsers() {
  return request('/users/relieved/list');
}

/** PUT /api/users/auto-inactive/roles (CEO & MD): roles the missing-entry check makes inactive. */
export async function setAutoInactiveRoles(roles) {
  return request('/users/auto-inactive/roles', { method: 'PUT', body: { roles } });
}

/* ---------- v93: ended-batch pop-up for the MIS role ---------- */

/** GET /api/biometric/entry-gaps: dates where the biometric hours exceed the entered hours by 1 hour or more (own login). */
export async function getEntryGaps() {
  return request('/biometric/entry-gaps');
}

/** GET /api/batch-alerts (MIS): batches that ended and are not closed yet. */
export async function getBatchAlerts() {
  return request('/batch-alerts');
}

/** POST /api/batch-alerts/close: close the pop-up for these batches (this MIS user only). */
export async function closeBatchAlerts(ids) {
  return request('/batch-alerts/close', { method: 'POST', body: { ids } });
}
