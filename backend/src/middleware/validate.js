const { validationResult } = require('express-validator');

const validate = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const details = errors.array();
    return res.status(400).json({
      error: details[0]?.msg || 'Validation failed',
      errors: details,
    });
  }
  next();
};

module.exports = { validate };
