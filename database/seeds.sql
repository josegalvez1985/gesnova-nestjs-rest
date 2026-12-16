-- Catalogos globales de GESNOVA (guia de CRUDs, seccion 2 punto 3).
-- Idempotente: se puede ejecutar mas de una vez. NO ejecutar contra Neon sin
-- aprobacion de Jose. Requiere uq_roles_nombre y uq_categorias_nombre (existen
-- en database/gesnova_postgres.sql del repo del front).

INSERT INTO gesnova.roles (nombre) VALUES
  ('Administrador'),
  ('Supervisor'),
  ('Técnico'),
  ('Administrativo'),
  ('Solo lectura')
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO gesnova.categorias (nombre) VALUES
  ('Climatización'),
  ('Electricidad'),
  ('Refrigeración'),
  ('Redes'),
  ('Plomería'),
  ('Ascensores'),
  ('Consultoría'),
  ('Ferretería')
ON CONFLICT (nombre) DO NOTHING;
