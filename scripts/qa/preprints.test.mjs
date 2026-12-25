// What counts as the published version of a preprint (preprints.mjs). Without the network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alike, published } from './preprints.mjs';

const preprint = { title: 'An autonomous laboratory for thin films', author: 'Ana M. García' };
const work = (more) => ({ type: 'journal-article', title: ['An Autonomous Laboratory for Thin Films'], author: [{ family: 'Garcia' }], 'container-title': ['Digital Discovery'], ...more });

test('the same title and first author in a journal is the published version', () => {
  assert.equal(alike('Thin films', 'thin-films'), 1);
  assert.equal(published(preprint, [work()]).length, 1);
});
test('another title, first author or kind of work is not, nor a conference abstract', () => {
  for (const more of [{ title: ['A review of thin film solar cells'] }, { author: [{ family: 'Li' }, { family: 'Garcia' }] }, { type: 'posted-content' }, { 'container-title': ['ECS Meeting Abstracts'] }, { 'container-title': ['Acta Crystallographica Section A Foundations and Advances'], page: 'a325-a325' }, { title: undefined }, { author: undefined }])
    assert.equal(published(preprint, [work(more)]).length, 0, JSON.stringify(more));
});
