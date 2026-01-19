const express = require("express");
const router = express.Router();
const db = require("../config/db");
const jwt = require("jsonwebtoken");
const auth = require("../middlewares/authMiddleware");
const admin = require("../middlewares/adminMiddleware");

/* ======================
   MIDDLEWARE AUTH
====================== */
// const auth = (req, res, next) => {
//   const header = req.headers.authorization;
//   if (!header) {
//     return res.status(401).json({ message: "No token" });
//   }

//   const token = header.split(" ")[1];

//   try {
//     const decoded = jwt.verify(token, "RAHASIA123");
//     req.user = decoded;
//     next();
//   } catch {
//     return res.status(401).json({ message: "Token invalid" });
//   }
// };

/* ======================
   TOP UP USER
====================== */
router.post("/topup", auth, (req, res) => {
  const { amount, payment_method_id } = req.body;

  const sql = `
    INSERT INTO transactions
    (user_id, payment_method_id, type, amount, status)
    VALUES (?, ?, 'topup', ?, 'pending')
  `;

  db.query(
    sql,
    [req.user.id, payment_method_id, amount],
    (err) => {
      if (err) return res.status(500).json(err);

      res.json({
        message: "Top up berhasil, menunggu admin"
      });
    }
  );
});

/* ======================
   ADMIN APPROVE TOP UP
====================== */
router.post("/approve-topup/:id", auth, (req, res) => {
  const transaksiId = req.params.id;

  db.query(
    "SELECT * FROM transactions WHERE id = ?",
    [transaksiId],
    (err, trx) => {
      if (err) return res.status(500).json(err);
      if (trx.length === 0)
        return res.status(404).json({ message: "Transaksi tidak ditemukan" });

      const transaksi = trx[0];

      if (transaksi.status !== "pending") {
        return res.json({ message: "Transaksi sudah diproses" });
      }

      db.query(
        "UPDATE transactions SET status='success' WHERE id=?",
        [transaksiId]
      );

      db.query(
        "SELECT * FROM wallets WHERE user_id = ?",
        [transaksi.user_id],
        (err, wallet) => {
          if (wallet.length === 0) {
            db.query(
              "INSERT INTO wallets (user_id, saldo) VALUES (?, ?)",
              [transaksi.user_id, transaksi.amount]
            );
          } else {
            db.query(
              "UPDATE wallets SET saldo = saldo + ? WHERE user_id = ?",
              [transaksi.amount, transaksi.user_id]
            );
          }

          res.json({
            message: "Top up berhasil di-approve"
          });
        }
      );
    }
  );
});

/* ======================
   LIST TOPUP PENDING
====================== */
router.get("/pending", auth, (req, res) => {
  db.query(
    "SELECT * FROM transactions WHERE type='topup' AND status='pending'",
    (err, rows) => {
      if (err) return res.status(500).json(err);
      res.json(rows);
    }
  );
});

/* ======================
   USER WITHDRAW
====================== */
router.post("/withdraw", auth, (req, res) => {
  const user_id = req.user.id;
  const { amount } = req.body;

  db.query(
    "SELECT * FROM wallets WHERE user_id = ?",
    [user_id],
    (err, wallet) => {
      if (wallet.length === 0)
        return res.status(400).json({ message: "Wallet tidak ditemukan" });

      if (wallet[0].saldo < amount)
        return res.status(400).json({ message: "Saldo tidak cukup" });

      db.query(
        `INSERT INTO transactions
        (user_id, wallet_id, type, amount, status)
        VALUES (?, ?, 'withdraw', ?, 'pending')`,
        [user_id, wallet[0].id, amount],
        (err, result) => {
          const transaksi_id = result.insertId;

          db.query(
            `INSERT INTO withdraw_requests
            (transaction_id, user_id, amount)
            VALUES (?, ?, ?)`,
            [transaksi_id, user_id, amount],
            () => {
              res.json({
                message: "Withdraw berhasil diajukan (pending)"
              });
            }
          );
        }
      );
    }
  );
});
router.get("/admin/withdraw-pending", auth, (req, res) => {
  // hanya admin
  if (req.user.role_id !== 1) {
    return res.status(403).json({ message: "Akses ditolak" });
  }

  db.query(
    `SELECT wr.*, u.nama
     FROM withdraw_requests wr
     JOIN users u ON wr.user_id = u.id
     WHERE wr.status = 'pending'`,
    (err, rows) => {
      if (err) return res.status(500).json(err);
      res.json(rows);
    }
  );
});
router.post("/admin/approve-withdraw/:id", auth, (req, res) => {
  if (req.user.role_id !== 1)
    return res.status(403).json({ message: "Bukan admin" });

  const trxId = req.params.id;

  // ambil transaksi withdraw
  db.query(
    "SELECT * FROM transactions WHERE id=? AND type='withdraw'",
    [trxId],
    (err, rows) => {
      if (rows.length === 0)
        return res.status(404).json({ message: "Transaksi tidak ditemukan" });

      const trx = rows[0];

      if (trx.status !== "pending")
        return res.json({ message: "Withdraw sudah diproses" });

      // ❗ saldo sudah dikurang saat request withdraw
      // approve hanya ubah status

      db.query(
        "UPDATE transactions SET status='success' WHERE id=?",
        [trxId]
      );

      res.json({ message: "Withdraw berhasil di-approve" });
    }
  );
});

/* ======================
   ADMIN - WITHDRAW PENDING
====================== */
// APPROVE
router.post("/admin/approve-withdraw/:id", auth, admin, (req, res) => {
  const withdrawId = req.params.id;

  db.query(
    "SELECT * FROM withdraw_requests WHERE id = ?",
    [withdrawId],
    (err, rows) => {
      if (rows.length === 0)
        return res.status(404).json({ message: "Withdraw tidak ditemukan" });

      const wd = rows[0];

      if (wd.status !== "pending")
        return res.json({ message: "Sudah diproses" });

      // ✅ update withdraw
      db.query(
        "UPDATE withdraw_requests SET status='approved' WHERE id=?",
        [withdrawId]
      );

      // ✅ UPDATE TRANSACTIONS (INI YANG PENTING)
      db.query(
        "UPDATE transactions SET status='success' WHERE id=?",
        [wd.transaction_id]
      );

      res.json({ message: "Withdraw berhasil di-approve" });
    }
  );
});

// =====================
// ADMIN REJECT WITHDRAW
// =====================
router.post("/admin/reject-withdraw/:id", auth, admin, (req, res) => {
  const withdrawId = req.params.id;

  db.query(
    "SELECT * FROM withdraw_requests WHERE id=?",
    [withdrawId],
    (err, rows) => {
      if (rows.length === 0)
        return res.status(404).json({ message: "Data tidak ditemukan" });

      const wd = rows[0];

      if (wd.status !== "pending")
        return res.json({ message: "Sudah diproses" });

      // kembalikan saldo
      db.query(
        "UPDATE wallets SET saldo = saldo + ? WHERE user_id=?",
        [wd.amount, wd.user_id]
      );

      // update withdraw
      db.query(
        "UPDATE withdraw_requests SET status='rejected' WHERE id=?",
        [withdrawId]
      );

      // ✅ INI WAJIB
      db.query(
        "UPDATE transactions SET status='rejected' WHERE id=?",
        [wd.transaction_id]
      );

      res.json({ message: "Withdraw ditolak" });
    }
  );
});


// =====================
// DASHBOARD USER
// =====================
router.get("/dashboard", auth, (req, res) => {
  const userId = req.user.id;

  db.query(
    `
    SELECT
      w.saldo,
      (SELECT IFNULL(SUM(amount),0)
       FROM transactions
       WHERE user_id=? AND type='topup' AND status='success') AS total_topup,

      (SELECT IFNULL(SUM(amount),0)
       FROM transactions
       WHERE user_id=? AND type='withdraw' AND status='success') AS total_withdraw
    FROM wallets w
    WHERE w.user_id=?
    `,
    [userId, userId, userId],
    (err, rows) => {
      if (err) return res.status(500).json(err);

      // ✅ PENTING
      if (rows.length === 0) {
        return res.json({
          saldo: 0,
          total_topup: 0,
          total_withdraw: 0,
          history: []
        });
      }

db.query(
  "SELECT id FROM transactions WHERE user_id=?",
  [userId],
  (err2, trx) => {
    res.json({
      saldo: rows[0].saldo || 0,
      total_topup: rows[0].total_topup || 0,
      total_withdraw: rows[0].total_withdraw || 0,
      history: trx // ← ini yang bikin card hidup
    });
  }
);
    }
  );
});
/* ======================
   USER TRANSACTION HISTORY
====================== */
router.get("/history", auth, (req, res) => {
  const user_id = req.user.id;

  db.query(
    `
    SELECT type, amount, status, created_at
    FROM transactions
    WHERE user_id = ?
    ORDER BY id DESC
    `,
    [user_id],
    (err, rows) => {
      if (err) return res.status(500).json(err);
      res.json(rows);
    }
  );
});
/* ======================
   GET SALDO USER
====================== */
router.get("/saldo", auth, (req, res) => {
  const user_id = req.user.id;

  db.query(
    "SELECT saldo FROM wallets WHERE user_id = ?",
    [user_id],
    (err, rows) => {
      if (err) return res.status(500).json(err);

      if (rows.length === 0)
        return res.json({ saldo: 0 });

      res.json({ saldo: rows[0].saldo });
    }
  );
});
/* ======================
   ADMIN STATISTIK
====================== */
router.get("/admin/statistik", auth, (req, res) => {
  // hanya admin
  if (req.user.role_id !== 1) {
    return res.status(403).json({ message: "Akses ditolak" });
  }

  const data = {};

  // total user
  db.query("SELECT COUNT(*) total FROM users", (err, u) => {
    data.total_user = u[0].total;

    // total saldo
    db.query("SELECT SUM(saldo) total FROM wallets", (err, s) => {
      data.total_saldo = s[0].total || 0;

      // total topup sukses
      db.query(
        "SELECT SUM(amount) total FROM transactions WHERE type='topup' AND status='success'",
        (err, t) => {
          data.total_topup = t[0].total || 0;

          // total withdraw sukses
          db.query(
            "SELECT SUM(amount) total FROM transactions WHERE type='withdraw' AND status='success'",
            (err, w) => {
              data.total_withdraw = w[0].total || 0;

              // pending
              db.query(
                "SELECT COUNT(*) total FROM transactions WHERE status='pending'",
                (err, p) => {
                  data.pending = p[0].total;

                  res.json(data);
                }
              );
            }
          );
        }
      );
    });
  });
});
// ======================
// HISTORY TRANSAKSI USER
// ======================
router.get("/history", auth, (req, res) => {
  const user_id = req.user.id;

  const sql = `
    SELECT id, type, amount, status, created_at
    FROM transactions
    WHERE user_id = ?
    ORDER BY id DESC
  `;

  db.query(sql, [user_id], (err, rows) => {
    if (err) return res.status(500).json(err);

    res.json(rows);
  });
});
// ======================
// HISTORY TRANSAKSI ADMIN
// ======================
router.get("/admin/history", auth, (req, res) => {
  // hanya admin
  if (req.user.role_id !== 1) {
    return res.status(403).json({ message: "Akses ditolak" });
  }

  const sql = `
    SELECT 
      t.id,
      u.nama,
      t.type,
      t.amount,
      t.status,
      t.created_at
    FROM transactions t
    JOIN users u ON u.id = t.user_id
    ORDER BY t.id DESC
  `;

  db.query(sql, (err, rows) => {
    if (err) return res.status(500).json(err);

    res.json(rows);
  });
});
/* ======================
   CHART USER
====================== */
router.get("/chart/user", auth, (req, res) => {
  const user_id = req.user.id;

  db.query(
    `
    SELECT type, SUM(amount) as total
    FROM transactions
    WHERE user_id = ?
    GROUP BY type
    `,
    [user_id],
    (err, rows) => {
      if (err) return res.status(500).json(err);
      res.json(rows);
    }
  );
});

/* ======================
   CHART ADMIN
====================== */
router.get("/chart/admin", auth, (req, res) => {
  db.query(
    `
    SELECT type, SUM(amount) as total
    FROM transactions
    GROUP BY type
    `,
    (err, rows) => {
      if (err) return res.status(500).json(err);
      res.json(rows);
    }
  );
});
// ============================
// CHART DASHBOARD (HARIAN)
// ============================
router.get("/chart/daily", auth, (req, res) => {
  const userId = req.user.id;

  const sql = `
    SELECT 
      DATE(created_at) as tanggal,
      SUM(CASE WHEN type='topup' THEN amount ELSE 0 END) as pemasukan,
      SUM(CASE WHEN type='withdraw' THEN amount ELSE 0 END) as pengeluaran
    FROM transactions
    WHERE user_id = ?
    GROUP BY DATE(created_at)
    ORDER BY tanggal ASC
    LIMIT 7
  `;

  db.query(sql, [userId], (err, rows) => {
    if (err) return res.status(500).json(err);
    res.json(rows);
  });
});
// ============================
// ADMIN CHART - SEMUA USER
// ============================
router.get("/admin/chart/daily", auth, (req, res) => {
  // hanya admin
  if (req.user.role_id !== 1) {
    return res.status(403).json({ message: "Akses ditolak" });
  }

  const sql = `
    SELECT 
      DATE(created_at) as tanggal,
      SUM(CASE WHEN type='topup' THEN amount ELSE 0 END) as pemasukan,
      SUM(CASE WHEN type='withdraw' THEN amount ELSE 0 END) as pengeluaran
    FROM transactions
    GROUP BY DATE(created_at)
    ORDER BY tanggal ASC
    LIMIT 7
  `;

  db.query(sql, (err, rows) => {
    if (err) return res.status(500).json(err);
    res.json(rows);
  });
});
// =======================
// DASHBOARD USER DATA
// =======================
router.get("/dashboard", auth, (req, res) => {
  const user_id = req.user.id;

  const resultData = {};
  

  // 1. SALDO
  db.query(
    "SELECT saldo FROM wallets WHERE user_id = ?",
    [user_id],
    (err, wallet) => {
      resultData.saldo = wallet.length ? wallet[0].saldo : 0;

      // 2. TOTAL TOPUP
      db.query(
        "SELECT SUM(amount) AS total FROM transactions WHERE user_id=? AND type='topup' AND status='success'",
        [user_id],
        (err, topup) => {
          resultData.total_topup = topup[0].total || 0;

          // 3. TOTAL WITHDRAW
          db.query(
            "SELECT SUM(amount) AS total FROM transactions WHERE user_id=? AND type='withdraw' AND status='success'",
            [user_id],
            (err, withdraw) => {
              resultData.total_withdraw = withdraw[0].total || 0;

              // 4. TRANSAKSI TERAKHIR
              db.query(
                "SELECT type, amount, created_at FROM transactions WHERE user_id=? ORDER BY id DESC LIMIT 5",
                [user_id],
                (err, history) => {
                  resultData.history = history;

                  res.json(resultData);
                }
              );
            }
          );
        }
      );
    }
  );
});
// =======================
// CHART MINGGUAN USER
// =======================
router.get("/chart-weekly", auth, (req, res) => {
  const user_id = req.user.id;

  const sql = `
    SELECT 
      DATE(created_at) as tanggal,
      SUM(CASE WHEN type='topup' THEN amount ELSE 0 END) as pemasukan,
      SUM(CASE WHEN type='withdraw' THEN amount ELSE 0 END) as pengeluaran
    FROM transactions
    WHERE user_id = ?
      AND status = 'success'
      AND created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
    GROUP BY DATE(created_at)
    ORDER BY tanggal ASC
  `;

  db.query(sql, [user_id], (err, rows) => {
    if (err) return res.status(500).json(err);

    res.json(rows);
  });
});
// =======================
// TRANSAKSI TERAKHIR USER
// =======================
// router.get("/latest", auth, (req, res) => {
//   const user_id = req.user.id;

//   const sql = `
//     SELECT type, amount, status, created_at
//     FROM transactions
//     WHERE user_id = ?
//     ORDER BY created_at DESC
//     LIMIT 5
//   `;

//   db.query(sql, [user_id], (err, rows) => {
//     if (err) return res.status(500).json(err);
//     res.json(rows);
//   });
// });
// =======================
// SUMMARY DASHBOARD USER
// =======================
router.get("/summary", auth, (req, res) => {
  const user_id = req.user.id;

  const sql = `
    SELECT
      COALESCE(SUM(CASE WHEN type='topup' THEN amount END),0) AS total_topup,
      COALESCE(SUM(CASE WHEN type='withdraw' THEN amount END),0) AS total_withdraw,
      COUNT(*) AS total_transaksi
    FROM transactions
    WHERE user_id = ?
      AND status = 'success'
  `;

  db.query(sql, [user_id], (err, rows) => {
    if (err) return res.status(500).json(err);
    res.json(rows[0]);
  });
});

// =======================
// TRANSAKSI TERAKHIR
// =======================
router.get("/latest", auth, (req, res) => {
  db.query(
    `
    SELECT type, amount, status, created_at
    FROM transactions
    WHERE user_id = ?
    ORDER BY created_at DESC
    LIMIT 5
    `,
    [req.user.id],
    (err, rows) => {
      if (err) return res.status(500).json(err);
      res.json(rows);
    }
  );
});



module.exports = router;
