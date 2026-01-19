const db = require('../config/db');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

exports.register = (req, res) => {
    const { nama, email, password } = req.body;
    const hash = bcrypt.hashSync(password, 10);

    db.query(
        'INSERT INTO users (role_id,nama,email,password) VALUES (2,?,?,?)',
        [nama, email, hash],
        (err, result) => {
            db.query('INSERT INTO wallets (user_id) VALUES (?)', [result.insertId]);
            res.json({ message: 'Register berhasil' });
        }
    );
};

exports.login = (req, res) => {
    const { email, password } = req.body;

    db.query('SELECT * FROM users WHERE email=?', [email], (err, result) => {
        if (result.length === 0)
            return res.status(401).json({ message: 'User tidak ditemukan' });

        const user = result[0];
        if (!bcrypt.compareSync(password, user.password))
            return res.status(401).json({ message: 'Password salah' });

        const token = jwt.sign(
            { id: user.id, role_id: user.role_id },
            process.env.JWT_SECRET,
            { expiresIn: '1d' }
        );

        res.json({ token });
    });
};
