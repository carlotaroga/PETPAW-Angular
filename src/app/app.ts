import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, startWith } from 'rxjs';
import { Footer } from './components/footer/footer';
import { Navbar } from './components/navbar/navbar';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Navbar, Footer],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  private readonly router = inject(Router);
  private readonly navigationEnd = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      startWith(null)
    ),
    { requireSync: true }
  );

  private readonly currentRouteData = computed(() => {
    this.navigationEnd();

    let routeSnapshot = this.router.routerState.snapshot.root;

    while (routeSnapshot.firstChild) {
      routeSnapshot = routeSnapshot.firstChild;
    }

    return routeSnapshot.data;
  });
  protected readonly showNavbar = computed(() => this.currentRouteData()['hideNavbar'] !== true);
  protected readonly showFooter = computed(() => this.currentRouteData()['hideFooter'] !== true);
}
