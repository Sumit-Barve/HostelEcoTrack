// Local demo fixtures. Backend schemas have not been verified.
// Used when API_BASE_URL is empty (offline/demo mode)

export const MOCK_BINS = [
  { _id: 'bin1', location: 'Floor 1 - North Wing', capacityLevel: 45, status: 'Normal',   lastEmptied: new Date().toISOString() },
  { _id: 'bin2', location: 'Floor 1 - South Wing', capacityLevel: 78, status: 'Warning',  lastEmptied: new Date().toISOString() },
  { _id: 'bin3', location: 'Floor 2 - Central',    capacityLevel: 91, status: 'Critical', lastEmptied: new Date().toISOString() },
  { _id: 'bin4', location: 'Cafeteria',             capacityLevel: 32, status: 'Normal',   lastEmptied: new Date().toISOString() },
];

export const MOCK_CLEANINGS = [
  { _id: 'cl1', hostellerId: { _id: 'u1', name: 'Arjun Shah', email: 'hosteller@demo.com' }, roomNumber: '204', date: '2026-04-15', slot: 'Morning (9AM - 12PM)',   status: 'Pending',  assignedStaff: null,    createdAt: new Date().toISOString() },
  { _id: 'cl2', hostellerId: { _id: 'sample2', name: 'Test User',  email: 'test@demo.com'       }, roomNumber: '310', date: '2026-04-13', slot: 'Afternoon (1PM - 4PM)', status: 'Allotted', assignedStaff: 'Ramesh', createdAt: new Date().toISOString() },
  { _id: 'cl3', hostellerId: { _id: 'sample3', name: 'Sneha P',    email: 'sneha@demo.com'       }, roomNumber: '115', date: '2026-04-12', slot: 'Morning (9AM - 12PM)',   status: 'Pending',  assignedStaff: null,    createdAt: new Date().toISOString() },
];

export const MOCK_FOOD = [
  { _id: 'fd1', messAdminId: { _id: 'u4', name: 'Chef Ramesh' }, title: 'Dal Chawal',   description: 'Freshly made yellow dal with steamed rice, ghee, and salad. Highly nutritious lunch served from mess kitchen.', price: 0,  status: 'Available', createdAt: new Date().toISOString() },
  { _id: 'fd2', messAdminId: { _id: 'u4', name: 'Chef Ramesh' }, title: 'Rajma Rice',   description: 'Surplus Rajma Masala with basmati rice. Good for 2 people. Available till 3pm today from the main mess.', price: 10, status: 'Available', createdAt: new Date().toISOString() },
  { _id: 'fd3', messAdminId: { _id: 'u4', name: 'Chef Ramesh' }, title: 'Veg Biryani',  description: 'Leftover event biryani, freshly cooked this morning. Limited quantity. Loaded with veggies and spices.', price: 20, status: 'Available', createdAt: new Date().toISOString() },
  { _id: 'fd4', messAdminId: { _id: 'u4', name: 'Chef Ramesh' }, title: 'Idli Sambar',  description: 'Soft idlis with piping hot sambar and coconut chutney. Morning batch surplus, great for late breakfast.', price: 0,  status: 'Available', createdAt: new Date().toISOString() },
];

export const MOCK_USERS = [
  ...[
    { id: 'alpha', name: 'Rajesh', account: 'staffleader', label: 'Batch Alpha', shift: 'Morning', workers: 7 },
    { id: 'beta', name: 'Suman', account: 'suman', label: 'Batch Beta', shift: 'Afternoon', workers: 5 },
    { id: 'gamma', name: 'Vikram', account: 'vikram', label: 'Batch Gamma', shift: 'Evening', workers: 5 },
  ].map(({id, name, account, ...batch}) => ({
    id, name, email: account + '@demo.com', password: 'demo123', role: 'StaffLeader', batch,
  })),
  { id: 'u1', name: 'Arjun Shah',      email: 'hosteller@demo.com',    password: 'demo123', role: 'Hosteller',    ecoPoints: 1450 },
  { id: 'u2', name: 'Dr. Priya Mehta', email: 'warden@demo.com',        password: 'demo123', role: 'Warden',       ecoPoints: 0    },
  { id: 'u4', name: 'Chef Ramesh',     email: 'messadmin@demo.com',     password: 'demo123', role: 'MessAdmin',    ecoPoints: 0    },
  { id: 'u3', name: 'Sneha Patil',     email: 'nonhosteller@demo.com',  password: 'demo123', role: 'NonHosteller', ecoPoints: 320  },
];
