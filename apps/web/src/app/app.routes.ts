import { Route } from '@angular/router';

export const appRoutes: Route[] = [
  {
    path: '',
    loadComponent: () => import('./pages/home/home').then((m) => m.Home),
  },
  {
    path: 'room/:code',
    loadComponent: () => import('./pages/room/room').then((m) => m.Room),
  },
];
