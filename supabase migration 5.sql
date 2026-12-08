-- ============================================================
-- MIGRACIÓN MÓDULO 5: Participación Ciudadana - Reporte de Acumulación
-- ============================================================
-- Base de datos: EcoPillco (Supabase)
--
-- NOTA DE SEGURIDAD: la versión anterior de este archivo creaba una política
-- de Storage abierta (`WITH CHECK (bucket_id = 'reportes')`) que permitía a
-- cualquier visitante subir archivos de cualquier tipo y tamaño. Ya fue
-- reemplazada. La definición canónica y endurecida vive en:
--   supabase/migrations/202612070005_security_hardening.sql
-- ============================================================

-- 1. Agregar columnas nuevas a la tabla 'reportes'
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'reportes' AND column_name = 'volumen') THEN
        ALTER TABLE reportes ADD COLUMN volumen TEXT;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'reportes' AND column_name = 'tipo_desecho') THEN
        ALTER TABLE reportes ADD COLUMN tipo_desecho TEXT;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'reportes' AND column_name = 'estado') THEN
        ALTER TABLE reportes ADD COLUMN estado TEXT DEFAULT 'pendiente';
    ELSE
        ALTER TABLE reportes ALTER COLUMN estado SET DEFAULT 'pendiente';
    END IF;

    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'reportes' AND column_name = 'foto_url') THEN
        ALTER TABLE reportes ADD COLUMN foto_url TEXT;
    END IF;
END
$$;

-- 2. Bucket de Storage para fotos de reportes
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'reportes', 'reportes', true, 5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
)
ON CONFLICT (id) DO UPDATE
SET public = true,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];

-- 3. Políticas de Storage seguras
-- Se eliminan las políticas abiertas de la versión anterior. Las políticas
-- definitivas (propietario + límites para todos los buckets) están en:
--   supabase/migrations/202612070005_security_hardening.sql
-- Si este archivo se ejecuta solo, el bucket queda sin permiso de subida
-- (denegado por defecto), que es el estado seguro.
DROP POLICY IF EXISTS "Usuarios pueden subir fotos de alertas" ON storage.objects;
DROP POLICY IF EXISTS "Público puede ver fotos de reportes" ON storage.objects;

-- 4. Comentario en la tabla para documentación
COMMENT ON TABLE reportes IS 'Reportes de acumulación de residuos ciudadanos (Módulo 5: Participación Ciudadana)';
