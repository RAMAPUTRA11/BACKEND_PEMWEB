// require('dotenv').config();
// const express = require('express');
// const cors = require('cors');

// const app = express();
// app.use(cors());
// app.use(express.json());

// app.use('/api/auth', require('./routes/authRoutes'));
// app.use('/api/transactions', require('./routes/transactionRoutes'));
// app.use('/api/withdraw', require('./routes/withdrawRoutes'));

// app.get('/', (req, res) => {
//     res.json({ message: 'Backend Manajemen Keuangan berjalan 🚀' });
// });

// const PORT = process.env.PORT || 3000;
// app.listen(PORT, () => {
//     console.log(`Server running at http://localhost:${PORT}`);
// });
require("dotenv").config();
const express = require("express");
const cors = require("cors");

const app = express();

// CORS (AMAN UNTUK VERCEL)
app.use(cors());
app.use(express.json());

// ROUTES
app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/transaksi", require("./routes/transactionRoutes"));
app.use("/api/withdraw", require("./routes/withdrawRoutes"));

// PORT WAJIB PAKAI ENV
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Backend jalan di port ${PORT}`);
});
