const mongoose = require('mongoose');
const schema = new mongoose.Schema({ key: { type: String, required: true, unique: true }, data: { type: mongoose.Schema.Types.Mixed, required: true } }, { timestamps: true, minimize: false });
module.exports = mongoose.models.InfoBoard || mongoose.model('InfoBoard', schema);