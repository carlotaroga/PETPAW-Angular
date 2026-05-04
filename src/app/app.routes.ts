import { Routes } from '@angular/router';
import { About } from './pages/about/about';
import { Demo } from './pages/demo/demo';
import { Adopt } from './pages/adopt/adopt';
import { FavoritesPage } from './pages/favorites/favorites';
import { InfoCardPage } from './pages/info-card/info-card';
import { LoginPage } from './pages/login/login';
import { ShelterDashboardPage } from './pages/shelter-dashboard/shelter-dashboard';
import { SignupPage } from './pages/signup/signup';

export const routes: Routes = [
  { path: '', component: Demo },
  { path: 'about', component: About },
  { path: 'adopt', component: Adopt },
  { path: 'adopt/:id', component: InfoCardPage },
  { path: 'favorites', component: FavoritesPage },
  { path: 'shelter-dashboard', component: ShelterDashboardPage, data: { hideNavbar: true, hideFooter: true } },
  { path: 'login', component: LoginPage, data: { hideNavbar: true } },
  { path: 'signup', component: SignupPage, data: { hideNavbar: true } },
];
