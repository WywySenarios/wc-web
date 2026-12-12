import {
  DATABASE_APP_PASSWORD,
  DATABASE_APP_USERNAME,
  DATABASE_HOST,
  DATABASE_NAME,
  DATABASE_PORT,
} from "astro:env/server";

export interface DatabaseConfig {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
}

export function databaseConfig(): DatabaseConfig {
  return {
    host: DATABASE_HOST,
    port: DATABASE_PORT,
    database: DATABASE_NAME,
    user: DATABASE_APP_USERNAME,
    password: DATABASE_APP_PASSWORD,
  };
}
