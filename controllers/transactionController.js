const db = require('../config/db');

exports.topup = (req, res) => {
    const { amount, payment_method_id } = req.body;
    const userId = req.user.id;

    db.query(
        'SELECT * FROM wallets WHERE user_id=?',
        [userId],
        (err, wallet) => {
            const walletId = wallet[0].id;

            db.query(
                'INSERT INTO transactions (user_id,wallet_id,payment_method_id,type,amount,status,description) VALUES (?,?,?,?,?,?,?)',
                [userId, walletId, payment_method_id, 'topup', amount, 'success', 'Top Up saldo'],
                () => {
                    db.query(
                        'UPDATE wallets SET saldo = saldo + ? WHERE id=?',
                        [amount, walletId],
                        () => res.json({ message: 'Top up berhasil' })
                    );
                }
            );
        }
    );
};

exports.history = (req, res) => {
    db.query(
        'SELECT t.*, pm.name AS metode FROM transactions t JOIN payment_methods pm ON t.payment_method_id=pm.id WHERE t.user_id=?',
        [req.user.id],
        (err, result) => res.json(result)
    );
};
