import { FormControl } from '@angular/forms';
import { AutonomousCommunity, Pet, Province, Size, Species } from './pet.interface';

export type PetGenderFilter = '' | 'macho' | 'hembra';
export type PetAgeRange = '' | '0-3' | '4-7' | '8+';

export interface PetFiltersFormValue {
  communityId: string;
  provinceId: string;
  speciesId: string;
  breed: string;
  gender: PetGenderFilter;
  ageRange: PetAgeRange;
  sizeId: string;
}

export interface PetFiltersForm {
  communityId: FormControl<string>;
  provinceId: FormControl<string>;
  speciesId: FormControl<string>;
  breed: FormControl<string>;
  gender: FormControl<PetGenderFilter>;
  ageRange: FormControl<PetAgeRange>;
  sizeId: FormControl<string>;
}

export interface SelectOption {
  value: string;
  label: string;
}

export interface AdoptCatalogData {
  pets: Pet[];
  communities: AutonomousCommunity[];
  provinces: Province[];
  species: Array<{ id: number; name: Species['name'] }>;
  sizes: Array<{ id: number; name: Size['name'] }>;
}
