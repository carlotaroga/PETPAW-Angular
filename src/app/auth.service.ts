import { Injectable, computed, signal } from '@angular/core';
import { User } from '@supabase/supabase-js';
import { createPetPawSupabaseClient } from './supabase-client';
import {
  AuthProfilePayload,
  ClientSignUpPayload,
  CurrentUserProfile,
  LocationCatalogs,
  ShelterSignUpPayload,
  SignUpResult,
} from './interfaces/auth.interface';
import { AutonomousCommunity, Province } from './interfaces/pet.interface';

interface StoredProfilePayload extends AuthProfilePayload {
  id?: string | null;
}

interface AuthUserLike {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown>;
}

interface ProfileSyncResult {
  ok: boolean;
  reason?: string;
  error?: { message?: string; code?: string } | null;
}

interface UserProfileRow {
  id: string;
  name: string | null;
  surnames: string | null;
  email: string | null;
  phone: string | null;
  role: string | null;
  shelter_id: number | null;
}

@Injectable({
  providedIn: 'root',
})
export class AuthService {
  private readonly supabase = createPetPawSupabaseClient();
  private readonly pendingProfileKey = 'petpaw_pending_profile_v1';

  readonly currentUser = signal<CurrentUserProfile | null>(null);
  readonly isAuthReady = signal(false);
  readonly isAuthenticated = computed(() => this.currentUser() !== null);

  constructor() {
    this.supabase.auth.onAuthStateChange((_event, session) => {
      void this.syncCurrentUser(session?.user ?? null);
    });

    void this.initializeAuthState();
  }

  normalizeText(value: string | null | undefined): string {
    return String(value ?? '').trim();
  }

  formatAuthError(error: unknown): string {
    const message =
      typeof error === 'object' && error !== null && 'message' in error
        ? String(error.message ?? '').toLowerCase()
        : '';

    if (message.includes('invalid login credentials')) {
      return 'Email o contraseña incorrectos.';
    }

    if (message.includes('email not confirmed')) {
      return 'Debes confirmar tu email antes de iniciar sesión.';
    }

    if (message.includes('user already registered')) {
      return 'Este email ya está registrado.';
    }

    if (message.includes('password should be at least')) {
      return 'La contraseña es demasiado corta.';
    }

    if (message.includes('failed to fetch')) {
      return 'No se pudo conectar con Supabase. Revisa tu conexión.';
    }

    return typeof error === 'object' && error !== null && 'message' in error
      ? String(error.message ?? 'Ha ocurrido un error inesperado.')
      : 'Ha ocurrido un error inesperado.';
  }

  async getLocationCatalogs(): Promise<LocationCatalogs> {
    const [communities, provinces] = await Promise.all([
      this.getCommunities(),
      this.getProvinces(),
    ]);

    return { communities, provinces };
  }

  getPostAuthRedirectUrl(profile: CurrentUserProfile | null = this.currentUser()): string {
    return profile?.role === 'shelter' ? '/shelter-dashboard' : '/';
  }

  async signIn(email: string, password: string): Promise<void> {
    const { data, error } = await this.supabase.auth.signInWithPassword({ email, password });

    if (error) {
      throw error;
    }

    if (data.user) {
      await this.syncCurrentUser(data.user);
    }
  }

  async signUpClient(payload: ClientSignUpPayload): Promise<SignUpResult> {
    const { data, error } = await this.supabase.auth.signUp({
      email: payload.email,
      password: payload.password,
      options: {
        data: {
          name: payload.name,
          surnames: payload.surnames,
          phone: payload.phone,
          role: 'client',
        },
      },
    });

    if (error) {
      throw error;
    }

    if (!data.user?.id) {
      throw new Error('No se pudo completar el registro.');
    }

    this.savePendingProfile(
      {
        name: payload.name,
        surnames: payload.surnames,
        email: payload.email,
        phone: payload.phone,
        role: 'client',
      },
      data.user.id
    );

    if (data.session?.user) {
      await this.syncCurrentUser(data.session.user);

      return {
        message: 'Cuenta creada correctamente. Redirigiendo...',
        redirectTo: this.getPostAuthRedirectUrl(this.currentUser()),
      };
    }

    return {
      message: 'Cuenta creada. Revisa tu email para confirmar el registro y luego inicia sesión.',
      redirectTo: '/login',
    };
  }

  async signUpShelter(payload: ShelterSignUpPayload): Promise<SignUpResult> {
    const { data, error } = await this.supabase.auth.signUp({
      email: payload.email,
      password: payload.password,
      options: {
        data: {
          name: payload.name,
          phone: payload.phone,
          role: 'shelter',
        },
      },
    });

    if (error) {
      throw error;
    }

    if (!data.user?.id) {
      throw new Error('No se pudo completar el registro.');
    }

    const shelterId = await this.createShelterRecord(payload);
    const profilePayload: AuthProfilePayload = {
      name: payload.name,
      surnames: '',
      email: payload.email,
      phone: payload.phone,
      role: 'shelter',
      shelterId,
    };

    this.savePendingProfile(profilePayload, data.user.id);

    if (data.session?.user) {
      await this.syncCurrentUser(data.session.user);

      return {
        message: 'Cuenta creada correctamente. Redirigiendo...',
        redirectTo: this.getPostAuthRedirectUrl(this.currentUser()),
      };
    }

    return {
      message: 'Cuenta creada. Revisa tu email para confirmar el registro y luego inicia sesión.',
      redirectTo: '/login',
    };
  }

  async hasActiveSession(): Promise<boolean> {
    const { data, error } = await this.supabase.auth.getSession();

    if (error) {
      throw error;
    }

    return !!data.session?.user;
  }

  async signOut(): Promise<void> {
    const { error } = await this.supabase.auth.signOut();

    if (error) {
      throw error;
    }

    this.currentUser.set(null);
  }

  private async getCommunities(): Promise<AutonomousCommunity[]> {
    const { data, error } = await this.supabase
      .from('autonomous_communities')
      .select('id, name')
      .order('name', { ascending: true });

    if (error) {
      throw error;
    }

    return data ?? [];
  }

  private async getProvinces(): Promise<Province[]> {
    const { data, error } = await this.supabase
      .from('provinces')
      .select('id, name, community_id')
      .order('name', { ascending: true });

    if (error) {
      throw error;
    }

    return data ?? [];
  }

  private async createShelterRecord(payload: ShelterSignUpPayload): Promise<number> {
    const { data, error } = await this.supabase
      .from('shelters')
      .insert({
        name: payload.name,
        email: payload.email,
        phone: payload.phone,
        address: payload.address,
        community_id: payload.communityId,
        province_id: payload.provinceId,
        rol: 'shelter',
      })
      .select('id')
      .single();

    if (error) {
      throw error;
    }

    return data.id;
  }

  private async initializeAuthState(): Promise<void> {
    try {
      const { data, error } = await this.supabase.auth.getSession();

      if (error) {
        throw error;
      }

      await this.syncCurrentUser(data.session?.user ?? null);
    } catch (error) {
      console.error('[PETPAW] Error cargando la sesion actual:', error);
      this.currentUser.set(null);
      this.isAuthReady.set(true);
    }
  }

  private async syncCurrentUser(authUser: User | null): Promise<void> {
    if (!authUser) {
      this.currentUser.set(null);
      this.isAuthReady.set(true);
      return;
    }

    const syncResult = await this.ensureUserProfile(authUser);

    if (!syncResult.ok) {
      console.warn('[PETPAW] Perfil pendiente de sincronizar:', syncResult.reason);
    }

    const profile = await this.readCurrentUserProfile(authUser);
    this.currentUser.set(profile);
    this.isAuthReady.set(true);
  }

  private async readCurrentUserProfile(authUser: User): Promise<CurrentUserProfile> {
    const fallbackProfile = this.buildFallbackProfile(authUser);
    const { data, error } = await this.supabase
      .from('users')
      .select('id, name, surnames, email, phone, role, shelter_id')
      .eq('id', authUser.id)
      .maybeSingle<UserProfileRow>();

    if (error && !this.isNoRowsError(error)) {
      console.error('[PETPAW] Error leyendo el perfil del usuario:', error);
      return {
        ...fallbackProfile,
        profileMissing: true,
      };
    }

    if (!data) {
      return {
        ...fallbackProfile,
        profileMissing: true,
      };
    }

    return {
      id: data.id,
      name: this.normalizeText(data.name) || fallbackProfile.name,
      surnames: this.normalizeText(data.surnames) || fallbackProfile.surnames,
      email: this.normalizeText(data.email) || fallbackProfile.email,
      phone: this.normalizeText(data.phone) || fallbackProfile.phone,
      role: this.parseAccountType(data.role),
      shelterId: data.shelter_id,
      profileMissing: false,
    };
  }

  private async ensureUserProfile(
    authUser: AuthUserLike,
    profileOverride: AuthProfilePayload | null = null
  ): Promise<ProfileSyncResult> {
    if (!authUser.id) {
      return { ok: false, reason: 'missing-auth-user' };
    }

    const pendingProfile = this.getPendingProfile({
      id: authUser.id,
      email: String(authUser.email ?? ''),
    });

    const profileData = {
      id: authUser.id,
      name: this.normalizeText(
        profileOverride?.name ??
          pendingProfile?.name ??
          String(authUser.user_metadata?.['name'] ?? '')
      ),
      surnames: this.normalizeText(
        profileOverride?.surnames ??
          pendingProfile?.surnames ??
          String(authUser.user_metadata?.['surnames'] ?? '')
      ),
      email: this.normalizeText(
        profileOverride?.email ?? pendingProfile?.email ?? String(authUser.email ?? '')
      ),
      phone: this.normalizeText(
        profileOverride?.phone ??
          pendingProfile?.phone ??
          String(authUser.user_metadata?.['phone'] ?? '')
      ),
      role: this.normalizeText(
        profileOverride?.role ??
          pendingProfile?.role ??
          String(authUser.user_metadata?.['role'] ?? 'client')
      ),
      shelter_id:
        profileOverride?.shelterId ??
        pendingProfile?.shelterId ??
        (typeof authUser.user_metadata?.['shelter_id'] === 'number'
          ? authUser.user_metadata['shelter_id']
          : null),
    };

    const { data: existingProfile, error: existingError } = await this.supabase
      .from('users')
      .select('id')
      .eq('id', authUser.id)
      .maybeSingle();

    if (existingError && !this.isNoRowsError(existingError)) {
      return { ok: false, reason: 'read-error', error: existingError };
    }

    if (existingProfile?.id) {
      const { error: updateError } = await this.supabase
        .from('users')
        .update({
          name: profileData.name,
          surnames: profileData.surnames,
          email: profileData.email,
          phone: profileData.phone,
          role: profileData.role,
          shelter_id: profileData.shelter_id,
        })
        .eq('id', authUser.id);

      if (updateError) {
        return { ok: false, reason: 'update-error', error: updateError };
      }

      this.clearPendingProfile({
        id: authUser.id,
        email: String(authUser.email ?? ''),
      });
      return { ok: true };
    }

    const { error: insertError } = await this.supabase.from('users').insert(profileData);

    if (insertError) {
      if (this.isDuplicateKeyError(insertError)) {
        this.clearPendingProfile({
          id: authUser.id,
          email: String(authUser.email ?? ''),
        });
        return { ok: true, reason: 'duplicate-recovered' };
      }

      return { ok: false, reason: 'insert-error', error: insertError };
    }

    this.clearPendingProfile({
      id: authUser.id,
      email: String(authUser.email ?? ''),
    });
    return { ok: true };
  }

  private buildFallbackProfile(authUser: AuthUserLike): CurrentUserProfile {
    return {
      id: authUser.id,
      name: this.normalizeText(String(authUser.user_metadata?.['name'] ?? '')) || 'Usuario',
      surnames: this.normalizeText(String(authUser.user_metadata?.['surnames'] ?? '')),
      email: this.normalizeText(String(authUser.email ?? '')),
      phone: this.normalizeText(String(authUser.user_metadata?.['phone'] ?? '')),
      role: this.parseAccountType(String(authUser.user_metadata?.['role'] ?? 'client')),
      shelterId:
        typeof authUser.user_metadata?.['shelter_id'] === 'number'
          ? authUser.user_metadata['shelter_id']
          : null,
      profileMissing: false,
    };
  }

  private getPendingStore(): Record<string, StoredProfilePayload> {
    try {
      const raw = localStorage.getItem(this.pendingProfileKey);
      if (!raw) {
        return {};
      }

      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (error) {
      console.error('[PETPAW] Error leyendo pending profile:', error);
      return {};
    }
  }

  private savePendingStore(store: Record<string, StoredProfilePayload>): void {
    try {
      localStorage.setItem(this.pendingProfileKey, JSON.stringify(store));
    } catch (error) {
      console.error('[PETPAW] Error guardando pending profile:', error);
    }
  }

  private buildPendingKeys({ id, email }: { id?: string | null; email?: string | null }): string[] {
    const keys: string[] = [];
    const normalizedEmail = this.normalizeText(email ?? '').toLocaleLowerCase('es');

    if (id) {
      keys.push(`id:${id}`);
    }

    if (normalizedEmail) {
      keys.push(`email:${normalizedEmail}`);
    }

    return keys;
  }

  private savePendingProfile(profile: AuthProfilePayload, id?: string): void {
    const payload: StoredProfilePayload = {
      ...profile,
      email: this.normalizeText(profile.email).toLocaleLowerCase('es'),
      id: id ?? null,
    };

    const store = this.getPendingStore();
    this.buildPendingKeys({ id: payload.id, email: payload.email }).forEach((key) => {
      store[key] = payload;
    });
    this.savePendingStore(store);
  }

  private getPendingProfile({
    id,
    email,
  }: {
    id?: string | null;
    email?: string | null;
  }): StoredProfilePayload | null {
    const store = this.getPendingStore();

    for (const key of this.buildPendingKeys({ id, email })) {
      if (store[key]) {
        return store[key];
      }
    }

    return null;
  }

  private clearPendingProfile({
    id,
    email,
  }: {
    id?: string | null;
    email?: string | null;
  }): void {
    const store = this.getPendingStore();
    let changed = false;

    this.buildPendingKeys({ id, email }).forEach((key) => {
      if (store[key]) {
        delete store[key];
        changed = true;
      }
    });

    if (changed) {
      this.savePendingStore(store);
    }
  }

  private isNoRowsError(error: { code?: string } | null | undefined): boolean {
    return error?.code === 'PGRST116';
  }

  private isDuplicateKeyError(error: { code?: string; message?: string } | null | undefined): boolean {
    if (!error) {
      return false;
    }

    if (error.code === '23505') {
      return true;
    }

    return String(error.message ?? '').toLowerCase().includes('duplicate key');
  }

  private parseAccountType(value: string | null | undefined): 'client' | 'shelter' {
    return this.normalizeText(value) === 'shelter' ? 'shelter' : 'client';
  }
}
