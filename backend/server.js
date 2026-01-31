const express = require("express");
const pool = require("./db"); // connexion PostgreSQL
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
require("dotenv").config();

const app = express();
app.use(express.json()); // pour lire le body JSON

// Middleware pour vérifier JWT
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1]; // Bearer TOKEN
  if (!token) return res.status(401).json({ message: "Token manquant" });

  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ message: "Token invalide" });
    req.user = user;
    next();
  });
};

// =====================
// ROUTES TEST
// =====================
app.get("/", (req, res) => {
  res.send("Backend e-commerce fonctionne 🚀");
});

app.get("/test-db", async (req, res) => {
  try {
    const result = await pool.query("SELECT NOW()");
    res.json(result.rows);
  } catch (err) {
    console.error(err.message);
    res.status(500).send("Erreur base de données");
  }
});

// =====================
// ROUTES UTILISATEURS
// =====================

// Inscription
app.post("/register", async (req, res) => {
  const { name, email, password } = req.body;
  try {
    const userExist = await pool.query("SELECT * FROM users WHERE email = $1", [email]);
    if (userExist.rows.length > 0)
      return res.status(400).json({ message: "Email déjà utilisé" });

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const newUser = await pool.query(
      "INSERT INTO users (name, email, password) VALUES ($1, $2, $3) RETURNING *",
      [name, email, hashedPassword]
    );

    res.status(201).json({ message: "Utilisateur créé", user: newUser.rows[0] });
  } catch (err) {
    console.error(err.message);
    res.status(500).send("Erreur serveur");
  }
});

// Connexion
app.post("/login", async (req, res) => {
  const { email, password } = req.body;
  try {
    const user = await pool.query("SELECT * FROM users WHERE email = $1", [email]);
    if (user.rows.length === 0)
      return res.status(400).json({ message: "Email ou mot de passe incorrect" });

    const validPassword = await bcrypt.compare(password, user.rows[0].password);
    if (!validPassword)
      return res.status(400).json({ message: "Email ou mot de passe incorrect" });

    const token = jwt.sign(
      { id: user.rows[0].id, email: user.rows[0].email },
      process.env.JWT_SECRET,
      { expiresIn: "1h" }
    );

    res.json({ message: "Connexion réussie", token });
  } catch (err) {
    console.error(err.message);
    res.status(500).send("Erreur serveur");
  }
});

// =====================
// ROUTES PRODUITS
// =====================

// Lister tous les produits
app.get("/products", async (req, res) => {
  try {
    const allProducts = await pool.query("SELECT * FROM products ORDER BY created_at DESC");
    res.json(allProducts.rows);
  } catch (err) {
    console.error(err.message);
    res.status(500).send("Erreur serveur");
  }
});

// Voir un produit par ID
app.get("/products/:id", async (req, res) => {
  const { id } = req.params;
  try {
    const product = await pool.query("SELECT * FROM products WHERE id = $1", [id]);
    if (product.rows.length === 0)
      return res.status(404).json({ message: "Produit non trouvé" });
    res.json(product.rows[0]);
  } catch (err) {
    console.error(err.message);
    res.status(500).send("Erreur serveur");
  }
});

// Ajouter un produit (exemple admin, sécurisé avec JWT)
app.post("/products", authenticateToken, async (req, res) => {
  const { name, description, price, stock, image_url } = req.body;
  try {
    const newProduct = await pool.query(
      "INSERT INTO products (name, description, price, stock, image_url) VALUES ($1,$2,$3,$4,$5) RETURNING *",
      [name, description, price, stock, image_url]
    );
    res.status(201).json(newProduct.rows[0]);
  } catch (err) {
    console.error(err.message);
    res.status(500).send("Erreur serveur");
  }
});

// =====================
// ROUTES COMMANDES
// =====================

// Créer une commande
app.post("/orders", authenticateToken, async (req, res) => {
  const { products } = req.body; // [{product_id, quantity}, ...]
  const userId = req.user.id;

  try {
    // Créer commande
    const newOrder = await pool.query(
      "INSERT INTO orders (user_id, created_at) VALUES ($1, CURRENT_TIMESTAMP) RETURNING *",
      [userId]
    );

    const orderId = newOrder.rows[0].id;

    // Ajouter les items
    for (let item of products) {
      await pool.query(
        "INSERT INTO order_items (order_id, product_id, quantity) VALUES ($1,$2,$3)",
        [orderId, item.product_id, item.quantity]
      );
    }

    res.status(201).json({ message: "Commande créée", order_id: orderId });
  } catch (err) {
    console.error(err.message);
    res.status(500).send("Erreur serveur");
  }
});

// Lister commandes d’un utilisateur
app.get("/orders", authenticateToken, async (req, res) => {
  const userId = req.user.id;
  try {
    const orders = await pool.query(
      `SELECT o.id AS order_id, o.created_at, 
              json_agg(json_build_object('product_id', oi.product_id, 'quantity', oi.quantity)) AS items
       FROM orders o
       JOIN order_items oi ON o.id = oi.order_id
       WHERE o.user_id = $1
       GROUP BY o.id`,
      [userId]
    );
    res.json(orders.rows);
  } catch (err) {
    console.error(err.message);
    res.status(500).send("Erreur serveur");
  }
});

// =====================
// LANCER LE SERVEUR
// =====================
app.listen(5000, () => {
  console.log("Serveur lancé sur http://localhost:5000");
});
