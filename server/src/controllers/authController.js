const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const sign = (user) => jwt.sign({ sub: user._id.toString(), role: user.role }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });

// The first account created becomes the admin. Everyone after that is a read-only viewer.
const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;
  const isFirst = (await User.estimatedDocumentCount()) === 0;
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({ name, email, passwordHash, role: isFirst ? 'admin' : 'viewer' });
  res.status(201).json({ token: sign(user), user: user.toSafeJSON() });
});

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email }).select('+passwordHash');
  const ok = user && (await bcrypt.compare(password, user.passwordHash));
  if (!ok) throw ApiError.unauthorized('Email or password is incorrect');
  res.json({ token: sign(user), user: user.toSafeJSON() });
});

const me = (req, res) => res.json({ user: req.user.toSafeJSON() });

module.exports = { register, login, me };
