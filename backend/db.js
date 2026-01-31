const { Pool } = require("pg");  // importer PostgreSQL
require("dotenv").config();      // lire les variables du fichier .env

const pool = new Pool({
  host: process.env.DB_HOST,     // localhost
  user: process.env.DB_USER,     // postgres
  password: process.env.DB_PASSWORD, // ton mot de passe
  database: process.env.DB_NAME, // ecommerce_db
  port: process.env.DB_PORT,     // 5432
});

module.exports = pool;  // export pour utiliser dans server.js ou d'autres fichiers
