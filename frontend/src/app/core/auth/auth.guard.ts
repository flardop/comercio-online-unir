import { inject } from '@angular/core';
import {CanActivateFn, Router } from '@angular/router';

import { AuthService } from './auth.service';
import { AuthUser } from './auth.models';
import { rutaPorRol } from './ruta-por-rol';

export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (auth.currentUser()) {
    return true;
  }

  return router.createUrlTree(['/login'], {
    queryParams: { returnUrl: state.url }
  });
};

export const roleGuard: CanActivateFn = (route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const user = auth.currentUser();

  if (!user) {
    return router.createUrlTree(['/login'], {
      queryParams: { returnUrl: state.url }
    });
  }

  const allowedRoles = route.data['roles'] as AuthUser['role'][] | undefined;

  if (!allowedRoles || allowedRoles.includes(user.role)) {
    return true;
  }

  return router.parseUrl(rutaPorRol(user.role));
};
