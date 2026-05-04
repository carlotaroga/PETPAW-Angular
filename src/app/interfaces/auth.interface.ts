import { FormControl } from '@angular/forms';
import { AutonomousCommunity, Province } from './pet.interface';

export type AccountType = 'client' | 'shelter';
export type AuthMessageType = 'error' | 'success';

export interface LoginForm {
  email: FormControl<string>;
  password: FormControl<string>;
}

export interface SignupForm {
  accountType: FormControl<AccountType>;
  name: FormControl<string>;
  surnames: FormControl<string>;
  email: FormControl<string>;
  phone: FormControl<string>;
  address: FormControl<string>;
  communityId: FormControl<string>;
  provinceId: FormControl<string>;
  password: FormControl<string>;
  acceptedTerms: FormControl<boolean>;
}

export interface LoginFormValue {
  email: string;
  password: string;
}

export interface SignupFormValue {
  accountType: AccountType;
  name: string;
  surnames: string;
  email: string;
  phone: string;
  address: string;
  communityId: string;
  provinceId: string;
  password: string;
  acceptedTerms: boolean;
}

export interface AuthFeedback {
  text: string;
  type: AuthMessageType;
}

export interface AuthProfilePayload {
  name: string;
  surnames: string;
  email: string;
  phone: string;
  role: AccountType;
  shelterId?: number | null;
}

export interface CurrentUserProfile {
  id: string;
  name: string;
  surnames: string;
  email: string;
  phone: string;
  role: AccountType;
  shelterId: number | null;
  profileMissing: boolean;
}

export interface ClientSignUpPayload {
  name: string;
  surnames: string;
  email: string;
  phone: string;
  password: string;
}

export interface ShelterSignUpPayload {
  name: string;
  email: string;
  phone: string;
  address: string;
  communityId: number;
  provinceId: number;
  password: string;
}

export interface SignUpResult {
  message: string;
  redirectTo: string;
}

export interface LocationCatalogs {
  communities: AutonomousCommunity[];
  provinces: Province[];
}
