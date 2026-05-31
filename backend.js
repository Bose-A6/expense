// backend.js
// Supabase auth + user data helpers for Splitter expense tracker

const SUPABASE_URL = 'https://emrqxnefxtwzeymvvqvi.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_8L_K7_5HL22dvOOrIuikTQ_WPaieBXQ';

const supabaseClient = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

const DATA_CACHE_PREFIX = 'splitter_supabase_cache_';

function profileFromAuthUser(authUser) {
  const meta = authUser.user_metadata || {};
  const email = (authUser.email || '').toLowerCase();

  const fallbackName = email
    ? email.split('@')[0]
    : 'User';

  const name =
    meta.name ||
    [meta.first_name, meta.last_name]
      .filter(Boolean)
      .join(' ') ||
    fallbackName;

  const initials =
    meta.initials ||
    name
      .split(' ')
      .map(w => w[0])
      .join('')
      .toUpperCase()
      .slice(0, 2) ||
    'U';

  return {
    id: authUser.id,
    email,
    name,
    initials,
    avClass: meta.avClass || 'av-a'
  };
}

function sanitizeData(data) {
  return {
    members: data?.members || [],
    transactions: data?.transactions || [],
    groups: data?.groups || [],
    budgets: data?.budgets || [],
    notifications: data?.notifications || []
  };
}

const Auth = {

  async getSession() {
    const { data, error } =
      await supabaseClient.auth.getSession();

    console.log('SESSION CHECK:', data);
    console.log('ERROR:', error);

    if (error || !data.session) {
      console.log('NO SESSION FOUND');
      return null;
    }

    console.log('SESSION FOUND:', data.session.user);
    return this.loadProfile(data.session.user);
  },

  async saveSession(user) {
    return this.saveProfile(user);
  },

  async clearSession() {

    const { error } =
      await supabaseClient.auth.signOut({
        scope: 'global'
      });

    if (error) {
      console.error(
        'Sign out failed:',
        error.message
      );
    }

    this.clearSupabaseSession();
  },

  clearSupabaseSession() {

    const authPattern =
      /supabase|sb:token|sb[-_]/i;

    const removeKeys = (storage) => {

      const keys = [];

      for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);

        if (
          key &&
          authPattern.test(key)
        ) {
          keys.push(key);
        }
      }

      keys.forEach(key =>
        storage.removeItem(key)
      );
    };

    removeKeys(localStorage);
    removeKeys(sessionStorage);
  },

  async saveProfile(user) {

    if (!user?.id) return;

    const { error } =
      await supabaseClient
        .from('splitter_profiles')
        .upsert(
          {
            id: user.id,
            email: user.email,
            name: user.name,
            initials: user.initials,
            av_class: user.avClass,
            updated_at:
              new Date().toISOString()
          },
          {
            onConflict: 'id'
          }
        );

    if (error)
      console.error(error);
  },

  async loadProfile(authUser) {

    const fallback =
      profileFromAuthUser(authUser);

    const { data } =
      await supabaseClient
        .from('splitter_profiles')
        .select('*')
        .eq('id', authUser.id)
        .maybeSingle();

    if (!data) {
      await this.saveProfile(fallback);
      return fallback;
    }

    return {
      id: data.id,
      email:
        data.email ||
        fallback.email,
      name:
        data.name ||
        fallback.name,
      initials:
        data.initials ||
        fallback.initials,
      avClass:
        data.av_class ||
        fallback.avClass
    };
  },

  async loadData(userId) {

    const cached =
      localStorage.getItem(
        DATA_CACHE_PREFIX + userId
      );

    const cachedData =
      cached
        ? JSON.parse(cached)
        : null;

    const { data, error } =
      await supabaseClient
        .from('splitter_user_data')
        .select('data')
        .eq('user_id', userId)
        .maybeSingle();

    if (
      !error &&
      data?.data
    ) {

      const clean =
        sanitizeData(data.data);

      localStorage.setItem(
        DATA_CACHE_PREFIX + userId,
        JSON.stringify(clean)
      );

      return clean;
    }

    return cachedData;
  },

  async saveData(userId, data) {

    if (!userId) return;

    try {

      const cleanData =
        sanitizeData(data);

      localStorage.setItem(
        DATA_CACHE_PREFIX + userId,
        JSON.stringify(cleanData)
      );

      const { error } =
        await supabaseClient
          .from('splitter_user_data')
          .upsert(
            {
              user_id: userId,
              data: cleanData,
              updated_at:
                new Date().toISOString()
            },
            {
              onConflict:
                'user_id'
            }
          );

      if (error) {
        console.error(
          'Supabase save failed:',
          error.message
        );
      }

    } catch (err) {

      console.error(
        'Save Error:',
        err
      );
    }
  },

  async signup(
    first,
    last,
    email,
    pw
  ) {

    if (
      !first ||
      !last ||
      !email ||
      !pw
    ) {
      return {
        ok: false,
        msg:
          'All fields are required.'
      };
    }

    const name =
      first.trim() +
      ' ' +
      last.trim();

    const initials =
      (
        first[0] +
        last[0]
      ).toUpperCase();

    const avClasses = [
      'av-a',
      'av-b',
      'av-c',
      'av-d'
    ];

    const avClass =
      avClasses[
        Math.floor(
          Math.random() *
            avClasses.length
        )
      ];

    const { data, error } =
      await supabaseClient.auth.signUp({
        email:
          email.toLowerCase(),
        password: pw,
        options: {
          data: {
            first_name:
              first,
            last_name:
              last,
            name,
            initials,
            avClass
          }
        }
      });

    if (error) {
      return {
        ok: false,
        msg: error.message
      };
    }

    if (!data.session) {
      return {
        ok: false,
        needsConfirm: true,
        msg:
          'Check your email and confirm your account.'
      };
    }

    const user = {
      ...profileFromAuthUser(
        data.user
      ),
      name,
      initials,
      avClass
    };

    await this.saveProfile(user);

    return {
      ok: true,
      user
    };
  },

  async login(email, pw) {

    const { data, error } =
      await supabaseClient.auth.signInWithPassword({
        email:
          email.toLowerCase(),
        password: pw
      });

    if (error) {
      return {
        ok: false,
        msg: error.message
      };
    }

    if (
      !data?.session ||
      !data?.user
    ) {
      return {
        ok: false,
        msg:
          'Login failed.'
      };
    }

    return {
      ok: true,
      user:
        await this.loadProfile(
          data.user
        )
    };
  }
};