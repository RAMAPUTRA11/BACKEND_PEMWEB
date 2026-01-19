const express = require("express");
const router = express.Router();
const db = require("../config/db");

const authMiddleware = require("../middlewares/authMiddleware");
const adminMiddleware = require("../middlewares/adminMiddleware");

/* ===============================
   ADMIN - AMBIL WITHDRAW PENDING
================================ */
router.get(
  "/admin/withdraw-pending",
  authMiddleware,
  adminMiddleware,
  (req, res) => {
    db.query(
      "SELECT * FROM withdraw_requests WHERE status = 'pending'",
      (err, rows) => {
        if (err) return res.status(500).json(err);
        res.json(rows);
      }
    );
  }
);

/* ===============================
   ADMIN APPROVE WITHDRAW
================================ */
router.post("/admin/approve-withdraw/:id", authMiddleware, adminMiddleware, (req, res) => {
  const withdrawId = req.params.id;

  db.query(
    "SELECT * FROM withdraw_requests WHERE id = ?",
    [withdrawId],
    (err, rows) => {
      if (rows.length === 0)
        return res.status(404).json({ message: "Withdraw tidak ditemukan" });

      const wd = rows[0];

      if (wd.status !== "pending") {
        return res.json({ message: "Withdraw sudah diproses" });
      }

      // ✅ update withdraw_requests
      db.query(
        "UPDATE withdraw_requests SET status = 'approved' WHERE id = ?",
        [withdrawId]
      );

      // ✅ UPDATE TRANSACTIONS (INI KUNCI)
      db.query(
        "UPDATE transactions SET status = 'success' WHERE id = ?",
        [wd.transaction_id]
      );

      res.json({ message: "Withdraw berhasil di-approve" });
    }
  );
});


/* ===============================
   ADMIN REJECT WITHDRAW
================================ */
router.post("/admin/reject-withdraw/:id", authMiddleware, adminMiddleware, (req, res) => {
  const withdrawId = req.params.id;

  db.query(
    "SELECT * FROM withdraw_requests WHERE id = ?",
    [withdrawId],
    (err, rows) => {
      if (rows.length === 0)
        return res.status(404).json({ message: "Withdraw tidak ditemukan" });

      const wd = rows[0];

      if (wd.status !== "pending") {
        return res.json({ message: "Sudah diproses" });
      }

      // ✅ kembalikan saldo user
      db.query(
        "UPDATE wallets SET saldo = saldo + ? WHERE user_id = ?",
        [wd.amount, wd.user_id]
      );

      // ✅ update withdraw_requests
      db.query(
        "UPDATE withdraw_requests SET status = 'rejected' WHERE id = ?",
        [withdrawId]
      );

      // ✅ UPDATE TRANSACTIONS
      db.query(
        "UPDATE transactions SET status = 'rejected' WHERE id = ?",
        [wd.transaction_id]
      );

      res.json({ message: "Withdraw ditolak" });
    }
  );
});


module.exports = router;
