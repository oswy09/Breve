import type { User } from "@supabase/supabase-js";

export const useAuthStore = defineStore("auth", () => {
  const user = ref<User | null>(null);
  const initialized = ref(false);

  function setUser(nextUser: User | null) {
    user.value = nextUser;
  }

  function setInitialized(value: boolean) {
    initialized.value = value;
  }

  return {
    user,
    initialized,
    setUser,
    setInitialized,
  };
});
