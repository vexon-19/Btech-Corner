export interface IndianStateSeed {
  code: string;
  name: string;
  isUt: boolean;
  region: string;
}

export const INDIA_STATES_AND_UTS: IndianStateSeed[] = [
  { code: 'AP', name: 'Andhra Pradesh', isUt: false, region: 'South' },
  { code: 'AR', name: 'Arunachal Pradesh', isUt: false, region: 'Northeast' },
  { code: 'AS', name: 'Assam', isUt: false, region: 'Northeast' },
  { code: 'BR', name: 'Bihar', isUt: false, region: 'East' },
  { code: 'CG', name: 'Chhattisgarh', isUt: false, region: 'Central' },
  { code: 'GA', name: 'Goa', isUt: false, region: 'West' },
  { code: 'GJ', name: 'Gujarat', isUt: false, region: 'West' },
  { code: 'HR', name: 'Haryana', isUt: false, region: 'North' },
  { code: 'HP', name: 'Himachal Pradesh', isUt: false, region: 'North' },
  { code: 'JH', name: 'Jharkhand', isUt: false, region: 'East' },
  { code: 'KA', name: 'Karnataka', isUt: false, region: 'South' },
  { code: 'KL', name: 'Kerala', isUt: false, region: 'South' },
  { code: 'MP', name: 'Madhya Pradesh', isUt: false, region: 'Central' },
  { code: 'MH', name: 'Maharashtra', isUt: false, region: 'West' },
  { code: 'MN', name: 'Manipur', isUt: false, region: 'Northeast' },
  { code: 'ML', name: 'Meghalaya', isUt: false, region: 'Northeast' },
  { code: 'MZ', name: 'Mizoram', isUt: false, region: 'Northeast' },
  { code: 'NL', name: 'Nagaland', isUt: false, region: 'Northeast' },
  { code: 'OD', name: 'Odisha', isUt: false, region: 'East' },
  { code: 'PB', name: 'Punjab', isUt: false, region: 'North' },
  { code: 'RJ', name: 'Rajasthan', isUt: false, region: 'North' },
  { code: 'SK', name: 'Sikkim', isUt: false, region: 'Northeast' },
  { code: 'TN', name: 'Tamil Nadu', isUt: false, region: 'South' },
  { code: 'TG', name: 'Telangana', isUt: false, region: 'South' },
  { code: 'TR', name: 'Tripura', isUt: false, region: 'Northeast' },
  { code: 'UP', name: 'Uttar Pradesh', isUt: false, region: 'North' },
  { code: 'UK', name: 'Uttarakhand', isUt: false, region: 'North' },
  { code: 'WB', name: 'West Bengal', isUt: false, region: 'East' },
  { code: 'AN', name: 'Andaman and Nicobar Islands', isUt: true, region: 'Islands' },
  { code: 'CH', name: 'Chandigarh', isUt: true, region: 'North' },
  { code: 'DN', name: 'Dadra and Nagar Haveli and Daman and Diu', isUt: true, region: 'West' },
  { code: 'DL', name: 'Delhi', isUt: true, region: 'North' },
  { code: 'JK', name: 'Jammu and Kashmir', isUt: true, region: 'North' },
  { code: 'LA', name: 'Ladakh', isUt: true, region: 'North' },
  { code: 'LD', name: 'Lakshadweep', isUt: true, region: 'Islands' },
  { code: 'PY', name: 'Puducherry', isUt: true, region: 'South' },
];

export const INDIA_CITIES_BY_STATE: Record<string, string[]> = {
  'Andhra Pradesh': ['Visakhapatnam', 'Vijayawada', 'Tirupati', 'Guntur', 'Kakinada', 'Anantapur'],
  'Arunachal Pradesh': ['Itanagar', 'Yupia', 'Nirjuli', 'Pasighat'],
  Assam: ['Guwahati', 'Silchar', 'Tezpur', 'Jorhat', 'Dibrugarh'],
  Bihar: ['Patna', 'Muzaffarpur', 'Bhagalpur', 'Gaya', 'Darbhanga'],
  Chhattisgarh: ['Raipur', 'Bhilai', 'Bilaspur', 'Naya Raipur'],
  Goa: ['Panaji', 'Ponda', 'Vasco da Gama', 'Margao'],
  Gujarat: ['Ahmedabad', 'Gandhinagar', 'Surat', 'Vadodara', 'Rajkot', 'Anand'],
  Haryana: ['Kurukshetra', 'Gurugram', 'Faridabad', 'Sonipat', 'Rohtak'],
  'Himachal Pradesh': ['Hamirpur', 'Mandi', 'Shimla', 'Solan', 'Waknaghat'],
  Jharkhand: ['Ranchi', 'Dhanbad', 'Jamshedpur', 'Mesra', 'Sindri'],
  Karnataka: ['Bengaluru', 'Surathkal', 'Mysuru', 'Manipal', 'Hubballi', 'Belagavi'],
  Kerala: ['Thiruvananthapuram', 'Kochi', 'Kozhikode', 'Thrissur', 'Kollam'],
  'Madhya Pradesh': ['Indore', 'Bhopal', 'Jabalpur', 'Gwalior', 'Ujjain', 'Sagar', 'Rewa'],
  Maharashtra: ['Mumbai', 'Pune', 'Nagpur', 'Nashik', 'Aurangabad', 'Kolhapur'],
  Manipur: ['Imphal', 'Langol'],
  Meghalaya: ['Shillong', 'Tura'],
  Mizoram: ['Aizawl'],
  Nagaland: ['Dimapur', 'Kohima'],
  Odisha: ['Bhubaneswar', 'Rourkela', 'Cuttack', 'Sambalpur', 'Berhampur'],
  Punjab: ['Patiala', 'Jalandhar', 'Mohali', 'Amritsar', 'Ludhiana', 'Ropar'],
  Rajasthan: ['Jaipur', 'Pilani', 'Jodhpur', 'Kota', 'Udaipur', 'Ajmer'],
  Sikkim: ['Gangtok', 'Ravangla'],
  'Tamil Nadu': ['Chennai', 'Coimbatore', 'Tiruchirappalli', 'Vellore', 'Madurai', 'Salem'],
  Telangana: ['Hyderabad', 'Warangal', 'Karimnagar', 'Nizamabad'],
  Tripura: ['Agartala', 'Jirania'],
  'Uttar Pradesh': ['Kanpur', 'Lucknow', 'Varanasi', 'Prayagraj', 'Noida', 'Greater Noida', 'Ghaziabad', 'Agra', 'Gorakhpur'],
  Uttarakhand: ['Roorkee', 'Dehradun', 'Haldwani', 'Srinagar Garhwal'],
  'West Bengal': ['Kolkata', 'Kharagpur', 'Durgapur', 'Howrah', 'Siliguri', 'Kalyani'],
  'Andaman and Nicobar Islands': ['Sri Vijaya Puram'],
  Chandigarh: ['Chandigarh'],
  'Dadra and Nagar Haveli and Daman and Diu': ['Silvassa', 'Daman'],
  Delhi: ['New Delhi', 'Delhi'],
  'Jammu and Kashmir': ['Srinagar', 'Jammu'],
  Ladakh: ['Leh', 'Kargil'],
  Lakshadweep: ['Kavaratti'],
  Puducherry: ['Puducherry', 'Karaikal'],
};

export const COURSE_DEGREE_TYPES = [
  'B.Tech',
  'B.E.',
  'Diploma',
  'M.Tech',
  'Other Engineering',
] as const;

export const DEFAULT_DEGREE_NAME_BY_COURSE: Record<(typeof COURSE_DEGREE_TYPES)[number], string> = {
  'B.Tech': 'Bachelor of Technology',
  'B.E.': 'Bachelor of Engineering',
  Diploma: 'Diploma in Engineering',
  'M.Tech': 'Master of Technology',
  'Other Engineering': 'Engineering Program',
};

export const ENGINEERING_BRANCH_PRESETS = [
  { code: 'CSE', name: 'Computer Science & Engineering', shortName: 'CSE' },
  { code: 'CSE-AIML', name: 'CSE (AI & Machine Learning)', shortName: 'CSE AI & ML' },
  { code: 'CSE-CYB', name: 'CSE (Cybersecurity)', shortName: 'CSE Cyber' },
  { code: 'IT', name: 'Information Technology', shortName: 'IT' },
  { code: 'ECE', name: 'Electronics & Communication', shortName: 'ECE' },
  { code: 'EE', name: 'Electrical Engineering', shortName: 'EE' },
  { code: 'ME', name: 'Mechanical Engineering', shortName: 'ME' },
  { code: 'CE', name: 'Civil Engineering', shortName: 'CE' },
] as const;

export const COLLEGE_TYPES = [
  'IIT',
  'NIT',
  'IIIT',
  'Central University',
  'State University',
  'Autonomous Institute',
  'Private University',
  'Polytechnic / Diploma',
  'Engineering Institute',
] as const;
