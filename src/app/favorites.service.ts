import { Injectable, effect, inject, signal } from '@angular/core';
import { AuthService } from './auth.service';
import { SupabaseService } from './supabase.service';

@Injectable({
  providedIn: 'root',
})
export class FavoritesService {
  private readonly authService = inject(AuthService);
  private readonly supabaseService = inject(SupabaseService);

  readonly favoriteIds = signal<ReadonlySet<number>>(new Set<number>());
  readonly pendingPetIds = signal<ReadonlySet<number>>(new Set<number>());
  readonly isLoading = signal(false);

  constructor() {
    effect(() => {
      const currentUser = this.authService.currentUser();

      if (!currentUser) {
        this.favoriteIds.set(new Set<number>());
        this.pendingPetIds.set(new Set<number>());
        this.isLoading.set(false);
        return;
      }

      void this.loadFavoriteIds(currentUser.id);
    });
  }

  async toggleFavorite(petId: number): Promise<'added' | 'removed' | 'unauthenticated' | null> {
    const currentUser = this.authService.currentUser();

    if (!currentUser) {
      return 'unauthenticated';
    }

    if (this.pendingPetIds().has(petId)) {
      return null;
    }

    this.setPendingState(petId, true);

    try {
      if (this.favoriteIds().has(petId)) {
        await this.supabaseService.removeFavorite(currentUser.id, petId);
        this.updateFavoriteIds(petId, false);
        return 'removed';
      }

      await this.supabaseService.addFavorite(currentUser.id, petId);
      this.updateFavoriteIds(petId, true);
      return 'added';
    } finally {
      this.setPendingState(petId, false);
    }
  }

  private async loadFavoriteIds(userId: string): Promise<void> {
    this.isLoading.set(true);

    try {
      const favoriteIds = await this.supabaseService.getFavoritePetIds(userId);

      if (this.authService.currentUser()?.id !== userId) {
        return;
      }

      this.favoriteIds.set(new Set<number>(favoriteIds));
    } catch (error) {
      console.error('[PETPAW] Error cargando favoritos:', error);

      if (this.authService.currentUser()?.id === userId) {
        this.favoriteIds.set(new Set<number>());
      }
    } finally {
      if (this.authService.currentUser()?.id === userId) {
        this.isLoading.set(false);
      }
    }
  }

  private updateFavoriteIds(petId: number, shouldAdd: boolean): void {
    this.favoriteIds.update((currentIds) => {
      const nextIds = new Set<number>(currentIds);

      if (shouldAdd) {
        nextIds.add(petId);
      } else {
        nextIds.delete(petId);
      }

      return nextIds;
    });
  }

  private setPendingState(petId: number, isPending: boolean): void {
    this.pendingPetIds.update((currentIds) => {
      const nextIds = new Set<number>(currentIds);

      if (isPending) {
        nextIds.add(petId);
      } else {
        nextIds.delete(petId);
      }

      return nextIds;
    });
  }
}
