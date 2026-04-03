const mongoose = require('mongoose');

// Bypass authentication and attach a dummy user for the guest
const protect = async (req, res, next) => {
  const dummyId = new mongoose.Types.ObjectId('5f8f8c44b54764421b7156c3');
  req.user = {
    _id: dummyId,
    id: dummyId.toString(),
    name: "Guest User",
    email: "guest@example.com",
    role: "user"
  };
  next();
};

module.exports = { protect };
