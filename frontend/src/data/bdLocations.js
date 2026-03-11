import rawLocationData from './bdLocationsRaw.json';
import banglaOverrides from './bdLocationsBnOverrides.js';

const DIVISION_BN = {
  Dhaka: 'ঢাকা',
  Chittagong: 'চট্টগ্রাম',
  Rajshahi: 'রাজশাহী',
  Khulna: 'খুলনা',
  Barisal: 'বরিশাল',
  Sylhet: 'সিলেট',
  Rangpur: 'রংপুর',
  Mymensingh: 'ময়মনসিংহ',
};

const DISTRICT_BN = {
  Dhaka: 'ঢাকা',
  Faridpur: 'ফরিদপুর',
  Gazipur: 'গাজীপুর',
  Gopalganj: 'গোপালগঞ্জ',
  Kishoreganj: 'কিশোরগঞ্জ',
  Madaripur: 'মাদারীপুর',
  Manikganj: 'মানিকগঞ্জ',
  Munshiganj: 'মুন্সীগঞ্জ',
  Narayanganj: 'নারায়ণগঞ্জ',
  Narsingdi: 'নরসিংদী',
  Rajbari: 'রাজবাড়ী',
  Shariatpur: 'শরীয়তপুর',
  Tangail: 'টাঙ্গাইল',
  Bandarban: 'বান্দরবান',
  Brahmanbaria: 'ব্রাহ্মণবাড়িয়া',
  Chandpur: 'চাঁদপুর',
  Chittagong: 'চট্টগ্রাম',
  Comilla: 'কুমিল্লা',
  "Cox's Bazar": 'কক্সবাজার',
  Feni: 'ফেনী',
  Khagrachari: 'খাগড়াছড়ি',
  Lakshmipur: 'লক্ষ্মীপুর',
  Noakhali: 'নোয়াখালী',
  Rangamati: 'রাঙ্গামাটি',
  Bogra: 'বগুড়া',
  Joypurhat: 'জয়পুরহাট',
  Naogaon: 'নওগাঁ',
  Natore: 'নাটোর',
  Nawabganj: 'চাঁপাইনবাবগঞ্জ',
  Pabna: 'পাবনা',
  Rajshahi: 'রাজশাহী',
  Sirajganj: 'সিরাজগঞ্জ',
  Bagerhat: 'বাগেরহাট',
  Chuadanga: 'চুয়াডাঙ্গা',
  Jessore: 'যশোর',
  Jhenaidah: 'ঝিনাইদহ',
  Khulna: 'খুলনা',
  Kushtia: 'কুষ্টিয়া',
  Magura: 'মাগুরা',
  Meherpur: 'মেহেরপুর',
  Narail: 'নড়াইল',
  Satkhira: 'সাতক্ষীরা',
  Barguna: 'বরগুনা',
  Barisal: 'বরিশাল',
  Bhola: 'ভোলা',
  Jhalokati: 'ঝালকাঠি',
  Patuakhali: 'পটুয়াখালী',
  Pirojpur: 'পিরোজপুর',
  Habiganj: 'হবিগঞ্জ',
  Moulvibazar: 'মৌলভীবাজার',
  Sunamganj: 'সুনামগঞ্জ',
  Sylhet: 'সিলেট',
  Dinajpur: 'দিনাজপুর',
  Gaibandha: 'গাইবান্ধা',
  Kurigram: 'কুড়িগ্রাম',
  Lalmonirhat: 'লালমনিরহাট',
  Nilphamari: 'নীলফামারী',
  Panchagarh: 'পঞ্চগড়',
  Rangpur: 'রংপুর',
  Thakurgaon: 'ঠাকুরগাঁও',
  Jamalpur: 'জামালপুর',
  Mymensingh: 'ময়মনসিংহ',
  Netrokona: 'নেত্রকোণা',
  Sherpur: 'শেরপুর',
};

const DIVISION_EN_FROM_BN = Object.fromEntries(
  Object.entries(DIVISION_BN).map(([en, bn]) => [bn, en])
);
const DISTRICT_EN_FROM_BN = Object.fromEntries(
  Object.entries(DISTRICT_BN).map(([en, bn]) => [bn, en])
);

const compactSpace = (value) => String(value || '').trim().replace(/\s+/g, ' ');
const normalizeMatch = (value) => compactSpace(value).toLowerCase();

const toTitleCase = (value) =>
  compactSpace(value)
    .split(' ')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');

const normalizeEnglishName = (value) => {
  const title = toTitleCase(value);
  const aliases = {
    Nawabganj: 'Nawabganj',
    Comilla: 'Comilla',
    Bogra: 'Bogra',
    Jessore: 'Jessore',
    Jhalokati: 'Jhalokati',
  };
  return aliases[title] || title;
};

const cleanBanglaDivision = (value) => compactSpace(value).replace(/ বিভাগ$/u, '');
const cleanBanglaDistrict = (value) => compactSpace(value).replace(/ জেলা$/u, '');
const cleanBanglaUpazila = (value) => compactSpace(value).replace(/ উপজেলা$/u, '');

const hashString = (value) => {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash.toString(36);
};

const scopedId = (prefix, ...parts) => `${prefix}-${hashString(parts.join('|'))}`;

const uniqueStrings = (items) => {
  const seen = new Set();
  return items.filter((item) => {
    const key = normalizeMatch(item);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const buildBaseTree = () =>
  Object.entries(rawLocationData).map(([divisionName, districtMap]) => {
    const divisionEn = normalizeEnglishName(divisionName);
    const division = {
      id: scopedId('div', divisionEn),
      en: divisionEn,
      bn: DIVISION_BN[divisionEn] || divisionEn,
      districts: [],
    };

    division.districts = Object.entries(districtMap).map(([districtName, thanaSource]) => {
      const districtEn = normalizeEnglishName(districtName);
      const thanaList = Array.isArray(thanaSource) ? thanaSource : Object.keys(thanaSource || {});

      return {
        id: scopedId('dist', divisionEn, districtEn),
        en: districtEn,
        bn: DISTRICT_BN[districtEn] || districtEn,
        thanas: uniqueStrings(thanaList.map((name) => normalizeEnglishName(name))).map((thanaEn) => ({
          id: scopedId('thana', divisionEn, districtEn, thanaEn),
          en: thanaEn,
          bn: thanaEn,
        })),
      };
    });

    return division;
  });

const findDivisionByBangla = (tree, divisionBn) =>
  tree.find((division) => normalizeMatch(division.bn) === normalizeMatch(divisionBn));

const findDistrictByBangla = (division, districtBn) =>
  division.districts.find((district) => normalizeMatch(district.bn) === normalizeMatch(districtBn));

const mergeBanglaOverrides = (baseTree) => {
  Object.entries(banglaOverrides || {}).forEach(([divisionKey, districtMap]) => {
    const divisionBn = cleanBanglaDivision(divisionKey);
    const divisionEn = DIVISION_EN_FROM_BN[divisionBn] || divisionBn;

    let division =
      baseTree.find((item) => normalizeMatch(item.en) === normalizeMatch(divisionEn)) ||
      findDivisionByBangla(baseTree, divisionBn);

    if (!division) {
      division = {
        id: scopedId('div', divisionEn, divisionBn),
        en: divisionEn,
        bn: divisionBn,
        districts: [],
      };
      baseTree.push(division);
    } else {
      division.bn = divisionBn || division.bn;
      division.en = divisionEn || division.en;
    }

    Object.entries(districtMap || {}).forEach(([districtKey, upazilas]) => {
      const districtBn = cleanBanglaDistrict(districtKey);
      const districtEn = DISTRICT_EN_FROM_BN[districtBn] || districtBn;
      const cleanUpazilas = uniqueStrings((upazilas || []).map((name) => cleanBanglaUpazila(name)));

      let district =
        division.districts.find((item) => normalizeMatch(item.en) === normalizeMatch(districtEn)) ||
        findDistrictByBangla(division, districtBn);

      if (!district) {
        district = {
          id: scopedId('dist', division.id, districtEn, districtBn),
          en: districtEn,
          bn: districtBn,
          thanas: [],
        };
        division.districts.push(district);
      } else {
        district.bn = districtBn || district.bn;
        district.en = districtEn || district.en;
      }

      district.thanas = cleanUpazilas.map((upazilaBn) => {
        const existing = district.thanas.find(
          (thana) =>
            normalizeMatch(thana.bn) === normalizeMatch(upazilaBn) ||
            normalizeMatch(thana.en) === normalizeMatch(upazilaBn)
        );

        return {
          id: existing?.id || scopedId('thana', division.id, district.id, upazilaBn),
          en: existing?.en || upazilaBn,
          bn: upazilaBn,
        };
      });
    });
  });

  return baseTree;
};

const LOCATION_TREE = mergeBanglaOverrides(buildBaseTree());

const findDivision = (divisionId) => LOCATION_TREE.find((division) => division.id === divisionId);
const findDistrict = (divisionId, districtId) =>
  findDivision(divisionId)?.districts?.find((district) => district.id === districtId);

export const getDivisions = () => LOCATION_TREE;
export const getDistricts = (divisionId) => findDivision(divisionId)?.districts || [];
export const getPostOffices = (divisionId, districtId) => findDistrict(divisionId, districtId)?.thanas || [];

export const getDisplayName = (item, isBangla) => {
  if (!item) return '';
  return isBangla ? item.bn || item.en : item.en || item.bn;
};

export const buildLocationText = (location, isBangla = false) => {
  const division = findDivision(location.division);
  const district = findDistrict(location.division, location.district);
  const postOffice = getPostOffices(location.division, location.district).find(
    (item) => item.id === location.postOffice
  );

  return [
    getDisplayName(division, isBangla),
    getDisplayName(district, isBangla),
    getDisplayName(postOffice, isBangla),
    location.area?.trim() || '',
  ]
    .filter(Boolean)
    .join(', ');
};

export const isLocationComplete = (location) =>
  Boolean(location.division && location.district && location.postOffice && location.area?.trim());
