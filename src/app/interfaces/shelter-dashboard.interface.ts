import { FormControl } from '@angular/forms';
import { CurrentUserProfile } from './auth.interface';

export interface ShelterSummary {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
}

export interface ShelterCatalogItem {
  id: number;
  name: string;
}

export interface ShelterPetImage {
  id: number;
  image_url: string;
}

export interface ShelterPet {
  id: number;
  name: string;
  sex: boolean | null;
  age: number | null;
  breed: string | null;
  description: string | null;
  size_id: number | null;
  status_id: number | null;
  species_id: number | null;
  shelter_id: number | null;
  created_at: string;
  sizes: ShelterCatalogItem | null;
  status: ShelterCatalogItem | null;
  species: ShelterCatalogItem | null;
  pet_images: ShelterPetImage[];
}

export interface ShelterDashboardCatalogs {
  sizes: ShelterCatalogItem[];
  statuses: ShelterCatalogItem[];
  species: ShelterCatalogItem[];
}

export interface ShelterDashboardData {
  profile: CurrentUserProfile;
  shelter: ShelterSummary;
  catalogs: ShelterDashboardCatalogs;
  pets: ShelterPet[];
}

export interface PendingShelterImage {
  key: string;
  file: File;
  previewUrl: string;
}

export interface ShelterPetForm {
  name: FormControl<string>;
  sex: FormControl<string>;
  age: FormControl<string>;
  breed: FormControl<string>;
  sizeId: FormControl<string>;
  statusId: FormControl<string>;
  speciesId: FormControl<string>;
  description: FormControl<string>;
}
