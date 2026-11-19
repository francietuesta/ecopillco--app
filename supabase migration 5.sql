-- ============================================================
-- MIGRACIÓN MÓDULO 5: Participación Ciudadana - Reporte de Acumulación
-- ============================================================
-- Base de datos: EcoPillco (Supabase)
-- ============================================================

-- 1. Agregar columnas nuevas a la tabla 'reportes'
DO $$
BEGIN
    -- Volumen estimado (ej. "3 bolsas", "montículo mediano")
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'reportes' AND column_name = 'volumen') THEN
        ALTER TABLE reportes ADD COLUMN volumen TEXT;
    END IF;

    -- Tipo de desecho acumulado (valores permitidos: bolsa-domiciliario, montículo-grande, escombros-desmonte, residuos-mixteados)
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'reportes' AND column_name = 'tipo_desecho') THEN
        ALTER TABLE reportes ADD COLUMN tipo_desecho TEXT;
    END IF;

    -- Estado ampliado: pendiente, validado, en_atencion, atendido
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'reportes' AND column_name = 'estado') THEN
        ALTER TABLE reportes ADD COLUMN estado TEXT DEFAULT 'pendiente';
    ELSE
        ALTER TABLE reportes ALTER COLUMN estado SET DEFAULT 'pendiente';
    END IF;

    -- URL pública de la foto subida a Supabase Storage
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'reportes' AND column_name = 'foto_url') THEN
        ALTER TABLE reportes ADD COLUMN foto_url TEXT;
    END IF;
END
$$;

-- 2. Crear/actualizar bucket de Supabase Storage para fotos de reportes
-- Ejecutar esto en el dashboard de Supabase -> Storage
-- Si usas el Dashboard, crea un bucket nuevo llamado "reportes" y marca "Public" para acceso ciudadano.

-- 3. Políticas de Storage recomendadas (ejecutar en SQL Editor de Supabase):

-- Permitir subida de fotos desde la app (usuarios autenticados o anónimos con políticas adecuadas)
CREATE POLICY "Usuarios pueden subir fotos de alertas" ON storage.objects
    FOR INSERT WITH CHECK (bucket_id = 'reportes');

-- Permitir lectura pública de las fotos en el bucket reportes
CREATE POLICY "Público puede ver fotos de reportes" ON storage.objects
    FOR SELECT USING (bucket_id = 'reportes');

-- 4. Comentario en la tabla para documentación
COMMENT ON TABLE reportes IS 'Reportes de acumulación de residuos ciudadanos (Módulo 5: Participación Ciudadana)';

-- 5. Verificación: Mostrar columnas actualizadas
SELECT 
    column_name, 
    data_type, 
    column_default,
    IS_NULLABLE
FROM information_schema.columns 
WHERE table_name = 'reportes' 
ORDER BY ordinal_position;