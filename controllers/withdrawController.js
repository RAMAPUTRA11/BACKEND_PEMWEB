const db = require('../config/db');

exports.requestWithdraw = (req, res) => {
    const { amount } = req.body;
    const userId = req.user.id;

    db.query('SELECT * FROM wallets WHERE user_id=?', [userId], (err, wallet) => {
        if (wallet[0].saldo < amount)
            return res.status(400).json({ message: 'Saldo tidak cukup' });

        db.query(
            'INSERT INTO transactions (user_id,wallet_id,type,amount,status) VALUES (?,?,?,?,?)',
            [userId, wallet[0].id, 'withdraw', amount, 'pending'],
            (err, trx) => {
                db.query(
                    'INSERT INTO withdraw_requests (transaction_id,user_id,amount) VALUES (?,?,?)',
                    [trx.insertId, userId, amount],
                    () => res.json({ message: 'Withdraw menunggu persetujuan admin' })
                );
            }
        );
    });
};

exports.allRequest = (req, res) => {
    db.query(
        'SELECT wr.*, u.nama FROM withdraw_requests wr JOIN users u ON wr.user_id=u.id',
        (err, result) => res.json(result)
    );
};

exports.approve = (req, res) => {
    const id = req.params.id;

    db.query(
        'SELECT * FROM withdraw_requests WHERE id=?',
        [id],
        (err, wr) => {
            const data = wr[0];

            db.query('UPDATE withdraw_requests SET status="approved" WHERE id=?', [id]);
            db.query('UPDATE transactions SET status="success" WHERE id=?', [data.transaction_id]);
            db.query(
                'UPDATE wallets SET saldo = saldo - ? WHERE user_id=?',
                [data.amount, data.user_id]
            );

            res.json({ message: 'Withdraw disetujui admin' });
        }
    );
};
