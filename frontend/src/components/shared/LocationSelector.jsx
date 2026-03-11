import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import {
  getDisplayName,
  getDistricts,
  getDivisions,
  getPostOffices,
} from '../../data/bdLocations';

const inputClassName =
  'w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none transition focus:border-blood-500 focus:ring-2 focus:ring-blood-100';

export default function LocationSelector({ value, onChange, label }) {
  const { t, i18n } = useTranslation();
  const isBangla = i18n.resolvedLanguage?.startsWith('bn');

  const divisions = useMemo(() => getDivisions(), []);
  const districts = useMemo(() => getDistricts(value.division), [value.division]);
  const postOffices = useMemo(
    () => getPostOffices(value.division, value.district),
    [value.division, value.district]
  );

  const update = (field, fieldValue) => {
    if (field === 'division') {
      onChange({ ...value, division: fieldValue, district: '', postOffice: '' });
      return;
    }
    if (field === 'district') {
      onChange({ ...value, district: fieldValue, postOffice: '' });
      return;
    }
    onChange({ ...value, [field]: fieldValue });
  };

  return (
    <div className="space-y-3">
      <label className="mb-1 block text-sm font-medium text-slate-700">{label}</label>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <select
          required
          value={value.division}
          onChange={(event) => update('division', event.target.value)}
          className={inputClassName}
        >
          <option value="">{t('location.selectDivision')}</option>
          {divisions.map((division) => (
            <option key={division.id} value={division.id}>
              {getDisplayName(division, isBangla)}
            </option>
          ))}
        </select>

        <select
          required
          value={value.district}
          onChange={(event) => update('district', event.target.value)}
          className={inputClassName}
          disabled={!value.division}
        >
          <option value="">{t('location.selectDistrict')}</option>
          {districts.map((district) => (
            <option key={district.id} value={district.id}>
              {getDisplayName(district, isBangla)}
            </option>
          ))}
        </select>

        <select
          required
          value={value.postOffice}
          onChange={(event) => update('postOffice', event.target.value)}
          className={inputClassName}
          disabled={!value.district}
        >
          <option value="">{t('location.selectThana')}</option>
          {postOffices.map((postOffice) => (
            <option key={postOffice.id} value={postOffice.id}>
              {getDisplayName(postOffice, isBangla)}
            </option>
          ))}
        </select>

        <input
          type="text"
          required
          value={value.area}
          onChange={(event) => update('area', event.target.value)}
          placeholder={t('location.areaPlaceholder')}
          className={inputClassName}
        />
      </div>
    </div>
  );
}
