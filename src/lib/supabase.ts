import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export type Profile = {
  id: string;
  user_id: string;
  full_name: string;
  phone: string;
  city: string;
  blood_group: string;
  is_donor: boolean;
  is_available: boolean;
  is_admin: boolean;
  last_donation_date: string | null;
  latitude: number | null;
  longitude: number | null;
  created_at: string;
  updated_at: string;
};

export type Medicine = {
  id: string;
  name: string;
  aliases: string[];
  composition: string;
  strength: string;
  form: string;
  manufacturer: string;
  price: number;
  prescription_required: boolean;
  description: string;
};

export type Pharmacy = {
  id: string;
  name: string;
  address: string;
  city: string;
  phone: string;
  latitude: number;
  longitude: number;
  opens_at: string;
  closes_at: string;
  is_active: boolean;
};

export type PharmacyStock = {
  id: string;
  pharmacy_id: string;
  medicine_id: string;
  quantity: number;
  updated_at: string;
};

export type BloodRequest = {
  id: string;
  user_id: string;
  patient_name: string;
  blood_group: string;
  units_needed: number;
  hospital: string;
  city: string;
  latitude: number | null;
  longitude: number | null;
  urgency: 'low' | 'urgent' | 'critical';
  status: 'open' | 'fulfilled' | 'cancelled';
  notes: string;
  deadline: string | null;
  created_at: string;
};

export type DonorResponse = {
  id: string;
  request_id: string;
  donor_user_id: string;
  status: 'interested' | 'declined' | 'confirmed';
  message: string;
  created_at: string;
};

export type AppNotification = {
  id: string;
  user_id: string;
  type: string;
  title: string;
  body: string;
  request_id: string | null;
  is_read: boolean;
  created_at: string;
};
