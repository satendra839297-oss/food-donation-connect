import fs from 'fs';
import os from 'os';
import path from 'path';
import type {
  Donation,
  Organization,
  Reservation,
  UserProfile,
} from '../src/shared/domain.ts';

export interface StoreState {
  users: UserProfile[];
  organizations: Organization[];
  donations: Donation[];
  reservations: Reservation[];
}

export function createSeedState(nowMs: number = Date.now()): StoreState {
  const iso = (offsetMinutes: number) => new Date(nowMs + offsetMinutes * 60 * 1000).toISOString();

  const users: UserProfile[] = [
    {
      id: 'demo-donor-1',
      name: 'Campus North Canteen',
      email: 'canteen.north@university-demo.edu',
      role: 'donor',
      organization_name: 'Campus North Canteen',
      is_demo: true,
      created_at: iso(-7200),
    },
    {
      id: 'demo-donor-2',
      name: 'Artisan Hearth Bakery',
      email: 'bakery@university-demo.edu',
      role: 'donor',
      organization_name: 'Artisan Hearth Bakery',
      is_demo: true,
      created_at: iso(-6000),
    },
    {
      id: 'demo-org-verified',
      name: 'Elena Morales',
      email: 'elena@greenplate-demo.org',
      role: 'organization',
      organization_name: 'GreenPlate Community Kitchen',
      is_demo: true,
      created_at: iso(-5000),
    },
    {
      id: 'demo-org-unverified',
      name: 'Marcus Chen',
      email: 'marcus@newhopepantry-demo.org',
      role: 'organization',
      organization_name: 'New Hope Pantry',
      is_demo: true,
      created_at: iso(-2400),
    },
    {
      id: 'demo-admin-1',
      name: 'Dr. Priya Nair',
      email: 'admin@foodconnect-demo.edu',
      role: 'admin',
      organization_name: 'University Sustainability Office',
      is_demo: true,
      created_at: iso(-10000),
    },
  ];

  const organizations: Organization[] = [
    {
      id: 'org-greenplate',
      name: 'GreenPlate Community Kitchen',
      verified: true,
      user_id: 'demo-org-verified',
      contact: 'elena@greenplate-demo.org · (555) 234-8891',
      address: '412 Oakridge Ave, Community Hall B',
      registration_number: 'NGO-2024-8841',
      notes: 'Evening meal service for 120 local families. Insulated transport crates equipped.',
      verification_status: 'verified',
      is_demo: true,
      created_at: iso(-5000),
      updated_at: iso(-4500),
    },
    {
      id: 'org-newhope',
      name: 'New Hope Pantry',
      verified: false,
      user_id: 'demo-org-unverified',
      contact: 'marcus@newhopepantry-demo.org · (555) 901-4420',
      address: '89 Maple Street, Annex 3',
      registration_number: 'NGO-2025-1109',
      notes: 'Neighborhood student & senior pantry awaiting initial verification review.',
      verification_status: 'pending',
      is_demo: true,
      created_at: iso(-2400),
      updated_at: iso(-1200),
    },
  ];

  const donations: Donation[] = [
    {
      id: 'don-demo-biryani',
      donor_id: 'demo-donor-1',
      donor_name: 'Campus North Canteen',
      food: 'Vegetable Biryani & Mint Raita Trays',
      category: 'Prepared Meals',
      portions: 20,
      available_portions: 20,
      prepared_at: iso(-45),
      pickup_end: iso(300),
      allergens: 'Dairy (Yogurt Raita), Tree Nuts (Roasted Cashews)',
      description:
        'Demo Record: Twenty freshly steamed portions of saffron vegetable biryani prepared for the midday faculty symposium, packed in sealed stainless gastronorm trays with chilled mint raita on the side.',
      pickup_location: 'North Dining Hall · Loading Dock Bay 2',
      image_url: '/src/assets/images/food_biryani_trays_1796794522136.jpg',
      status: 'available',
      is_demo: true,
      created_at: iso(-30),
    },
    {
      id: 'don-demo-bakery',
      donor_id: 'demo-donor-2',
      donor_name: 'Artisan Hearth Bakery',
      food: 'Multigrain Sourdough & Butter Croissants',
      category: 'Bakery & Bread',
      portions: 18,
      available_portions: 12,
      prepared_at: iso(-180),
      pickup_end: iso(240),
      allergens: 'Wheat, Gluten, Dairy, Sesame Seeds',
      description:
        'Demo Record: Day-fresh multigrain sourdough loaves, seeded dinner rolls, and flaky butter croissants neatly crated from morning bake surplus. Ideal for community breakfast or shelter distribution.',
      pickup_location: 'Student Union Cafe · Side Bakery Counter',
      image_url: '/src/assets/images/food_bakery_bread_1796794521720.jpg',
      status: 'partially_reserved',
      is_demo: true,
      created_at: iso(-150),
    },
    {
      id: 'don-demo-bowls',
      donor_id: 'demo-donor-1',
      donor_name: 'Campus North Canteen',
      food: 'Mediterranean Roasted Grain Bowls',
      category: 'Fresh Produce',
      portions: 16,
      available_portions: 16,
      prepared_at: iso(-60),
      pickup_end: iso(360),
      allergens: 'Sesame (Tahini), Dairy (Feta), Wheat (Farro)',
      description:
        'Demo Record: Individually portioned compostable bowls with roasted sweet potatoes, spiced chickpeas, baby spinach, farro, and lemon-tahini dressing kept chilled under 4°C.',
      pickup_location: 'North Dining Hall · Cold Storage Desk',
      image_url: '/src/assets/images/food_salad_bowls_1796794522689.jpg',
      status: 'available',
      is_demo: true,
      created_at: iso(-40),
    },
    {
      id: 'don-demo-past-completed',
      donor_id: 'demo-donor-2',
      donor_name: 'Artisan Hearth Bakery',
      food: 'Whole Wheat Sandwich Platters',
      category: 'Prepared Meals',
      portions: 24,
      available_portions: 0,
      prepared_at: iso(-1440),
      pickup_end: iso(-1100),
      allergens: 'Wheat, Mustard, Soy',
      description:
        'Demo Record: Completed campus event catering platter collected on schedule by verified partner kitchen.',
      pickup_location: 'Main Quad Catering Tent',
      status: 'completed',
      is_demo: true,
      created_at: iso(-1400),
    },
  ];

  const reservations: Reservation[] = [
    {
      id: 'res-demo-1',
      donation_id: 'don-demo-bakery',
      organization_id: 'org-greenplate',
      organization_name: 'GreenPlate Community Kitchen',
      organization_user_id: 'demo-org-verified',
      donor_id: 'demo-donor-2',
      portions: 6,
      status: 'reserved',
      is_demo: true,
      created_at: iso(-90),
      completed_at: null,
    },
    {
      id: 'res-demo-2',
      donation_id: 'don-demo-past-completed',
      organization_id: 'org-greenplate',
      organization_name: 'GreenPlate Community Kitchen',
      organization_user_id: 'demo-org-verified',
      donor_id: 'demo-donor-2',
      portions: 24,
      status: 'completed',
      is_demo: true,
      created_at: iso(-1320),
      completed_at: iso(-1180),
    },
  ];

  return { users, organizations, donations, reservations };
}

let cachedStore: StoreState | null = null;
let txQueue: Promise<unknown> = Promise.resolve();

function loadStoreFromDisk(): StoreState {
  try {
    const { file } = resolveStorePath();
    if (fs.existsSync(file)) {
      const raw = fs.readFileSync(file, 'utf8');
      const parsed = JSON.parse(raw) as StoreState;
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.donations)) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Could not read store file, reinitializing demo seed:', err);
  }
  const seeded = createSeedState();
  persistStore(seeded);
  return seeded;
}

const DEFAULT_DATA_DIR = path.resolve(process.cwd(), '.data');
const FALLBACK_DATA_DIR = path.join(os.tmpdir(), 'fdc-data');

function resolveStorePath(): { dir: string; file: string } {
  try {
    if (!fs.existsSync(DEFAULT_DATA_DIR)) {
      fs.mkdirSync(DEFAULT_DATA_DIR, { recursive: true });
    }
    fs.accessSync(DEFAULT_DATA_DIR, fs.constants.W_OK);
    return { dir: DEFAULT_DATA_DIR, file: path.join(DEFAULT_DATA_DIR, 'fdc-store.json') };
  } catch {
    if (!fs.existsSync(FALLBACK_DATA_DIR)) {
      fs.mkdirSync(FALLBACK_DATA_DIR, { recursive: true });
    }
    return { dir: FALLBACK_DATA_DIR, file: path.join(FALLBACK_DATA_DIR, 'fdc-store.json') };
  }
}

export function persistStore(state: StoreState): void {
  try {
    const { dir, file } = resolveStorePath();
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmpPath = `${file}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmpPath, file);
  } catch (err) {
    console.warn('Could not persist demo store to disk:', err);
  }
}

export function getStore(): StoreState {
  if (!cachedStore) {
    cachedStore = loadStoreFromDisk();
  }
  return cachedStore;
}

export function resetStoreToSeed(): StoreState {
  cachedStore = createSeedState();
  persistStore(cachedStore);
  return cachedStore;
}

export function withTransaction<T>(fn: (store: StoreState) => T | Promise<T>): Promise<T> {
  const next = txQueue.then(async () => {
    const store = getStore();
    const result = await fn(store);
    persistStore(store);
    return result;
  });
  txQueue = next.catch(() => undefined);
  return next;
}
