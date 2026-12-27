import { supabase, isSupabaseConfigured } from './supabaseClient';

const TABLE_NAME = 'app_data';

function readLocal(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function writeLocal(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

export async function loadData(key, fallback) {
  const localValue = readLocal(key, fallback);

  if (!isSupabaseConfigured || !supabase) {
    return localValue;
  }

  try {
    const { data, error } = await supabase
      .from(TABLE_NAME)
      .select('payload')
      .eq('key', key)
      .maybeSingle();

    if (error) {
      return localValue;
    }

    if (data && Object.prototype.hasOwnProperty.call(data, 'payload')) {
      writeLocal(key, data.payload);
      return data.payload;
    }

    return localValue;
  } catch {
    return localValue;
  }
}

export async function saveData(key, value) {
  writeLocal(key, value);

  if (!isSupabaseConfigured || !supabase) {
    return { ok: true, mode: 'local' };
  }

  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const row = {
      key,
      payload: value,
      updated_at: new Date().toISOString(),
      ...(user?.email ? { updated_by: user.email } : {}),
    };

    const { error } = await supabase.from(TABLE_NAME).upsert(row, { onConflict: 'key' });

    if (error) {
      const { error: fallbackError } = await supabase
        .from(TABLE_NAME)
        .upsert(
          {
            key,
            payload: value,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'key' }
        );

      if (fallbackError) {
        return { ok: false, mode: 'error', error: fallbackError };
      }
    }

    return { ok: true, mode: 'cloud' };
  } catch (error) {
    return { ok: false, mode: 'error', error };
  }
}

export function subscribeToData(onChange) {
  if (!isSupabaseConfigured || !supabase) {
    return () => {};
  }

  const channel = supabase
    .channel('levelon-app-data')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: TABLE_NAME },
      (payload) => {
        const record = payload.new || payload.old;
        if (record?.key && record.payload !== undefined) {
          writeLocal(record.key, record.payload);
          onChange(record.key, record.payload);
        }
      }
    )
    .subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}