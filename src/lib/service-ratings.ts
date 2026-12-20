import { supabase } from '@/lib/supabase';

/**
 * Guarda una calificación del servicio (1 a 5 estrellas) en Supabase.
 * Comparte el mismo comportamiento que la pantalla `/rating`: si la instalación
 * todavía no tiene las columnas nuevas, guarda al menos la nota y lanza un
 * mensaje claro cuando falta habilitar la tabla.
 */
export async function submitServiceRating({
  rating,
  comment,
  profileId,
  profileName,
}: {
  rating: number;
  comment?: string;
  profileId?: string | null;
  profileName?: string | null;
}): Promise<void> {
  const payload: Record<string, unknown> = {
    estrellas: rating,
    comentario: (comment ?? '').trim(),
    usuario_id: profileId ?? null,
    nombre: profileName || null,
    created_at: new Date().toISOString(),
  };

  let { error: insertError } = await supabase.from('calificaciones').insert(payload);
  // Instalaciones sin las columnas nuevas: se guarda al menos la nota.
  if (insertError && /usuario_id|nombre|column/i.test(`${insertError.message} ${insertError.details || ''}`)) {
    delete payload.usuario_id;
    delete payload.nombre;
    ({ error: insertError } = await supabase.from('calificaciones').insert(payload));
  }
  if (insertError) {
    if (insertError.code === '42P01' || insertError.code === 'PGRST205' || /relation .*calificaciones/i.test(insertError.message)) {
      throw new Error('La administración debe habilitar la tabla de calificaciones en Supabase.');
    }
    throw insertError;
  }
}
