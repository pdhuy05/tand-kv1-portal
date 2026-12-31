/* eslint-disable */
'use strict';

const Section = require('../models/Section');

async function ensureDefaultSections() {
  const count = await Section.estimatedDocumentCount();
  if (count > 0) return;
  await Section.create({
    key: 'niem-yet',
    label: 'Niêm yết',
    kind: 'postings',
    description: 'Văn bản, thông báo niêm yết công khai.',
    order: 0,
    active: true,
  }).catch(() => {});
}

module.exports = { ensureDefaultSections };