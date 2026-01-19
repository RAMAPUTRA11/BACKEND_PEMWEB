const express = require("express");
const router = express.Router();
const db = require("../config/db");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

router.post("/login", (req, res) => {
  const { email, password } = req.body;

  const sql = "SELECT * FROM users WHERE email = ?";

  db.query(sql, [email], async (err, result) => {
    if (err) {
      return res.status(500).json({ message: "Server error" });
    }

    if (result.length === 0) {
      return res.status(401).json({ message: "Email tidak terdaftar" });
    }

    const user = result[0];

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return res.status(401).json({ message: "Password salah" });
    }

const token = jwt.sign(
  {
    id: user.id,
    role_id: user.role_id // 🔥 WAJIB ADA
  },
  process.env.JWT_SECRET,
  { expiresIn: "1d" }
);

    
    res.json({
      message: "Login berhasil",
      token,
      user: {
        id: user.id,
        nama: user.nama,
        role_id: user.role_id
      }
    });
  });
});
router.post("/register", async (req, res) => {
  const { nama, email, password } = req.body;

  const hashedPassword = await bcrypt.hash(password, 10);

  const sql = `
    INSERT INTO users (role_id, nama, email, password)
    VALUES (2, ?, ?, ?)
  `;

  db.query(sql, [nama, email, hashedPassword], (err, result) => {
    if (err) {
      return res.status(500).json({ message: "Email sudah terdaftar" });
    }

    res.json({ message: "Register berhasil" });
  });
});
router.get("/buat-admin", async (req, res) => {
  const bcrypt = require("bcryptjs");

  const passwordHash = await bcrypt.hash("admin123", 10);

  const sql = `
    INSERT INTO users (role_id, nama, email, password)
    VALUES (1, 'Admin', 'admin@gmail.com', ?)
  `;

  db.query(sql, [passwordHash], (err) => {
    if (err) return res.json(err);
    res.json({ message: "ADMIN BERHASIL DIBUAT" });
  });
});



module.exports = router;
