// Activity tabs, in the same order as the legacy "Faculty Daily Activity Entry" screen.
export const ACTIVITY_TYPES = [
  { key: 'class', label: 'Class' },
  { key: 'seminar', label: 'Seminar / Work Shop' },
  { key: 'marketing', label: 'Marketing Support' },
  { key: 'learning', label: 'Course Preparation' },
  { key: 'selfLearning', label: 'Self Learning / Knowledge Sharing' },
  { key: 'facultyDevelopment', label: 'Faculty Development' },
  { key: 'travelling', label: 'Travelling Time' },
  { key: 'others', label: 'Others' },
  { key: 'complaint', label: 'Raise Complaint' }, // v108
];

// Software, System Fault and DataBase Creation/Download are no longer separate tabs (DataBase is now a
// Marketing Support type); the labels stay so old entries still show.
export const RETIRED_ACTIVITY_LABEL = { software: 'Software', systemFault: 'System Fault', database: 'DataBase Creation/Download' };
export const ACTIVITY_LABEL = { ...Object.fromEntries(ACTIVITY_TYPES.map((a) => [a.key, a.label])), ...RETIRED_ACTIVITY_LABEL };

export const FACULTY_IN = {
  CENTER: 'Center',
  OUTSTATION: 'Outstation',
  CORPORATE: 'Corporate',
  WFH: 'WFH',
};

/** Stored value stays 'Outstation' (old entries keep working); people see "College" (v60, was College / OD). */
export const FACULTY_IN_LABEL = { Center: 'Center', Outstation: 'College', Corporate: 'Corporate', WFH: 'Work from home' };
export const facultyInLabel = (v) => FACULTY_IN_LABEL[v] || v;
export const FACULTY_IN_OPTIONS = Object.entries(FACULTY_IN_LABEL).map(([value, label]) => ({ value, label }));


export const FAULT_STATUS = ['Open', 'In Progress', 'Resolved'];

// Activities that do not count toward activity performance. The legacy screen notes that
// "Others" (including Lunch Break and Tea Break) is not a part of activity performance.
export const NON_PERFORMANCE_TYPES = ['others', 'complaint'];

export const PAGE_SIZE_OPTIONS = [10, 25, 50];

/** Time From of the first entry of a day. */
export const DAY_START = '09:00';
