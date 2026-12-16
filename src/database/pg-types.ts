import { types } from "pg";

// pg devuelve BIGINT (20) y NUMERIC (1700) como string. Se convierten a number
// en un solo lugar; los ids y montos de GESNOVA caben en el rango seguro de un double.
types.setTypeParser(20, (value) => Number(value));
types.setTypeParser(1700, (value) => Number(value));

// DATE (1082): pg lo convierte a Date en la zona del servidor y corre el día.
// Se deja como string "YYYY-MM-DD", que es lo que expone la API.
types.setTypeParser(1082, (value) => value);
