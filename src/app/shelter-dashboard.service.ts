import { Injectable, inject } from '@angular/core';
import { CurrentUserProfile } from './interfaces/auth.interface';
import {
  PendingShelterImage,
  ShelterCatalogItem,
  ShelterDashboardCatalogs,
  ShelterDashboardData,
  ShelterPet,
  ShelterPetImage,
  ShelterSummary,
} from './interfaces/shelter-dashboard.interface';
import { createPetPawSupabaseClient } from './supabase-client';

interface ShelterPetRow {
  id: number;
  name: string | null;
  sex: boolean | null;
  age: number | null;
  breed: string | null;
  description: string | null;
  size_id: number | null;
  status_id: number | null;
  species_id: number | null;
  shelter_id: number | null;
  created_at: string;
  sizes: ShelterCatalogItem | ShelterCatalogItem[] | null;
  status: ShelterCatalogItem | ShelterCatalogItem[] | null;
  species: ShelterCatalogItem | ShelterCatalogItem[] | null;
  pet_images: ShelterPetImage[] | null;
}

interface ShelterPetPayload {
  name: string;
  sex: boolean | null;
  age: number;
  breed: string | null;
  description: string | null;
  size_id: number;
  status_id: number;
  species_id: number;
  shelter_id: number;
}

@Injectable({
  providedIn: 'root',
})
export class ShelterDashboardService {
  private readonly supabase = createPetPawSupabaseClient();

  async getDashboardData(profile: CurrentUserProfile): Promise<ShelterDashboardData> {
    if (profile.role !== 'shelter' || !profile.shelterId) {
      throw new Error('Tu cuenta no tiene una protectora asociada.');
    }

    const [shelter, catalogs, pets] = await Promise.all([
      this.getShelter(profile.shelterId),
      this.getCatalogs(),
      this.getPets(profile.shelterId),
    ]);

    return { profile, shelter, catalogs, pets };
  }

  async savePet(
    profile: CurrentUserProfile,
    payload: ShelterPetPayload,
    editingPetId: number | null,
    removedImageIds: number[],
    keptExistingImages: ShelterPetImage[],
    pendingImages: PendingShelterImage[]
  ): Promise<void> {
    if (!profile.shelterId) {
      throw new Error('No se ha encontrado la protectora asociada.');
    }

    let petId = editingPetId;

    if (editingPetId) {
      const { error } = await this.supabase
        .from('pets')
        .update(payload)
        .eq('id', editingPetId)
        .eq('shelter_id', profile.shelterId);

      if (error) {
        throw error;
      }
    } else {
      const { data, error } = await this.supabase
        .from('pets')
        .insert(payload)
        .select('id')
        .single<{ id: number }>();

      if (error) {
        throw error;
      }

      petId = data.id;
    }

    if (!petId) {
      throw new Error('No se pudo identificar la mascota guardada.');
    }

    await this.syncPetImages(profile.shelterId, petId, removedImageIds, keptExistingImages, pendingImages);
  }

  async deletePet(profile: CurrentUserProfile, pet: ShelterPet): Promise<void> {
    if (!profile.shelterId) {
      throw new Error('No se ha encontrado la protectora asociada.');
    }

    const storagePaths = pet.pet_images
      .map((image) => this.extractStoragePath(image.image_url))
      .filter((path): path is string => !!path);

    const { error } = await this.supabase
      .from('pets')
      .delete()
      .eq('id', pet.id)
      .eq('shelter_id', profile.shelterId);

    if (error) {
      throw error;
    }

    if (storagePaths.length > 0) {
      const { error: storageError } = await this.supabase.storage
        .from('petpaw-images')
        .remove(storagePaths);

      if (storageError) {
        console.warn('[PETPAW] No se pudieron eliminar algunos archivos del bucket:', storageError);
      }
    }
  }

  private async getShelter(shelterId: number): Promise<ShelterSummary> {
    const { data, error } = await this.supabase
      .from('shelters')
      .select('id, name, email, phone, address')
      .eq('id', shelterId)
      .maybeSingle<ShelterSummary>();

    if (error) {
      throw error;
    }

    if (!data) {
      throw new Error('No se ha encontrado la protectora asociada.');
    }

    return data;
  }

  private async getCatalogs(): Promise<ShelterDashboardCatalogs> {
    const [sizesResult, statusesResult, speciesResult] = await Promise.all([
      this.supabase.from('sizes').select('id, name').order('name'),
      this.supabase.from('status').select('id, name').order('name'),
      this.supabase.from('species').select('id, name').order('name'),
    ]);

    if (sizesResult.error) {
      throw sizesResult.error;
    }

    if (statusesResult.error) {
      throw statusesResult.error;
    }

    if (speciesResult.error) {
      throw speciesResult.error;
    }

    return {
      sizes: sizesResult.data ?? [],
      statuses: (statusesResult.data ?? []).filter((status) => !this.isHiddenShelterStatus(status.name)),
      species: speciesResult.data ?? [],
    };
  }

  private async getPets(shelterId: number): Promise<ShelterPet[]> {
    const { data, error } = await this.supabase
      .from('pets')
      .select(`
        id,
        name,
        sex,
        age,
        breed,
        description,
        size_id,
        status_id,
        species_id,
        shelter_id,
        created_at,
        sizes(id, name),
        status(id, name),
        species(id, name),
        pet_images(id, image_url)
      `)
      .eq('shelter_id', shelterId)
      .order('created_at', { ascending: false });

    if (error) {
      throw error;
    }

    return (data ?? []).map((pet) => this.normalizePet(pet as ShelterPetRow));
  }

  private normalizePet(pet: ShelterPetRow): ShelterPet {
    return {
      id: pet.id,
      name: pet.name ?? '',
      sex: pet.sex,
      age: pet.age,
      breed: pet.breed,
      description: pet.description,
      size_id: pet.size_id,
      status_id: pet.status_id,
      species_id: pet.species_id,
      shelter_id: pet.shelter_id,
      created_at: pet.created_at,
      sizes: Array.isArray(pet.sizes) ? pet.sizes[0] ?? null : pet.sizes ?? null,
      status: Array.isArray(pet.status) ? pet.status[0] ?? null : pet.status ?? null,
      species: Array.isArray(pet.species) ? pet.species[0] ?? null : pet.species ?? null,
      pet_images: pet.pet_images ?? [],
    };
  }

  private async syncPetImages(
    shelterId: number,
    petId: number,
    removedImageIds: number[],
    keptExistingImages: ShelterPetImage[],
    pendingImages: PendingShelterImage[]
  ): Promise<void> {
    if (removedImageIds.length > 0) {
      const removedImages = keptExistingImages.filter((image) => removedImageIds.includes(image.id));
      const storagePaths = removedImages
        .map((image) => this.extractStoragePath(image.image_url))
        .filter((path): path is string => !!path);

      const { error: deleteRowsError } = await this.supabase
        .from('pet_images')
        .delete()
        .in('id', removedImageIds)
        .eq('pet_id', petId);

      if (deleteRowsError) {
        throw deleteRowsError;
      }

      if (storagePaths.length > 0) {
        const { error: storageDeleteError } = await this.supabase.storage
          .from('petpaw-images')
          .remove(storagePaths);

        if (storageDeleteError) {
          console.warn('[PETPAW] No se pudieron borrar algunos archivos del bucket:', storageDeleteError);
        }
      }
    }

    if (pendingImages.length === 0) {
      return;
    }

    const createdRows: Array<{ pet_id: number; image_url: string }> = [];

    for (const [index, image] of pendingImages.entries()) {
      const safeFileName = this.sanitizeFileName(image.file.name);
      const filePath = `pets/${shelterId}/${petId}/${Date.now()}-${index}-${safeFileName}`;

      const { error: uploadError } = await this.supabase.storage
        .from('petpaw-images')
        .upload(filePath, image.file, { upsert: false });

      if (uploadError) {
        throw uploadError;
      }

      const { data } = this.supabase.storage.from('petpaw-images').getPublicUrl(filePath);
      createdRows.push({ pet_id: petId, image_url: data.publicUrl });
    }

    const { error: insertImagesError } = await this.supabase.from('pet_images').insert(createdRows);

    if (insertImagesError) {
      throw insertImagesError;
    }
  }

  private sanitizeFileName(fileName: string): string {
    return String(fileName)
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9._-]/g, '-')
      .replace(/-+/g, '-')
      .toLowerCase();
  }

  private extractStoragePath(imageUrl: string): string | null {
    const marker = '/storage/v1/object/public/petpaw-images/';
    const markerIndex = imageUrl.indexOf(marker);

    if (markerIndex === -1) {
      return null;
    }

    return decodeURIComponent(imageUrl.slice(markerIndex + marker.length));
  }

  private isHiddenShelterStatus(statusName: string | null | undefined): boolean {
    const normalized = String(statusName ?? '')
      .trim()
      .toLocaleLowerCase('es')
      .replaceAll('_', ' ')
      .replace(/\s+/g, ' ');

    return normalized === 'en proceso';
  }
}
