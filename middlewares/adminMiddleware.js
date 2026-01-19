// module.exports = (req, res, next) => {
//     if (req.user.role !== 'admin')
//         return res.status(403).json({ message: 'Admin only' });
//     next();
// };
module.exports = (req, res, next) => {
  if (req.user.role_id !== 1) {
    return res.status(403).json({ message: "Akses admin ditolak" });
  }
  next();
};


