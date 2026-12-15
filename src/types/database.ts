export type UserRole = 'pelanggan' | 'admin' | 'driver' | 'owner';

export type Profile = {
  id: string;
  full_name: string;
  phone: string | null;
  role: UserRole;
};

export type Armada = {
  id: string;
  name: string;
  plate_number: string;
  vehicle_type: string;
  capacity: number;
  driver_name: string | null;
};

export type Schedule = {
  id: number;
  origin: string;
  destination: string;
  travel_date: string;
  departure_time: string;
  vehicle: string;
  price: number;
  available_seats: number;
};

export type Booking = {
  id: number;
  booking_code: string;
  customer_name: string;
  customer_phone: string;
  origin: string;
  destination: string;
  travel_date: string;
  schedule_id: number;
  vehicle: string;
  departure_time: string;
  seats: string[];
  total: number;
  status: string;
  payment_proof_url: string | null;
  cancellation_fee: number | null;
  refund_amount: number | null;
};
