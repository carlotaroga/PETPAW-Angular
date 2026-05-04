import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../auth.service';
import { FavoritesService } from '../../favorites.service';
import { Pet } from '../../interfaces/pet.interface';
import { Card } from '../adopt/components/card/card';
import { SupabaseService } from '../../supabase.service';

@Component({
  selector: 'app-favorites-page',
  imports: [RouterLink, Card],
  templateUrl: './favorites.html',
  styleUrl: './favorites.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FavoritesPage {
  private readonly authService = inject(AuthService);
  private readonly favoritesService = inject(FavoritesService);
  private readonly supabaseService = inject(SupabaseService);

  readonly currentUser = this.authService.currentUser;
  readonly isAuthReady = this.authService.isAuthReady;
  readonly favoriteIds = computed(() => [...this.favoritesService.favoriteIds()]);
  readonly favoriteIdsKey = computed(() => this.favoriteIds().join(','));
  readonly favoritePets = signal<Pet[]>([]);
  readonly isLoadingFavorites = signal(false);
  readonly errorMessage = signal('');

  constructor() {
    effect(() => {
      const currentUser = this.currentUser();
      const favoriteIds = this.favoriteIds();
      const favoriteIdsKey = this.favoriteIdsKey();

      if (!currentUser || !favoriteIdsKey) {
        this.resetFavoritesState();
        return;
      }

      void this.loadFavoritePets(favoriteIds, favoriteIdsKey);
    });
  }

  private async loadFavoritePets(favoriteIds: number[], favoriteIdsKey: string): Promise<void> {
    this.isLoadingFavorites.set(true);
    this.errorMessage.set('');

    try {
      const favoritePets = await this.supabaseService.getPetsByIds(favoriteIds);

      if (favoriteIdsKey !== this.favoriteIdsKey()) {
        return;
      }

      this.favoritePets.set(favoritePets);
    } catch (error) {
      console.error('[PETPAW] Error cargando el listado de favoritos:', error);
      this.errorMessage.set('No hemos podido cargar tus favoritos ahora mismo.');
      this.favoritePets.set([]);
    } finally {
      if (favoriteIdsKey === this.favoriteIdsKey()) {
        this.isLoadingFavorites.set(false);
      }
    }
  }

  private resetFavoritesState(): void {
    this.favoritePets.set([]);
    this.isLoadingFavorites.set(false);
    this.errorMessage.set('');
  }
}
