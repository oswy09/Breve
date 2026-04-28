export default defineNuxtRouteMiddleware(() => {
  if (import.meta.server) {
    return;
  }

  const authStore = useAuthStore();
  const route = useRoute();
  const publicRoutes = new Set(["/", "/login", "/auth/callback"]);

  if (!authStore.initialized) {
    return;
  }

  if (!authStore.user && !publicRoutes.has(route.path)) {
    return navigateTo("/login");
  }

  if (authStore.user && route.path === "/login") {
    return navigateTo("/");
  }
});