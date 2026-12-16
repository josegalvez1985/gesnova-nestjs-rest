import { types } from "pg";

// pg devuelve BIGINT (20) y NUMERIC (1700) como string. Se convierten a number
// en un solo lugar; los ids y montos de GESNOVA caben en el rango seguro de un double.
types.setTypeParser(20, (value) => Number(value));
types.setTypeParser(1700, (value) => Number(value));
