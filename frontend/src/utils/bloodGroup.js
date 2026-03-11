const bloodGroupPalette = {
  'A+': 'bg-rose-100 text-rose-800 border-rose-200',
  'A-': 'bg-pink-100 text-pink-800 border-pink-200',
  'B+': 'bg-orange-100 text-orange-800 border-orange-200',
  'B-': 'bg-amber-100 text-amber-800 border-amber-200',
  'AB+': 'bg-violet-100 text-violet-800 border-violet-200',
  'AB-': 'bg-indigo-100 text-indigo-800 border-indigo-200',
  'O+': 'bg-red-100 text-red-800 border-red-200',
  'O-': 'bg-emerald-100 text-emerald-800 border-emerald-200',
};

export const BLOOD_GROUPS = Object.keys(bloodGroupPalette);

export function getBloodGroupClass(group) {
  return bloodGroupPalette[group] || 'bg-slate-100 text-slate-700 border-slate-200';
}
