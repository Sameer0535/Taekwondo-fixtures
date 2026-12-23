// Official Tournament Structure & Weight Categories
// Enforces separate Regular and Freshers divisions across all official events:
// Kyorugi, Poomsae, Speed Kicking, Breaking, Virtual Taekwondo, Dasara, and Para K41/K44.

export const EVENT_TYPES = [
  'Kyorugi',
  'Poomsae',
  'Speed Kicking',
  'Breaking',
  'Virtual Taekwondo',
  'Dasara',
  'Para K41/K44'
];

export const CATEGORY_TIERS = ['Regular', 'Freshers'];

// Official Weight Categories
export const WEIGHT_CATEGORIES = {
  'Children': {
    Male: [
      { value: 'Under 16kg', label: 'Under 16kg' },
      { value: 'Under 18kg', label: 'Under 18kg' },
      { value: 'Under 20kg', label: 'Under 20kg' },
      { value: 'Under 22kg', label: 'Under 22kg' },
      { value: 'Under 24kg', label: 'Under 24kg' },
      { value: 'Under 26kg', label: 'Under 26kg' },
      { value: 'Under 28kg', label: 'Under 28kg' },
      { value: 'Under 32kg', label: 'Under 32kg' },
      { value: 'Under 36kg', label: 'Under 36kg' },
      { value: 'Over 36kg', label: 'Over 36kg' }
    ],
    Female: [
      { value: 'Under 14kg', label: 'Under 14kg' },
      { value: 'Under 16kg', label: 'Under 16kg' },
      { value: 'Under 18kg', label: 'Under 18kg' },
      { value: 'Under 20kg', label: 'Under 20kg' },
      { value: 'Under 22kg', label: 'Under 22kg' },
      { value: 'Under 24kg', label: 'Under 24kg' },
      { value: 'Under 26kg', label: 'Under 26kg' },
      { value: 'Under 28kg', label: 'Under 28kg' },
      { value: 'Under 32kg', label: 'Under 32kg' },
      { value: 'Over 32kg', label: 'Over 32kg' }
    ]
  },
  'Sub-Junior': {
    Male: [
      { value: 'Under 18kg', label: 'Under 18kg' },
      { value: 'Under 21kg', label: 'Under 21kg' },
      { value: 'Under 23kg', label: 'Under 23kg' },
      { value: 'Under 25kg', label: 'Under 25kg' },
      { value: 'Under 27kg', label: 'Under 27kg' },
      { value: 'Under 29kg', label: 'Under 29kg' },
      { value: 'Under 32kg', label: 'Under 32kg' },
      { value: 'Under 35kg', label: 'Under 35kg' },
      { value: 'Under 38kg', label: 'Under 38kg' },
      { value: 'Under 41kg', label: 'Under 41kg' },
      { value: 'Under 44kg', label: 'Under 44kg' },
      { value: 'Under 50kg', label: 'Under 50kg' },
      { value: 'Over 50kg', label: 'Over 50kg' }
    ],
    Female: [
      { value: 'Under 16kg', label: 'Under 16kg' },
      { value: 'Under 18kg', label: 'Under 18kg' },
      { value: 'Under 20kg', label: 'Under 20kg' },
      { value: 'Under 22kg', label: 'Under 22kg' },
      { value: 'Under 24kg', label: 'Under 24kg' },
      { value: 'Under 26kg', label: 'Under 26kg' },
      { value: 'Under 29kg', label: 'Under 29kg' },
      { value: 'Under 32kg', label: 'Under 32kg' },
      { value: 'Under 35kg', label: 'Under 35kg' },
      { value: 'Under 38kg', label: 'Under 38kg' },
      { value: 'Under 41kg', label: 'Under 41kg' },
      { value: 'Under 47kg', label: 'Under 47kg' },
      { value: 'Over 47kg', label: 'Over 47kg' }
    ]
  },
  'Sub Junior': { // Alias
    Male: [
      { value: 'Under 18kg', label: 'Under 18kg' },
      { value: 'Under 21kg', label: 'Under 21kg' },
      { value: 'Under 23kg', label: 'Under 23kg' },
      { value: 'Under 25kg', label: 'Under 25kg' },
      { value: 'Under 27kg', label: 'Under 27kg' },
      { value: 'Under 29kg', label: 'Under 29kg' },
      { value: 'Under 32kg', label: 'Under 32kg' },
      { value: 'Under 35kg', label: 'Under 35kg' },
      { value: 'Under 38kg', label: 'Under 38kg' },
      { value: 'Under 41kg', label: 'Under 41kg' },
      { value: 'Under 44kg', label: 'Under 44kg' },
      { value: 'Under 50kg', label: 'Under 50kg' },
      { value: 'Over 50kg', label: 'Over 50kg' }
    ],
    Female: [
      { value: 'Under 16kg', label: 'Under 16kg' },
      { value: 'Under 18kg', label: 'Under 18kg' },
      { value: 'Under 20kg', label: 'Under 20kg' },
      { value: 'Under 22kg', label: 'Under 22kg' },
      { value: 'Under 24kg', label: 'Under 24kg' },
      { value: 'Under 26kg', label: 'Under 26kg' },
      { value: 'Under 29kg', label: 'Under 29kg' },
      { value: 'Under 32kg', label: 'Under 32kg' },
      { value: 'Under 35kg', label: 'Under 35kg' },
      { value: 'Under 38kg', label: 'Under 38kg' },
      { value: 'Under 41kg', label: 'Under 41kg' },
      { value: 'Under 47kg', label: 'Under 47kg' },
      { value: 'Over 47kg', label: 'Over 47kg' }
    ]
  },
  'Cadet': {
    Male: [
      { value: 'Under 33kg', label: 'Under 33kg' },
      { value: 'Under 37kg', label: 'Under 37kg' },
      { value: 'Under 41kg', label: 'Under 41kg' },
      { value: 'Under 45kg', label: 'Under 45kg' },
      { value: 'Under 49kg', label: 'Under 49kg' },
      { value: 'Under 53kg', label: 'Under 53kg' },
      { value: 'Under 57kg', label: 'Under 57kg' },
      { value: 'Under 61kg', label: 'Under 61kg' },
      { value: 'Under 65kg', label: 'Under 65kg' },
      { value: 'Over 65kg', label: 'Over 65kg' }
    ],
    Female: [
      { value: 'Under 29kg', label: 'Under 29kg' },
      { value: 'Under 33kg', label: 'Under 33kg' },
      { value: 'Under 37kg', label: 'Under 37kg' },
      { value: 'Under 41kg', label: 'Under 41kg' },
      { value: 'Under 44kg', label: 'Under 44kg' },
      { value: 'Under 47kg', label: 'Under 47kg' },
      { value: 'Under 51kg', label: 'Under 51kg' },
      { value: 'Under 55kg', label: 'Under 55kg' },
      { value: 'Under 59kg', label: 'Under 59kg' },
      { value: 'Over 59kg', label: 'Over 59kg' }
    ]
  },
  'Junior': {
    Male: [
      { value: 'Under 45kg', label: 'Under 45kg' },
      { value: 'Under 48kg', label: 'Under 48kg' },
      { value: 'Under 51kg', label: 'Under 51kg' },
      { value: 'Under 55kg', label: 'Under 55kg' },
      { value: 'Under 59kg', label: 'Under 59kg' },
      { value: 'Under 63kg', label: 'Under 63kg' },
      { value: 'Under 68kg', label: 'Under 68kg' },
      { value: 'Under 73kg', label: 'Under 73kg' },
      { value: 'Under 78kg', label: 'Under 78kg' },
      { value: 'Over 78kg', label: 'Over 78kg' }
    ],
    Female: [
      { value: 'Under 42kg', label: 'Under 42kg' },
      { value: 'Under 44kg', label: 'Under 44kg' },
      { value: 'Under 46kg', label: 'Under 46kg' },
      { value: 'Under 49kg', label: 'Under 49kg' },
      { value: 'Under 52kg', label: 'Under 52kg' },
      { value: 'Under 55kg', label: 'Under 55kg' },
      { value: 'Under 59kg', label: 'Under 59kg' },
      { value: 'Under 63kg', label: 'Under 63kg' },
      { value: 'Under 68kg', label: 'Under 68kg' },
      { value: 'Over 68kg', label: 'Over 68kg' }
    ]
  },
  'Over 17': {
    Male: [
      { value: 'Under 54kg', label: 'Under 54kg' },
      { value: 'Under 58kg', label: 'Under 58kg' },
      { value: 'Under 63kg', label: 'Under 63kg' },
      { value: 'Under 68kg', label: 'Under 68kg' },
      { value: 'Under 74kg', label: 'Under 74kg' },
      { value: 'Under 80kg', label: 'Under 80kg' },
      { value: 'Under 87kg', label: 'Under 87kg' },
      { value: 'Over 87kg', label: 'Over 87kg' }
    ],
    Female: [
      { value: 'Under 46kg', label: 'Under 46kg' },
      { value: 'Under 49kg', label: 'Under 49kg' },
      { value: 'Under 53kg', label: 'Under 53kg' },
      { value: 'Under 57kg', label: 'Under 57kg' },
      { value: 'Under 62kg', label: 'Under 62kg' },
      { value: 'Under 67kg', label: 'Under 67kg' },
      { value: 'Under 73kg', label: 'Under 73kg' },
      { value: 'Over 73kg', label: 'Over 73kg' }
    ]
  },
  'Senior': { // Senior alias for Over 17
    Male: [
      { value: 'Under 54kg', label: 'Under 54kg' },
      { value: 'Under 58kg', label: 'Under 58kg' },
      { value: 'Under 63kg', label: 'Under 63kg' },
      { value: 'Under 68kg', label: 'Under 68kg' },
      { value: 'Under 74kg', label: 'Under 74kg' },
      { value: 'Under 80kg', label: 'Under 80kg' },
      { value: 'Under 87kg', label: 'Under 87kg' },
      { value: 'Over 87kg', label: 'Over 87kg' }
    ],
    Female: [
      { value: 'Under 46kg', label: 'Under 46kg' },
      { value: 'Under 49kg', label: 'Under 49kg' },
      { value: 'Under 53kg', label: 'Under 53kg' },
      { value: 'Under 57kg', label: 'Under 57kg' },
      { value: 'Under 62kg', label: 'Under 62kg' },
      { value: 'Under 67kg', label: 'Under 67kg' },
      { value: 'Under 73kg', label: 'Under 73kg' },
      { value: 'Over 73kg', label: 'Over 73kg' }
    ]
  },
  'Dasara': {
    Male: [
      { value: 'Under 45kg', label: 'Under 45kg' },
      { value: 'Under 50kg', label: 'Under 50kg' },
      { value: 'Under 56kg', label: 'Under 56kg' },
      { value: 'Under 62kg', label: 'Under 62kg' },
      { value: 'Under 69kg', label: 'Under 69kg' },
      { value: 'Under 76kg', label: 'Under 76kg' },
      { value: 'Under 82kg', label: 'Under 82kg' },
      { value: 'Above 82kg', label: 'Above 82kg' }
    ],
    Female: [
      { value: 'Under 42kg', label: 'Under 42kg' },
      { value: 'Under 46kg', label: 'Under 46kg' },
      { value: 'Under 50kg', label: 'Under 50kg' },
      { value: 'Under 55kg', label: 'Under 55kg' },
      { value: 'Under 60kg', label: 'Under 60kg' },
      { value: 'Under 65kg', label: 'Under 65kg' },
      { value: 'Under 70kg', label: 'Under 70kg' },
      { value: 'Above 70kg', label: 'Above 70kg' }
    ]
  },
  'Para K41/K44': {
    Male: [
      { value: 'K41/K44 -58 kg', label: 'K41/K44 -58 kg' },
      { value: 'K41/K44 -63 kg', label: 'K41/K44 -63 kg' },
      { value: 'K41/K44 -70 kg', label: 'K41/K44 -70 kg' },
      { value: 'K41/K44 -80 kg', label: 'K41/K44 -80 kg' },
      { value: 'K41/K44 +80 kg', label: 'K41/K44 +80 kg' }
    ],
    Female: [
      { value: 'K41/K44 -47 kg', label: 'K41/K44 -47 kg' },
      { value: 'K41/K44 -52 kg', label: 'K41/K44 -52 kg' },
      { value: 'K41/K44 -57 kg', label: 'K41/K44 -57 kg' },
      { value: 'K41/K44 -65 kg', label: 'K41/K44 -65 kg' },
      { value: 'K41/K44 +65 kg', label: 'K41/K44 +65 kg' }
    ]
  }
};

// Official Poomsae Regular Individual Divisions from regulation chart
// Ready-to-Use JavaScript / JSON Array (for ID Card Generator & EvtMgr)
export const POOMSAE_CATEGORIES = [
  // Individual - Regular
  { code: "PO-IND-REG-JUN1", name: "Recognised Individual (Junior I)", type: "INDIVIDUAL", tier: "REGULAR", ageRange: "Under 12 Yrs (Born 2014+)" },
  { code: "PO-IND-REG-JUN2", name: "Recognised Individual (Junior II)", type: "INDIVIDUAL", tier: "REGULAR", ageRange: "Under 15 Yrs (2011–2013)" },
  { code: "PO-IND-REG-JUN3", name: "Recognised Individual (Junior III)", type: "INDIVIDUAL", tier: "REGULAR", ageRange: "Under 18 Yrs (2008–2010)" },
  { code: "PO-IND-REG-SEN1", name: "Recognised Individual (Senior I)", type: "INDIVIDUAL", tier: "REGULAR", ageRange: "Under 29 Yrs (1997–2007)" },
  { code: "PO-IND-REG-SEN2", name: "Recognised Individual (Senior II)", type: "INDIVIDUAL", tier: "REGULAR", ageRange: "Under 39 Yrs (1987–1996)" },
  { code: "PO-IND-REG-SEN3", name: "Recognised Individual (Senior III)", type: "INDIVIDUAL", tier: "REGULAR", ageRange: "Under 49 Yrs (1977–1986)" },
  { code: "PO-IND-REG-SEN4", name: "Recognised Individual (Senior IV)", type: "INDIVIDUAL", tier: "REGULAR", ageRange: "Under 59 Yrs (1967–1976)" },
  { code: "PO-IND-REG-MAS1", name: "Recognised Individual (Master I)", type: "INDIVIDUAL", tier: "REGULAR", ageRange: "Under 69 Yrs (1957–1966)" },
  { code: "PO-IND-REG-MAS2", name: "Recognised Individual (Master II)", type: "INDIVIDUAL", tier: "REGULAR", ageRange: "Over 70 Yrs (Born <= 1956)" },
  // Individual - Freshers (Colour Belts)
  { code: "PO-IND-FR-KIDS", name: "Recognised Individual (Kids)", type: "INDIVIDUAL", tier: "FRESHERS", ageRange: "9 yrs and below (Born 2017 and after)" },
  { code: "PO-IND-FR-JUN1", name: "Recognised Individual (Junior I)", type: "INDIVIDUAL", tier: "FRESHERS", ageRange: "Age 10 to 12 yrs (Born 2014 - 2016)" },
  { code: "PO-IND-FR-JUN2", name: "Recognised Individual (Junior II)", type: "INDIVIDUAL", tier: "FRESHERS", ageRange: "Age 13 to 15 yrs (Born 2011 - 2013)" },
  { code: "PO-IND-FR-JUN3", name: "Recognised Individual (Junior III)", type: "INDIVIDUAL", tier: "FRESHERS", ageRange: "Age 16 to 18 yrs (Born 2008 - 2010)" },
  { code: "PO-IND-FR-SEN1", name: "Recognised Individual (Senior I)", type: "INDIVIDUAL", tier: "FRESHERS", ageRange: "Age 19 and above (Born 2007 and before)" },
  // Pair - Regular
  { code: "PO-PAIR-REG-CHILD", name: "Recognised Mix Pair (Children)", type: "PAIR", tier: "REGULAR", ageRange: "Under 12 Yrs (Born 2014+)" },
  { code: "PO-PAIR-REG-SUBJUN", name: "Recognised Mix Pair (Sub Junior)", type: "PAIR", tier: "REGULAR", ageRange: "Ages 10–11 (2013–2014)" },
  { code: "PO-PAIR-REG-CADET", name: "Recognised Mix Pair (Cadet)", type: "PAIR", tier: "REGULAR", ageRange: "Ages 12–14 (2010–2012)" },
  { code: "PO-PAIR-REG-JUN", name: "Recognised Mix Pair (Junior)", type: "PAIR", tier: "REGULAR", ageRange: "Ages 15–17 (2007–2009)" },
  { code: "PO-PAIR-REG-U30", name: "Recognised Mix Pair (Under 30 Yrs)", type: "PAIR", tier: "REGULAR", ageRange: "Ages 18–30 (1994–2006)" },
  { code: "PO-PAIR-REG-A30", name: "Recognised Mix Pair (Above 30 Yrs)", type: "PAIR", tier: "REGULAR", ageRange: "31+ Yrs (Born <= 1993)" },
  // Pair - Freshers
  { code: "PO-PAIR-FR-CHILD", name: "Recognised Mix Pair (Children)", type: "PAIR", tier: "FRESHERS", ageRange: "Under 12 Yrs (Ages 5–11)" },
  { code: "PO-PAIR-FR-SUBJUN", name: "Recognised Mix Pair (Sub Junior)", type: "PAIR", tier: "FRESHERS", ageRange: "Ages 10–11 (2013–2014)" },
  { code: "PO-PAIR-FR-CADET", name: "Recognised Mix Pair (Cadet)", type: "PAIR", tier: "FRESHERS", ageRange: "Ages 12–14 (2010–2012)" },
  // Team - Regular
  { code: "PO-TEAM-REG-CHILD", name: "Recognised Team Male / Female (Children)", type: "TEAM", tier: "REGULAR", ageRange: "Under 12 Yrs (Born 2014+)" },
  { code: "PO-TEAM-REG-SUBJUN", name: "Recognised Team Male / Female (Sub Junior)", type: "TEAM", tier: "REGULAR", ageRange: "Ages 10–11 (2013–2014)" },
  { code: "PO-TEAM-REG-CADET", name: "Recognised Team Male / Female (Cadet)", type: "TEAM", tier: "REGULAR", ageRange: "Ages 12–14 (2010–2012)" },
  { code: "PO-TEAM-REG-JUN", name: "Recognised Team Male / Female (Junior)", type: "TEAM", tier: "REGULAR", ageRange: "Ages 15–17 (2007–2009)" },
  { code: "PO-TEAM-REG-U30", name: "Recognised Team Male / Female (Under 30 Yrs)", type: "TEAM", tier: "REGULAR", ageRange: "Ages 18–30 (1994–2006)" },
  { code: "PO-TEAM-REG-A30", name: "Recognised Team Male / Female (Above 30 Yrs)", type: "TEAM", tier: "REGULAR", ageRange: "31+ Yrs (Born <= 1993)" },
  // Team - Freshers
  { code: "PO-TEAM-FR-CHILD", name: "Recognised Team Male / Female (Children)", type: "TEAM", tier: "FRESHERS", ageRange: "Under 12 Yrs (Ages 5–11)" },
  { code: "PO-TEAM-FR-SUBJUN", name: "Recognised Team Male / Female (Sub Junior)", type: "TEAM", tier: "FRESHERS", ageRange: "Ages 10–11 (2013–2014)" },
  { code: "PO-TEAM-FR-CADET", name: "Recognised Team Male / Female (Cadet)", type: "TEAM", tier: "FRESHERS", ageRange: "Ages 12–14 (2010–2012)" },
];

export const POOMSAE_FRESHERS_INDIVIDUAL_DIVISIONS = [
  'Kids (9 yrs and below)',
  'Junior I (Age 10 to 12 yrs)',
  'Junior II (Age 13 to 15 yrs)',
  'Junior III (Age 16 to 18 yrs)',
  'Senior I (Age 19 and above)'
];

export const POOMSAE_FRESHERS_PAIR_TEAM_DIVISIONS = [
  'Children',
  'Sub Junior',
  'Cadet'
];

export const POOMSAE_STANDARD_DIVISIONS = [
  'Children',
  'Kids',
  'Sub Junior',
  'Cadet',
  'Junior I',
  'Junior II',
  'Under 10',
  'Under 14',
  'Under 17',
  'Senior I',
  'Individual'
];

export const POOMSAE_REGULAR_INDIVIDUAL_DIVISIONS = [
  ...POOMSAE_STANDARD_DIVISIONS,
  'Junior III (Under 18 Years)',
  'Senior II (Under 39 Years)',
  'Senior III (Under 49 Years)',
  'Senior IV (Under 59 Years)',
  'Master I (Under 69 Years)',
  'Master II (Over 70 Years)'
];

// Full structured definitions per event and tier matching the regulation tables
export const TOURNAMENT_STRUCTURE = {
  Kyorugi: {
    Freshers: {
      subCategories: [
        {
          id: 'Individual',
          name: 'Individual Freshers',
          ageDivisions: ['Children', 'Sub Junior', 'Cadet', 'Junior', 'Over 17'],
          genders: ['Male', 'Female'],
          hasWeights: true
        }
      ]
    },
    Regular: {
      subCategories: [
        {
          id: 'Individual',
          name: 'Individual Regular',
          ageDivisions: ['Children', 'Sub Junior', 'Cadet', 'Junior', 'Over 17', 'Dasara', 'Para K41/K44'],
          genders: ['Male', 'Female'],
          hasWeights: true
        },
        {
          id: 'Team',
          name: 'Team Regular (Team of 3 athletes)',
          ageDivisions: ['Senior'],
          genders: ['Senior Boys', 'Senior Girls'],
          hasWeights: false,
          defaultWeight: 'Team of 3'
        }
      ]
    }
  },
  Poomsae: {
    Freshers: {
      subCategories: [
        {
          id: 'Recognised Individual',
          name: 'Recognised Individual',
          ageDivisions: POOMSAE_FRESHERS_INDIVIDUAL_DIVISIONS,
          genders: ['Male', 'Female'],
          hasWeights: false,
          defaultWeight: 'Individual'
        },
        {
          id: 'Recognised Mix Pair',
          name: 'Recognised Mix Pair',
          ageDivisions: POOMSAE_FRESHERS_PAIR_TEAM_DIVISIONS,
          genders: ['Mix Pair'],
          hasWeights: false,
          defaultWeight: 'Mix Pair'
        },
        {
          id: 'Recognised Team',
          name: 'Recognised Team (3 athletes)',
          ageDivisions: POOMSAE_FRESHERS_PAIR_TEAM_DIVISIONS,
          genders: ['Male Team', 'Female Team'],
          hasWeights: false,
          defaultWeight: 'Team of 3'
        }
      ]
    },
    Regular: {
      subCategories: [
        {
          id: 'Recognised Individual',
          name: 'Recognised Individual',
          ageDivisions: POOMSAE_REGULAR_INDIVIDUAL_DIVISIONS,
          genders: ['Male', 'Female'],
          hasWeights: false,
          defaultWeight: 'Individual'
        },
        {
          id: 'Recognised Mix Pair',
          name: 'Recognised Mix Pair',
          ageDivisions: [...POOMSAE_STANDARD_DIVISIONS, 'Junior', 'Under 30 Yrs', 'Above 30 Yrs'],
          genders: ['Mix Pair'],
          hasWeights: false,
          defaultWeight: 'Mix Pair'
        },
        {
          id: 'Recognised Team',
          name: 'Recognised Team (3 athletes)',
          ageDivisions: [...POOMSAE_STANDARD_DIVISIONS, 'Junior', 'Under 30 Yrs', 'Above 30 Yrs'],
          genders: ['Male Team', 'Female Team'],
          hasWeights: false,
          defaultWeight: 'Team of 3'
        }
      ]
    }
  },
  'Speed Kicking': {
    Freshers: {
      subCategories: [
        {
          id: 'Front Kick',
          name: 'Speed Kicking Individual - Front Kick',
          ageDivisions: ['Children', 'Sub Junior', 'Cadet', 'Junior', 'Over 17'],
          genders: ['Male', 'Female'],
          hasWeights: false,
          defaultWeight: 'Front Kick'
        },
        {
          id: 'Team',
          name: 'Speed Kicking Team (3 athletes Team)',
          ageDivisions: ['Under 17 Years', 'Over 17 Years'],
          genders: ['Male Team', 'Female Team'],
          hasWeights: false,
          defaultWeight: 'Team of 3'
        }
      ]
    },
    Regular: {
      subCategories: [
        {
          id: 'Round House Kick',
          name: 'Speed Kicking Individual - Round House Kick',
          ageDivisions: ['Children', 'Sub Junior', 'Cadet', 'Junior', 'Over 17'],
          genders: ['Male', 'Female'],
          hasWeights: false,
          defaultWeight: 'Round House Kick'
        },
        {
          id: 'Turning Kick',
          name: 'Speed Kicking Individual - Turning Kick',
          ageDivisions: ['Children', 'Sub Junior', 'Cadet', 'Junior', 'Over 17'],
          genders: ['Male', 'Female'],
          hasWeights: false,
          defaultWeight: 'Turning Kick'
        },
        {
          id: 'Team',
          name: 'Speed Kicking Team (3 athletes Team)',
          ageDivisions: ['Under 17 Years', 'Over 17 Years'],
          genders: ['Male Team', 'Female Team'],
          hasWeights: false,
          defaultWeight: 'Team of 3'
        }
      ]
    }
  },
  Breaking: {
    Freshers: {
      subCategories: [
        {
          id: 'Knife Hand',
          name: 'E-Breaking - Knife Hand',
          ageDivisions: ['Children', 'Sub Junior', 'Cadet', 'Junior', 'Over 17'],
          genders: ['Male', 'Female'],
          hasWeights: false,
          defaultWeight: 'Knife Hand'
        },
        {
          id: 'Close Fist Jireugi',
          name: 'E-Breaking - Close Fist Jireugi',
          ageDivisions: ['Children', 'Sub Junior', 'Cadet', 'Junior', 'Over 17'],
          genders: ['Male', 'Female'],
          hasWeights: false,
          defaultWeight: 'Close Fist Jireugi'
        },
        {
          id: 'Side Kick',
          name: 'E-Breaking - Side Kick',
          ageDivisions: ['Children', 'Sub Junior', 'Cadet', 'Junior', 'Over 17'],
          genders: ['Male', 'Female'],
          hasWeights: false,
          defaultWeight: 'Side Kick'
        },
        {
          id: 'Back Kick',
          name: 'E-Breaking - Back Kick',
          ageDivisions: ['Children', 'Sub Junior', 'Cadet', 'Junior', 'Over 17'],
          genders: ['Male', 'Female'],
          hasWeights: false,
          defaultWeight: 'Back Kick'
        }
      ]
    },
    Regular: {
      subCategories: [
        {
          id: 'Knife Hand',
          name: 'E-Breaking - Knife Hand',
          ageDivisions: ['Children', 'Sub Junior', 'Cadet', 'Junior', 'Over 17'],
          genders: ['Male', 'Female'],
          hasWeights: false,
          defaultWeight: 'Knife Hand'
        },
        {
          id: 'Close Fist Jireugi',
          name: 'E-Breaking - Close Fist Jireugi',
          ageDivisions: ['Children', 'Sub Junior', 'Cadet', 'Junior', 'Over 17'],
          genders: ['Male', 'Female'],
          hasWeights: false,
          defaultWeight: 'Close Fist Jireugi'
        },
        {
          id: 'Side Kick',
          name: 'E-Breaking - Side Kick',
          ageDivisions: ['Children', 'Sub Junior', 'Cadet', 'Junior', 'Over 17'],
          genders: ['Male', 'Female'],
          hasWeights: false,
          defaultWeight: 'Side Kick'
        },
        {
          id: 'Back Kick',
          name: 'E-Breaking - Back Kick',
          ageDivisions: ['Children', 'Sub Junior', 'Cadet', 'Junior', 'Over 17'],
          genders: ['Male', 'Female'],
          hasWeights: false,
          defaultWeight: 'Back Kick'
        }
      ]
    }
  },
  'Virtual Taekwondo': {
    Freshers: {
      subCategories: [
        {
          id: 'Individual',
          name: 'Virtual Taekwondo Individual',
          ageDivisions: ['Children', 'Sub Junior', 'Cadet', 'Junior', 'Senior'],
          genders: ['Male', 'Female'],
          hasWeights: false,
          defaultWeight: 'Individual'
        },
        {
          id: 'Mix Gender',
          name: 'Virtual Taekwondo Mix Gender Individual',
          ageDivisions: ['Children', 'Sub Junior', 'Cadet', 'Junior', 'Senior'],
          genders: ['Mix Gender'],
          hasWeights: false,
          defaultWeight: 'Mix Gender'
        }
      ]
    },
    Regular: {
      subCategories: [
        {
          id: 'Individual',
          name: 'Virtual Taekwondo Individual',
          ageDivisions: ['Children', 'Sub Junior', 'Cadet', 'Junior', 'Senior'],
          genders: ['Male', 'Female'],
          hasWeights: false,
          defaultWeight: 'Individual'
        },
        {
          id: 'Mix Gender',
          name: 'Virtual Taekwondo Mix Gender Individual',
          ageDivisions: ['Children', 'Sub Junior', 'Cadet', 'Junior', 'Senior'],
          genders: ['Mix Gender'],
          hasWeights: false,
          defaultWeight: 'Mix Gender'
        }
      ]
    }
  },
  Dasara: {
    Regular: {
      subCategories: [
        {
          id: 'Individual',
          name: 'Dasara Individual',
          ageDivisions: ['Dasara'],
          genders: ['Male', 'Female'],
          hasWeights: true
        }
      ]
    },
    Freshers: {
      subCategories: [
        {
          id: 'Individual',
          name: 'Dasara Individual',
          ageDivisions: ['Dasara'],
          genders: ['Male', 'Female'],
          hasWeights: true
        }
      ]
    }
  },
  'Para K41/K44': {
    Regular: {
      subCategories: [
        {
          id: 'Individual',
          name: 'Para K41/K44 Individual',
          ageDivisions: ['Para K41/K44'],
          genders: ['Male', 'Female'],
          hasWeights: true
        }
      ]
    },
    Freshers: {
      subCategories: [
        {
          id: 'Individual',
          name: 'Para K41/K44 Individual',
          ageDivisions: ['Para K41/K44'],
          genders: ['Male', 'Female'],
          hasWeights: true
        }
      ]
    }
  }
};

export function normalizeGenderLabel(rawGender) {
  const g = String(rawGender || '').trim();
  if (!g) return 'Male';
  const low = g.toLowerCase();
  if (low === 'm' || low === 'male') return 'Male';
  if (low === 'f' || low === 'female') return 'Female';
  return g;
}

export function normalizeAgeDivisionLabel(rawAge) {
  const a = String(rawAge || '').trim();
  if (!a) return 'Senior';
  if (/^sub[-\s]?junior$/i.test(a)) return 'Sub Junior';
  return a;
}

/**
 * Derives a division ID and clean human-readable Name for any competitor,
 * strictly keeping Regular and Freshers separate, with zero emojis.
 */
export function getCompetitorDivision(c) {
  const gender = normalizeGenderLabel(c.gender);
  const subCat = c.subCategory || 'Individual';

  // 1. Maintain 100% backward compatibility for Regular Dasara seed brackets while keeping Freshers separate
  if (c.ageCategory === 'Dasara' || c.event === 'Dasara') {
    const wc = c.weightClass || 'Under 56kg';
    const tier = c.categoryType === 'Freshers' ? 'Freshers' : 'Regular';
    if (tier === 'Freshers') {
      return {
        divId: `Dasara_Freshers_${gender}_${wc}`.replace(/[\s/-]+/g, '_'),
        divName: `Dasara (Freshers) ${gender} ${wc}`,
        event: 'Dasara',
        categoryType: 'Freshers',
        gender,
        ageCategory: 'Dasara',
        subCategory: subCat,
        weightClass: wc
      };
    }
    return {
      divId: `${gender}_Dasara_${wc}`.replace(/\s+/g, '_'),
      divName: `${gender} Dasara ${wc}`,
      event: 'Dasara',
      categoryType: 'Regular',
      gender,
      ageCategory: 'Dasara',
      subCategory: subCat,
      weightClass: wc
    };
  }

  // 2. Para K41/K44 (keep Regular & Freshers separate)
  if (c.ageCategory === 'Para K41/K44' || c.event === 'Para K41/K44') {
    const wc = c.weightClass || 'K41/K44 -58 kg';
    const tier = c.categoryType === 'Freshers' ? 'Freshers' : 'Regular';
    if (tier === 'Freshers') {
      return {
        divId: `Para_K41_K44_Freshers_${gender}_${wc}`.replace(/[\s/-]+/g, '_'),
        divName: `Para K41/K44 (Freshers) ${gender} ${wc}`,
        event: 'Para K41/K44',
        categoryType: 'Freshers',
        gender,
        ageCategory: 'Para K41/K44',
        subCategory: subCat,
        weightClass: wc
      };
    }
    return {
      divId: `Para_K41_K44_${gender}_${wc}`.replace(/[\s/-]+/g, '_'),
      divName: `Para K41/K44 ${gender} ${wc}`,
      event: 'Para K41/K44',
      categoryType: 'Regular',
      gender,
      ageCategory: 'Para K41/K44',
      subCategory: subCat,
      weightClass: wc
    };
  }

  const event = c.event || 'Kyorugi';
  const categoryType = c.categoryType || 'Regular';
  const ageCat = normalizeAgeDivisionLabel(c.ageCategory || 'Senior');
  const wc = c.weightClass || '';

  // Clean identifier safe for IDs and URLs
  const clean = (str) => String(str || '').trim().replace(/[\s/-]+/g, '_').replace(/[^a-zA-Z0-9_]/g, '');

  let idParts = [event, categoryType, gender, ageCat];
  if (subCat && subCat !== 'Individual' && !wc.includes(subCat)) {
    idParts.push(subCat);
  }
  if (wc) {
    idParts.push(wc);
  }
  const divId = idParts.map(clean).filter(Boolean).join('_');

  // Human-readable title without emojis
  let nameParts = [`${event} (${categoryType})`, gender, ageCat];
  if (subCat && subCat !== 'Individual' && !wc.includes(subCat)) {
    nameParts.push(subCat);
  }
  if (wc) {
    nameParts.push(wc);
  }

  const divName = nameParts.join(' ').trim();

  return {
    divId,
    divName,
    event,
    categoryType,
    gender,
    ageCategory: ageCat,
    subCategory: subCat,
    weightClass: wc
  };
}

/**
 * Splits competitors into balanced Group-4 pools of at most `maxGroupSize` athletes
 * (e.g. 5 -> 3+2, 6 -> 3+3, 7 -> 4+3, 8 -> 4+4, 9 -> 3+3+3).
 */
export function splitIntoBalancedGroups(items, maxGroupSize = 4) {
  if (!Array.isArray(items) || items.length === 0) return [];
  const totalGroups = Math.ceil(items.length / maxGroupSize);
  if (totalGroups <= 1) return [items];

  const baseSize = Math.floor(items.length / totalGroups);
  const remainder = items.length % totalGroups;
  const groups = [];
  let offset = 0;

  for (let i = 0; i < totalGroups; i++) {
    const size = baseSize + (i < remainder ? 1 : 0);
    groups.push(items.slice(offset, offset + size));
    offset += size;
  }
  return groups;
}

export const AGE_ORDER_MAP = {
  'Peewee': 0,
  'Children': 1,
  'Kids (9 yrs and below)': 2,
  'Kids': 2,
  'Under 10': 3,
  'Sub-Junior': 4,
  'Sub Junior': 4,
  'Junior I (Age 10 to 12 yrs)': 5,
  'Junior I': 5,
  'Cadet': 6,
  'Junior II (Age 13 to 15 yrs)': 7,
  'Junior II': 7,
  'Under 14': 8,
  'Junior': 9,
  'Junior III (Age 16 to 18 yrs)': 10,
  'Junior III (Under 18 Years)': 10,
  'Junior III': 10,
  'Under 17': 11,
  'Under 17 Years': 11,
  'Over 17': 12,
  'Over 17 Years': 12,
  'Senior I (Age 19 and above)': 13,
  'Senior I': 13,
  'Senior': 14,
  'Under 22': 14,
  'Under 30 Yrs': 15,
  'Under 30': 15,
  'Senior II (Under 39 Years)': 16,
  'Senior II': 16,
  'Under 40': 16,
  'Above 30 Yrs': 17,
  'Above 30': 17,
  'Senior III (Under 49 Years)': 18,
  'Senior III': 18,
  'Under 50': 18,
  'Senior IV (Under 59 Years)': 19,
  'Senior IV': 19,
  'Under 60': 19,
  'Master I (Under 69 Years)': 20,
  'Master I': 20,
  'Under 65': 20,
  'Master II (Over 70 Years)': 21,
  'Master II': 21,
  'Over 60': 21,
  'Over 65': 21,
  'Individual': 22,
  'Dasara': 23,
  'Para K41/K44': 24
};

export function sortAgeDivisions(ages) {
  return [...ages].sort((a, b) => {
    const oA = AGE_ORDER_MAP[a] ?? 99;
    const oB = AGE_ORDER_MAP[b] ?? 99;
    if (oA !== oB) return oA - oB;
    return String(a).localeCompare(String(b));
  });
}

/**
 * Builds Group-4 pools respecting explicit manual `groupNo` overrides and optional
 * minimum pool count (`minGroupCount`) so admins can create new groups on demand,
 * otherwise falls back to balanced splitting via `splitIntoBalancedGroups`.
 */
export function buildGroup4Pools(items, maxGroupSize = 4, minGroupCount = 0) {
  if (!Array.isArray(items) || items.length === 0) {
    return { pools: [], usesManualGroups: false };
  }

  const targetMin = Number.isInteger(Number(minGroupCount)) && Number(minGroupCount) > 0
    ? Number(minGroupCount)
    : 0;

  const hasManual = items.some(c => Number.isInteger(Number(c.groupNo)) && Number(c.groupNo) >= 1);
  if (!hasManual) {
    const groups = splitIntoBalancedGroups(items, maxGroupSize);
    const pools = groups.map((groupComps, idx) => ({
      groupIndex: idx + 1,
      originalGroupNo: idx + 1,
      competitors: groupComps
    }));
    while (pools.length < targetMin) {
      pools.push({
        groupIndex: pools.length + 1,
        originalGroupNo: pools.length + 1,
        competitors: []
      });
    }
    return {
      pools,
      usesManualGroups: pools.length > groups.length
    };
  }

  const buckets = new Map();
  const ungrouped = [];

  items.forEach(c => {
    const g = Number(c.groupNo);
    if (Number.isInteger(g) && g >= 1) {
      if (!buckets.has(g)) buckets.set(g, []);
      buckets.get(g).push(c);
    } else {
      ungrouped.push(c);
    }
  });

  if (ungrouped.length > 0) {
    const sortedKeys = [...buckets.keys()].sort((a, b) => a - b);
    let maxKey = sortedKeys.length > 0 ? sortedKeys[sortedKeys.length - 1] : 0;
    ungrouped.forEach(c => {
      let targetKey = sortedKeys.find(k => (buckets.get(k)?.length || 0) < maxGroupSize);
      if (targetKey === undefined) {
        maxKey += 1;
        targetKey = maxKey;
        sortedKeys.push(targetKey);
        buckets.set(targetKey, []);
      }
      buckets.get(targetKey).push(c);
    });
  }

  const nonEmptyKeys = [...buckets.keys()]
    .filter(k => (buckets.get(k)?.length || 0) > 0)
    .sort((a, b) => a - b);

  const pools = nonEmptyKeys.map((k, idx) => ({
    groupIndex: idx + 1,
    originalGroupNo: k,
    competitors: buckets.get(k)
  }));

  let nextOrig = (nonEmptyKeys[nonEmptyKeys.length - 1] || 0) + 1;
  while (pools.length < targetMin) {
    pools.push({
      groupIndex: pools.length + 1,
      originalGroupNo: nextOrig++,
      competitors: []
    });
  }

  return { pools, usesManualGroups: true };
}
