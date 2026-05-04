export interface Pet {
  id: number;
  name: string;
  sex: boolean | null;
  age: number | null;
  size_id: number | null;
  breed: string | null;
  description: string | null;
  status_id: number | null;
  shelter_id: number | null;
  created_at: string;
  species_id: number | null;
  images: PetImage[];
  status: Status | null;
  sizes: Size | null;
  species: Species | null;
  shelters: ShelterLocation | null;
}

export interface PetImage {
  image_url: string;
}

export interface Status {
  name: string;
}

export interface Size {
  name: string;
}

export interface Species {
  name: string;
}

export interface ShelterLocation {
  id: number;
  name?: string;
  email?: string;
  phone?: string;
  address?: string;
  community_id: number | null;
  province_id: number | null;
  provinces: Province | null;
  autonomous_communities: AutonomousCommunity | null;
}

export interface AutonomousCommunity {
  id: number;
  name: string;
}

export interface Province {
  id: number;
  name: string;
  community_id: number;
}
