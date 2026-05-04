import { Injectable } from '@angular/core';
import { SupabaseClient } from '@supabase/supabase-js';
import { AdoptCatalogData } from './interfaces/pet-filters.interface';
import { AutonomousCommunity, Pet, Province } from './interfaces/pet.interface';
import { createPetPawSupabaseClient } from './supabase-client';

type PetQueryRow = Omit<Pet, 'status' | 'sizes' | 'species' | 'shelters'> & {
  status: Array<{ name: string }> | { name: string } | null;
  sizes: Array<{ name: string }> | { name: string } | null;
  species: Array<{ name: string }> | { name: string } | null;
  shelters:
    | Array<{
        id: number;
        name?: string;
        email?: string;
        phone?: string;
        address?: string;
        community_id: number | null;
        province_id: number | null;
        provinces: { id: number; name: string; community_id: number } | null;
        autonomous_communities: { id: number; name: string } | null;
      }>
    | {
        id: number;
        name?: string;
        email?: string;
        phone?: string;
        address?: string;
        community_id: number | null;
        province_id: number | null;
        provinces: { id: number; name: string; community_id: number } | null;
        autonomous_communities: { id: number; name: string } | null;
      }
    | null;
};

@Injectable({
  providedIn: 'root',
})
export class SupabaseService {
  private readonly supabase: SupabaseClient = createPetPawSupabaseClient();

  async getAdoptCatalogData(): Promise<AdoptCatalogData> {
    const [pets, communities, provinces, species, sizes] = await Promise.all([
      this.getPets(),
      this.getCommunities(),
      this.getProvinces(),
      this.getSpecies(),
      this.getSizes(),
    ]);

    return { pets, communities, provinces, species, sizes };
  }

  async getPetById(id: number): Promise<Pet | null> {
    const { data, error } = await this.supabase
      .from('pets')
      .select(this.getPetSelectQuery(true))
      .eq('id', id)
      .maybeSingle();

    if (error) {
      throw error;
    }

    if (!data) {
      return null;
    }

    return this.normalizePetRow(data as unknown as PetQueryRow);
  }

  async getPetsByIds(petIds: number[]): Promise<Pet[]> {
    if (petIds.length === 0) {
      return [];
    }

    const { data, error } = await this.supabase
      .from('pets')
      .select(this.getPetSelectQuery())
      .in('id', petIds);

    if (error) {
      throw error;
    }

    const petOrder = new Map(petIds.map((petId, index) => [petId, index]));
    const rows = (data ?? []) as unknown as PetQueryRow[];

    return rows
      .map((pet) => this.normalizePetRow(pet))
      .sort((firstPet, secondPet) => {
        const firstOrder = petOrder.get(firstPet.id) ?? Number.MAX_SAFE_INTEGER;
        const secondOrder = petOrder.get(secondPet.id) ?? Number.MAX_SAFE_INTEGER;

        return firstOrder - secondOrder;
      });
  }

  async getFavoritePetIds(userId: string): Promise<number[]> {
    const { data, error } = await this.supabase
      .from('favorites')
      .select('pet_id')
      .eq('user_id', userId);

    if (error) {
      throw error;
    }

    return (data ?? [])
      .map((favorite) => favorite.pet_id)
      .filter((petId): petId is number => Number.isInteger(petId));
  }

  async addFavorite(userId: string, petId: number): Promise<void> {
    const { error } = await this.supabase.from('favorites').insert({
      user_id: userId,
      pet_id: petId,
    });

    if (error && error.code !== '23505') {
      throw error;
    }
  }

  async removeFavorite(userId: string, petId: number): Promise<void> {
    const { error } = await this.supabase
      .from('favorites')
      .delete()
      .eq('user_id', userId)
      .eq('pet_id', petId);

    if (error) {
      throw error;
    }
  }

  private async getPets(): Promise<Pet[]> {
    const { data, error } = await this.supabase
      .from('pets')
      .select(this.getPetSelectQuery())
      .order('created_at', { ascending: false });

    if (error) {
      throw error;
    }

    const rows = (data ?? []) as unknown as PetQueryRow[];

    return rows.map((pet) => this.normalizePetRow(pet));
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

  private async getSpecies(): Promise<Array<{ id: number; name: string }>> {
    const { data, error } = await this.supabase
      .from('species')
      .select('id, name')
      .order('name', { ascending: true });

    if (error) {
      throw error;
    }

    return data ?? [];
  }

  private async getSizes(): Promise<Array<{ id: number; name: string }>> {
    const { data, error } = await this.supabase
      .from('sizes')
      .select('id, name')
      .order('id', { ascending: true });

    if (error) {
      throw error;
    }

    return data ?? [];
  }

  private getPetSelectQuery(includeShelterContact = false): string {
    const shelterFields = includeShelterContact
      ? `
          id,
          name,
          email,
          phone,
          address,
          community_id,
          province_id,
          provinces(id, name, community_id),
          autonomous_communities(id, name)
        `
      : `
          id,
          community_id,
          province_id,
          provinces(id, name, community_id),
          autonomous_communities(id, name)
        `;

    return `
      id,
      name,
      sex,
      age,
      size_id,
      breed,
      description,
      status_id,
      shelter_id,
      created_at,
      species_id,
      images:pet_images(image_url),
      status:status(name),
      sizes:sizes(name),
      species:species(name),
      shelters!inner(
        ${shelterFields}
      )
    `;
  }

  private normalizePetRow(pet: PetQueryRow): Pet {
    return {
      ...pet,
      status: Array.isArray(pet.status) ? pet.status[0] ?? null : pet.status ?? null,
      sizes: Array.isArray(pet.sizes) ? pet.sizes[0] ?? null : pet.sizes ?? null,
      species: Array.isArray(pet.species) ? pet.species[0] ?? null : pet.species ?? null,
      shelters: Array.isArray(pet.shelters) ? pet.shelters[0] ?? null : pet.shelters ?? null,
    };
  }
}
